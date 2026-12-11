import { canUseApp } from "../lib/org.js";
import { appId } from "../lib/magistick-identity.js";
import { Request, Response, NextFunction } from "express";
import { db, pool, usersTable, eq } from "@workspace/db";
import { digest, constantEqual } from "../lib/security.js";
import { userForMagistickEmail } from "../lib/magistick-identity.js";

let keyCache: { value: string; at: number } | null = null;
async function serviceKey(): Promise<string> {
  if (keyCache && Date.now() - keyCache.at < 60_000) return keyCache.value;
  const { rows } = await pool.query("SELECT value FROM system_settings WHERE key = 'service_key'");
  keyCache = { value: String(rows[0]?.value ?? ""), at: Date.now() };
  return keyCache.value;
}
/** The active employee a magistick server call acts for, or null. */
async function serviceActor(key: string, email: string) {
  const expected = await serviceKey();
  if (expected.length < 32 || !constantEqual(digest(key), digest(expected))) return null;
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return null;
  const user = await userForMagistickEmail(email);
  return user?.isActive ? user : null;
}
export interface AuthenticatedRequest extends Request {
  user?: typeof usersTable.$inferSelect;
  sessionHash?: string;
}
export const cookieName =
  process.env.NODE_ENV === "production"
    ? "__Host-orbit_session"
    : "orbit_session";
export function sessionToken(req: Request) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  return (
    cookie ||
    (req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : "")
  );
}
// Access taken away in magistick's sheet ends open sessions within a minute.
const accessCache = new Map<string, { ok: boolean; at: number }>();
/** magistick's word on a person: app access, when their password last changed (seconds), and whether a temporary password is pending. */
const mgCache = new Map<string, { at: number; changedAt: number; mustChange: boolean }>();
async function stillAllowed(email: string) {
  const hit = accessCache.get(email);
  if (hit && Date.now() - hit.at < 60_000) return hit.ok;
  let ok = true;
  try {
    const { rows } = await pool.query("SELECT password_changed_at, must_change_password FROM mg_users WHERE email = $1 LIMIT 1", [email]);
    if (rows.length) {
      ok = await canUseApp(email, appId()); // people who only exist in OrbitDesk are not in the sheet
      mgCache.set(email, { at: Date.now(), changedAt: Number(rows[0].password_changed_at ?? 0), mustChange: Number(rows[0].must_change_password ?? 0) === 1 });
    } else mgCache.delete(email);
  } catch { ok = true; }
  accessCache.set(email, { ok, at: Date.now() });
  return ok;
}
/** A password change or reset in magistick ends OrbitDesk sessions signed in before it (within the 60s cache). */
function passwordStale(email: string, sessionCreated: Date) {
  const mg = mgCache.get(email);
  if (!mg) return false;
  return mg.mustChange || mg.changedAt > Math.floor(sessionCreated.getTime() / 1000);
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (req.user) return next();
  res.setHeader("Cache-Control", "no-store");
  // Server-to-server from magistick (same bpo database): service key + the employee it acts for.
  const serviceKey = req.get("x-orbit-service-key");
  if (serviceKey) {
    const actor = await serviceActor(serviceKey, req.get("x-orbit-act-as") ?? "");
    if (!actor) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    req.user = actor;
    return next();
  }
  const token = sessionToken(req);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const sessionHash = digest(token);
  const result = await pool.query(
    "SELECT user_id,password_fingerprint,created_at FROM orbit_sessions WHERE token_hash=$1 AND expires_at>now()",
    [sessionHash],
  );
  if (!result.rowCount) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, result.rows[0].user_id))
    .limit(1);
  if (
    !user?.isActive ||
    !constantEqual(
      digest(user.passwordHash),
      result.rows[0].password_fingerprint,
    )
  ) {
    res.status(401).json({ error: "Session revoked" });
    return;
  }
  const allowed = await stillAllowed(user.email);
  if (passwordStale(user.email, new Date(result.rows[0].created_at))) {
    await pool.query("DELETE FROM orbit_sessions WHERE token_hash=$1", [sessionHash]);
    res.status(401).json({ error: "Session revoked", message: "Your password changed in magistick. Sign in again." });
    return;
  }
  if (!allowed) {
    await pool.query("DELETE FROM orbit_sessions WHERE token_hash=$1", [sessionHash]);
    res.status(403).json({ error: "NoAppAccess", message: "This app isn't switched on for your account any more. Ask an admin in magistick." });
    return;
  }
  req.user = user;
  req.sessionHash = sessionHash;
  const path = req.originalUrl.split("?")[0];
  if (
    user.mustChangePassword &&
    !["/api/auth/me", "/api/auth/logout", "/api/auth/change-password"].includes(
      path,
    )
  ) {
    res
      .status(428)
      .json({
        error: "Password change required",
        code: "PASSWORD_CHANGE_REQUIRED",
      });
    return;
  }
  next();
}
export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!["super_admin", "admin"].includes(req.user?.role ?? "")) {
    res.status(403).json({ error: "Administrator access required" });
    return;
  }
  next();
}
