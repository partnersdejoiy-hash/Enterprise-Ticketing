/**
 * The shared DEJOIY BPO org structure (org_departments / org_designations, written by
 * magistick). OrbitDesk keeps its own departments table for ticket queues; this makes
 * sure every shared department exists there under the same name.
 */
import { pool } from "@workspace/db";

export async function ensureOrgDepartments() {
  try {
    const { rows } = await pool.query(`SELECT name FROM org_departments WHERE active ORDER BY sort_order`);
    const { rows: have } = await pool.query(`SELECT lower(name) AS n FROM departments`);
    const known = new Set(have.map((r) => String(r.n)));
    for (const r of rows) {
      if (known.has(String(r.name).toLowerCase())) continue;
      await pool.query(`INSERT INTO departments (name, description) VALUES ($1, $2)`, [r.name, "Shared DEJOIY department"]);
    }
  } catch (err) {
    // magistick hasn't created the shared tables yet; try again on the next start
    console.warn("[org] shared departments not synced", err instanceof Error ? err.message.slice(0, 120) : err);
  }
}

/** OrbitDesk department id for a magistick department id (e.g. "wfm" -> "Workforce Management"). */
export async function departmentIdFor(mgDepartment: string): Promise<number | null> {
  // two lookups, not a join: the shared tables and OrbitDesk's use different collations
  const { rows: o } = await pool.query(`SELECT name FROM org_departments WHERE id = $1 LIMIT 1`, [mgDepartment]);
  if (!o[0]) return null;
  const { rows } = await pool.query(`SELECT id, name FROM departments`);
  const hit = rows.find((r) => String(r.name).toLowerCase() === String(o[0].name).toLowerCase());
  return hit ? Number(hit.id) : null;
}

/**
 * Same rule as magistick's access sheet: Super Admin always; a per-person setting in
 * org_app_access wins; otherwise the app's level rule and department rule.
 */
export async function canUseApp(email: string, appId: string): Promise<boolean> {
  const { rows: u } = await pool.query(`SELECT id, role, department FROM mg_users WHERE email = $1 LIMIT 1`, [email.trim().toLowerCase()]);
  const me = u[0];
  if (!me) return false;
  if (me.role === "super_admin") return true;
  try {
    const { rows: o } = await pool.query(`SELECT allowed FROM org_app_access WHERE user_id = $1 AND app_id = $2`, [me.id, appId]);
    if (o[0]) return o[0].allowed === true || o[0].allowed === 1;
  } catch { /* sheet not created yet: fall through to the rule */ }
  const { rows: p } = await pool.query(`SELECT allowed FROM mg_app_permissions WHERE app_id = $1 AND role = $2`, [appId, me.role]);
  if (p[0] && !(p[0].allowed === true || p[0].allowed === 1)) return false;
  const { rows: d } = await pool.query(`SELECT department FROM mg_app_departments WHERE app_id = $1`, [appId]);
  return d.length === 0 || d.some((r) => r.department === me.department);
}
