// OrbitDesk and magistick share the Hostinger "bpo" database. magistick owns the
// people (mg_users, bcrypt passwords); OrbitDesk keeps its own users table for
// ticket roles. A magistick account can sign in here, or arrive one-click from
// magistick through od_sso_handoffs, and gets an OrbitDesk user on first visit.
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { db, usersTable, eq, pool } from "@workspace/db";
import { digest, hashPassword } from "./security.js";
import { canUseApp, departmentIdFor } from "./org.js";
import { isServeMeNow } from "./site.js";

// this site's id in magistick's app list (serve-me-now is "dejoiy-it")
export const appId = () => (isServeMeNow() ? "dejoiy-it" : "orbitdesk");

export class NoAppAccess extends Error {}

type MgUser = { email: string; name: string; password_hash: string; role: string; status: string; department: string; must_change_password?: number | null };

/** magistick level -> OrbitDesk role, by the shared tiers (Director/CEO -> admin). Synced on every sign-in. */
const ROLE_MAP: Record<string, "super_admin" | "admin" | "manager" | "employee"> = {
  super_admin: "super_admin",
  director: "admin",
  admin: "admin",
  dept_head: "manager",
  sr_manager: "manager",
  ops_manager: "manager",
  asst_manager: "manager",
};

async function findMagistickUser(email: string): Promise<MgUser | null> {
  try {
    const { rows } = await pool.query(
      "SELECT email, name, password_hash, role, status, department, must_change_password FROM mg_users WHERE email = $1 LIMIT 1",
      [email.trim().toLowerCase()],
    );
    return (rows[0] as MgUser) ?? null;
  } catch {
    return null; // magistick not installed in this database
  }
}

/** The OrbitDesk user for an active magistick account (created on first visit). */
async function syncUser(mg: MgUser) {
  const email = mg.email.trim().toLowerCase();
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  const departmentId = await departmentIdFor(mg.department).catch((e) => { console.warn("[org] department lookup", e instanceof Error ? e.message.slice(0, 160) : e); return null; });
  let role: string = ROLE_MAP[mg.role] ?? "employee";
  // magistick decides the level; a desk agent set in OrbitDesk stays an agent
  if (existing) {
    if (role === "employee" && existing.role === "agent") role = "agent";
    if (existing.role === "super_admin") role = "super_admin"; // never lock the owner out of OrbitDesk
    // magistick owns the password: no OrbitDesk "change your password" step, and an active magistick account is active here
    if (existing.role !== role || (departmentId && existing.departmentId !== departmentId) || existing.name !== (mg.name || email) || existing.mustChangePassword || !existing.isActive) {
      await pool.query("UPDATE users SET role = $1, department_id = COALESCE($2, department_id), name = $3, must_change_password = false, is_active = true WHERE id = $4", [role, departmentId, mg.name || email, existing.id]);
      const [fresh] = await db.select().from(usersTable).where(eq(usersTable.id, existing.id)).limit(1);
      return fresh ?? existing;
    }
    return existing;
  }
  await pool.query(
    "INSERT INTO users (name, email, password_hash, role, department_id, must_change_password, is_active) VALUES ($1, $2, $3, $4, $5, false, true) ON CONFLICT (email) DO NOTHING",
    [mg.name || email, email, await hashPassword(randomBytes(32).toString("hex")), role, departmentId],
  );
  const [created] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  return created ?? null;
}

/** OrbitDesk user for an active magistick account, by email (server-to-server calls). */
export async function userForMagistickEmail(email: string) {
  const mg = await findMagistickUser(email);
  if (!mg || mg.status !== "active") return null;
  return syncUser(mg);
}

/** Email + magistick password -> OrbitDesk user, or null. */
export async function loginWithMagistick(email: string, password: string) {
  const mg = await findMagistickUser(email);
  if (!mg || mg.status !== "active" || !mg.password_hash) return null;
  const ok = await bcrypt.compare(password, mg.password_hash).catch(() => false);
  if (!ok) return null;
  if (Number(mg.must_change_password ?? 0) === 1) throw new MustChangeInMagistick();
  if (!(await canUseApp(mg.email, appId()))) throw new NoAppAccess();
  return syncUser(mg);
}

/** Thrown when a magistick account has a temporary password: it must be replaced in magistick before any app takes it. */
export class MustChangeInMagistick extends Error {}

/** True when this email belongs to a magistick account (then only magistick's password counts). */
export async function isMagistickPerson(email: string) {
  return !!(await findMagistickUser(email));
}

/** One-time token from magistick's /api/sso/orbitdesk -> OrbitDesk user, or null. */
export async function consumeHandoff(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const hash = digest(token);
  const { rows } = await pool.query(
    "SELECT email FROM od_sso_handoffs WHERE token_hash = $1 AND expires_at > now()",
    [hash],
  );
  const del = await pool.query("DELETE FROM od_sso_handoffs WHERE token_hash = $1", [hash]);
  if (!rows[0] || !del.rowCount) return null; // single use
  const mg = await findMagistickUser(String(rows[0].email));
  if (!mg || mg.status !== "active") return null;
  if (!(await canUseApp(mg.email, appId()))) throw new NoAppAccess();
  return syncUser(mg);
}
