/**
 * Who someone's team is, from the magistick reporting line (mg_users.manager_id),
 * and the "can see it because…" rules the portal adds on top of ticket access:
 * people in CC, and managers for the people who report to them (never for
 * tickets tagged confidential).
 */
import { pool } from "@workspace/db";

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** Lower-cased emails of everyone who reports to this person, directly or further down (5 levels). */
export async function reportEmails(email: string): Promise<string[]> {
  const out = new Set<string>();
  let ids: string[] = (
    await pool.query(`SELECT id FROM mg_users WHERE lower(email) = lower($1) LIMIT 1`, [email])
  ).rows.map((r) => String(r.id));
  for (let depth = 0; depth < 5 && ids.length; depth++) {
    const { rows } = await pool.query(
      `SELECT id, email FROM mg_users WHERE status = 'active' AND manager_id = ANY($1)`,
      [ids],
    );
    ids = [];
    for (const r of rows) {
      const e = String(r.email).toLowerCase();
      if (!out.has(e)) { out.add(e); ids.push(String(r.id)); }
    }
  }
  out.delete(email.toLowerCase());
  return [...out];
}

/** Cleans a CC list from a form: valid, unique, lower-cased emails, at most 10. */
export function cleanCc(raw: unknown, exclude: string[] = []): string[] {
  const skip = new Set(exclude.map((e) => e.toLowerCase()));
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,;\s]+/) : [];
  const out: string[] = [];
  for (const v of list) {
    const e = String(v ?? "").trim().toLowerCase();
    if (EMAIL_RE.test(e) && e.length <= 254 && !skip.has(e) && !out.includes(e)) out.push(e);
    if (out.length === 10) break;
  }
  return out;
}

const parse = (v: unknown): unknown => (typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);
const arr = (v: unknown): string[] => { const p = parse(v); return Array.isArray(p) ? p.map((x) => String(x).toLowerCase()) : []; };

/** True when this person is in the ticket's CC, or manages the person who raised it or is getting it. */
export async function seesTicketAsCcOrManager(user: { email: string }, ticketId: number): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT t.cc_emails, t.tags, t.raised_for_email, u.email AS creator FROM tickets t LEFT JOIN users u ON u.id = t.created_by_id WHERE t.id = $1`,
    [ticketId],
  );
  const t = rows[0];
  if (!t) return false;
  const me = user.email.toLowerCase();
  if (arr(t.cc_emails).includes(me)) return true;
  if (arr(t.tags).includes("confidential")) return false;
  const team = await reportEmails(me);
  return [String(t.creator ?? "").toLowerCase(), String(t.raised_for_email ?? "").toLowerCase()].some((e) => e && team.includes(e));
}
