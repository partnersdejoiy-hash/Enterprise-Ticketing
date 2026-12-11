import { siteFromHost } from "./lib/site.js";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import { fileURLToPath } from "url";
import router from "./routes/index.js";
import { ensureSchemaPatches } from "./lib/schema-patches.js";
import {
  generalApiLimiter,
  aiApiLimiter,
  authApiLimiter,
} from "./lib/rate-limit.js";

const app = express();
// orbitdesk.dejoiy.com and serve-me-now.dejoiy.com share this process; the host picks the site
app.use(siteFromHost);

app.disable("x-powered-by");
app.set("trust proxy", 1);

// ─── Security headers (Phase A) ───────────────────────────────────────────
// Helmet sets: CSP, HSTS (prod only), X-Frame-Options DENY,
// X-Content-Type-Options nosniff, Referrer-Policy, and more.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        // Vite + shadcn inject runtime styles; allow inline styles only.
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // HSTS only in production — never send it over plain HTTP in dev.
    hsts:
      process.env.NODE_ENV === "production"
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "same-origin" },
  }),
);
app.use((req, res, next) => {
  if (req.path.startsWith("/api")) res.setHeader("Cache-Control", "no-store");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !req.path.startsWith("/api/integrations/") &&
    !req.path.startsWith("/api/webhooks/")
  ) {
    const origin = req.get("Origin");
    const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
    const allowed = new Set([
      process.env.APP_ORIGIN || `${req.protocol}://${req.get("host")}`,
      `https://${host}`,
      ...(process.env.EXTRA_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    ]);
    if (origin && !allowed.has(origin)) {
      res.status(403).json({ error: "Invalid request origin" });
      return;
    }
    if (!origin && req.headers.cookie) {
      res.status(403).json({ error: "Origin required" });
      return;
    }
  }
  next();
});
app.use(
  express.json({
    limit: "3mb",
    verify(req, _res, buf) {
      (req as any).rawBody = Buffer.from(buf);
    },
  }),
);
app.use(express.urlencoded({ extended: false, limit: "32kb" }));

// ─── API-wide rate limits (Phase A) ───────────────────────────────────────
// Order matters: tighter per-surface limits first, then the general guard.
// These run before authMiddleware, so keys are IP-based here (see
// lib/rate-limit.ts). The existing DB-backed per-endpoint limits
// (login, password reset) remain as the precise inner guard.
app.use("/api/ai", aiApiLimiter());
app.use("/api/auth", authApiLimiter());
app.use("/api", generalApiLimiter());

// Additive schema patches (e.g. ticket category) must exist before any
// ticket query; runs once per process. See lib/schema-patches.ts.
app.use("/api", (_req, _res, next) => {
  ensureSchemaPatches().then(
    () => next(),
    (err) => {
      console.error("Schema patch failed:", err);
      next();
    },
  );
});
app.use("/api", router);
// unknown API routes answer as an API (JSON 404), never with the web app's HTML
app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

if (
  (process.env.NODE_ENV === "production" || process.env.STATIC_DIR) &&
  !process.env.VERCEL
) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const staticPath =
    process.env.STATIC_DIR ||
    path.resolve(process.cwd(), "artifacts/orbitdesk/dist/public");
  // logos and images may be shown by magistick and the other DEJOIY apps
  app.use(
    express.static(staticPath, {
      setHeaders: (res, file) => {
        if (/\.(png|svg|jpe?g|webp|ico)$/i.test(file)) res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    }),
  );
  app.get("/{*path}", (_req: Request, res: Response) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    err?.type === "entity.too.large"
      ? 413
      : err instanceof SyntaxError
        ? 400
        : 500;
  res
    .status(status)
    .json({
      error:
        status === 500
          ? "Service unavailable. Please try again."
          : "Invalid request body",
    });
});
export default app;
