import { ensureOrgDepartments } from "../../orbitdesk/server/lib/org";
import { describeMailSetup } from "../../orbitdesk/server/lib/emailService";
import app from "./app";
import { createHash } from "node:crypto";
import { logger } from "./lib/logger";
import { pool, ensureSchema } from "@workspace/db";
import { hashPassword } from "../../orbitdesk/server/lib/security";

// First start on a fresh database: create tables, then the first super admin
// from BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD (only while no super admin exists).
// Tolerate values pasted into hPanel with quotes, spaces or a "KEY=" prefix.
const cleanEnv = (v?: string) =>
  (v ?? "").trim().replace(/^[A-Z_]+\s*=\s*/, "").replace(/^["'`]+|["'`]+$/g, "").trim();

async function prepareDatabase() {
  await ensureSchema(pool);
  const email = cleanEnv(process.env.BOOTSTRAP_ADMIN_EMAIL).toLowerCase();
  const password = cleanEnv(process.env.BOOTSTRAP_ADMIN_PASSWORD);
  if (!email || !password) return;
  if (password.length < 12) {
    logger.warn("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters; admin not updated");
    return;
  }
  // Apply the env password only when it changed since last start, so a password
  // changed inside the app is not overwritten on every restart.
  const fingerprint = createHash("sha256").update(`${email}:${password}`).digest("hex");
  const { rows: fp } = await pool.query("SELECT value FROM system_settings WHERE key = 'bootstrap_admin_fp'");
  if (fp[0]?.value === fingerprint) return;
  await pool.query(
    "INSERT INTO users (name, email, password_hash, role, must_change_password, is_active) VALUES ($1, $2, $3, 'super_admin', true, true) ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'super_admin', is_active = true, must_change_password = true",
    [cleanEnv(process.env.BOOTSTRAP_ADMIN_NAME) || "Deepak Sharma", email, await hashPassword(password)],
  );
  await pool.query("DELETE FROM orbit_rate_limits");
  await pool.query(
    "INSERT INTO system_settings (key, value) VALUES ('bootstrap_admin_fp', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [fingerprint],
  );
  logger.info({ email }, "Bootstrap super admin password applied");
}

// Hostinger's Node.js hosting does not always pass PORT; 3000 is its default.
const rawPort = process.env["PORT"] || "3000";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

await prepareDatabase().catch((err) => {
  logger.error({ err }, "Database setup failed");
});

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  void ensureOrgDepartments();
  logger.info(`[email] ${describeMailSetup()}`);
});
