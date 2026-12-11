import { DDL, SEED } from "./schema-sql";
import { randomBytes } from "node:crypto";
import type { Pool } from "./mysql-pg";

/** Create the od_ tables on first start (idempotent) and add the migration seed rows. */
export async function ensureSchema(pool: Pool) {
  for (const stmt of DDL) await pool.raw(stmt);
  for (const stmt of SEED) await pool.raw(stmt);
  // one-time sign-in tokens written by magistick (/api/sso/orbitdesk)
  await pool.raw(`CREATE TABLE IF NOT EXISTS od_sso_handoffs (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    email VARCHAR(191) NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  // shared secret for magistick server calls; both apps read it from this database
  await pool.raw(
    `INSERT IGNORE INTO od_system_settings ("key", value) VALUES ('service_key', '${randomBytes(32).toString("hex")}')`,
  );
}
