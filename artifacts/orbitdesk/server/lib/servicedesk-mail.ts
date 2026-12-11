/**
 * Ticket emails: ServiceDesk on serve-me-now, OrbitDesk Care on OrbitDesk.
 *
 * Sent as "<Agent> from ServiceDesk" <ServiceDesk@<this site's mail domain>>
 * with Reply-To set to the person who did the work, so a reply reaches a
 * human. Every email sent is recorded on the ticket (history "email_sent")
 * so the full conversation, including what went out by email, shows in
 * the ticket thread. Runs on serve-me-now and OrbitDesk alike; tickets from
 * the public websites (verification, web requests) keep their own emails.
 */
import { pool } from "@workspace/db";
import { isServeMeNow, mailDomain, siteOrigin, sendEmail } from "./emailService.js";
import { asServeMeNow } from "./site.js";
import { escapeHtml } from "./security.js";

// each site has its own sender: serve-me-now is ServiceDesk, OrbitDesk is OrbitDesk Care
const brand = () =>
  isServeMeNow()
    ? { desk: "ServiceDesk", site: "serve-me-now", from: `ServiceDesk@${mailDomain()}` }
    : { desk: "OrbitDesk Care", site: "OrbitDesk", from: `care@${mailDomain()}` };
const header = () =>
  isServeMeNow()
    ? `<tr><td style="background:#121212;padding:16px 24px;color:#fff;font-weight:800;font-size:18px;letter-spacing:-0.02em">serve<span style="background:#d9ff3a;color:#121212;padding:0 3px;border-radius:3px">-me-</span>now<span style="color:#ff6fb5">.</span> <span style="font-weight:600;font-size:12px;color:#bdbdb5;margin-left:6px">ServiceDesk</span></td></tr>`
    : `<tr><td style="background:#0f1b3d;padding:16px 24px;color:#fff;font-weight:800;font-size:18px;letter-spacing:-0.02em">Orbit<span style="color:#7cc4ff">Desk</span> <span style="font-weight:600;font-size:12px;color:#aebbe0;margin-left:6px">Care</span></td></tr>`;
const OUTSIDE_TAGS = ["business-website", "web-request", "bgv-request", "employment-verification"];
type Who = { id: number; name: string; email: string; role?: string };
type Recipient = { email: string; name: string; userId: number | null };
type Ticket = {
  id: number; ticket_number: string; subject: string; status: string;
  created_by_id: number; raised_for_user_id: number | null; raised_for_name: string | null; raised_for_email: string | null;
  assignee_id: number | null;
  tags: unknown; cc_emails: unknown;
};

const list = (v: unknown): string[] => {
  const arr = typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return []; } })() : v;
  return Array.isArray(arr) ? arr.map(String) : [];
};
const MAGISTICK = (process.env.MAGISTICK_URL || "https://magistick.dejoiy.com").replace(/\/$/, "");
const fromMagistick = (t: Ticket) => list(t.tags).includes("magistick");
const fromOutside = (t: Ticket) => list(t.tags).some((tag) => OUTSIDE_TAGS.includes(tag));
// magistick Get Help tickets are ServiceDesk work: always ServiceDesk mail, even when an agent works on orbitdesk.dejoiy.com
const inSite = <T>(t: Ticket, fn: () => Promise<T>) => (fromMagistick(t) ? asServeMeNow(fn) : fn());

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const STATUS: Record<string, string> = {
  open: "Open", in_progress: "In progress", pending: "Waiting on you", resolved: "Resolved", closed: "Closed",
};

async function loadTicket(id: number): Promise<Ticket | null> {
  const { rows } = await pool.query(
    `SELECT id, ticket_number, subject, status, created_by_id, raised_for_user_id, raised_for_name, raised_for_email, assignee_id,
            tags, cc_emails
     FROM tickets WHERE id = $1`,
    [id],
  );
  return (rows[0] as Ticket) ?? null;
}

async function user(id: number | null): Promise<Who | null> {
  if (!id) return null;
  const { rows } = await pool.query(`SELECT id, name, email, role, is_active FROM users WHERE id = $1`, [id]);
  return rows[0]?.is_active ? (rows[0] as Who) : null;
}

/** The person who raised it, the person it is for, and everyone in CC. */
async function requesters(t: Ticket): Promise<Recipient[]> {
  const out = new Map<string, Recipient>();
  const creator = await user(t.created_by_id);
  if (creator) out.set(creator.email.toLowerCase(), { email: creator.email, name: creator.name, userId: creator.id });
  const forUser = await user(t.raised_for_user_id);
  if (forUser) out.set(forUser.email.toLowerCase(), { email: forUser.email, name: forUser.name, userId: forUser.id });
  else if (t.raised_for_email) out.set(t.raised_for_email.toLowerCase(), { email: t.raised_for_email, name: t.raised_for_name ?? t.raised_for_email, userId: null });
  for (const cc of list(t.cc_emails)) {
    const email = cc.trim();
    if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) && !out.has(email.toLowerCase())) out.set(email.toLowerCase(), { email, name: email, userId: null });
  }
  return [...out.values()].slice(0, 20);
}

function page(opts: { heading: string; ticket: Ticket; message?: string; by?: string; note?: string; cta: string; href: string }) {
  const { ticket: t } = opts;
  const msg = opts.message
    ? `<div style="margin:20px 0;padding:16px 18px;background:#f6f5ef;border-left:4px solid #d9ff3a;border-radius:8px;white-space:pre-wrap;font-size:15px;line-height:1.55;color:#121212">${escapeHtml(opts.message)}</div>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#efeee7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#121212">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1.5px solid #121212;border-radius:16px;overflow:hidden">
${header()}
<tr><td style="padding:24px">
<p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#5d5d55;letter-spacing:0.04em">${escapeHtml(t.ticket_number)} · ${escapeHtml(STATUS[t.status] ?? t.status)}</p>
<h1 style="margin:0;font-size:21px;line-height:1.3;letter-spacing:-0.01em">${escapeHtml(opts.heading)}</h1>
<p style="margin:8px 0 0;font-size:14px;color:#5d5d55">${escapeHtml(t.subject)}</p>
${opts.by ? `<p style="margin:18px 0 0;font-size:13px;color:#5d5d55"><b style="color:#121212">${escapeHtml(opts.by)}</b> wrote:</p>` : ""}
${msg}
${opts.note ? `<p style="margin:18px 0 0;font-size:14.5px;line-height:1.55;color:#121212">${escapeHtml(opts.note)}</p>` : ""}
<a href="${opts.href}" style="display:inline-block;margin-top:${opts.message ? 0 : 20}px;background:#d9ff3a;color:#121212;text-decoration:none;font-weight:800;font-size:14px;padding:12px 18px;border-radius:10px;border:1.5px solid #121212">${escapeHtml(opts.cta)}</a>
<p style="margin:22px 0 0;font-size:12px;color:#8a8a80;line-height:1.5">Use the button to reply so it stays on your ticket and the whole team sees it.</p>
</td></tr></table>
<p style="font-size:11px;color:#8a8a80;margin:14px 0 0">DEJOIY India Private Limited · ${siteOrigin().replace("https://", "")}</p>
</td></tr></table></body></html>`;
}

async function deliver(t: Ticket, to: Recipient[], subject: string, html: string, actor: Who | null, note: Record<string, unknown>) {
  if (fromOutside(t)) return; // website requesters get their own verification emails
  const list = to.filter((r) => r.email && (!actor || r.email.toLowerCase() !== actor.email.toLowerCase()));
  if (!list.length) return;
  const fromName = actor && actor.role !== "employee" ? `${first(actor.name)} from ${brand().desk}` : actor ? `${actor.name} via ${brand().desk}` : brand().desk;
  try {
    await sendEmail(list.map((r) => r.email), subject, html, undefined, undefined, {
      fromEmail: brand().from,
      fromName,
      replyTo: actor?.email,
    });
    await pool.query(
      `INSERT INTO ticket_history (ticket_id, action, old_value, new_value, changed_by_id) VALUES ($1, 'email_sent', $2, $3, $4)`,
      [t.id, subject.slice(0, 300), JSON.stringify({ ...note, to: list.map((r) => r.email), from: fromName }), actor?.id ?? 0],
    );
  } catch (err) {
    console.warn("[servicedesk-mail] not sent", { ticket: t.id, err: err instanceof Error ? err.message.slice(0, 160) : "error" });
  }
}

/** Back to wherever the ticket was raised: magistick Get Help or serve-me-now. */
const link = (t: Ticket) => (fromMagistick(t) ? `${MAGISTICK}/help?ticket=${t.id}` : `${siteOrigin()}/it/issues/${t.id}`);
const openCta = (t: Ticket) => (fromMagistick(t) ? "View and reply in magistick Get Help" : `View and reply on ${brand().site}`);

/** New ticket (report form or a catalog request turning into work). */
export async function mailTicketCreated(ticketId: number) {
  const t = await loadTicket(ticketId);
  if (!t) return;
  await inSite(t, async () =>
    deliver(t, await requesters(t), `[${t.ticket_number}] We've got it: ${t.subject}`,
      page({ heading: "We've got your request", ticket: t, cta: openCta(t), href: link(t) }), null, { kind: "created" }));
}

/** A public reply. Agent → the requesters; requester → whoever is working on it. */
export async function mailTicketReply(ticketId: number, commentId: number, actorId: number) {
  const [t, actor] = await Promise.all([loadTicket(ticketId), user(actorId)]);
  if (!t || !actor) return;
  const { rows } = await pool.query(`SELECT content, is_internal FROM ticket_comments WHERE id = $1`, [commentId]);
  if (!rows[0] || rows[0].is_internal) return;
  await inSite(t, async () => {
  const people = await requesters(t);
  const fromRequester = people.some((p) => p.userId === actor.id);
  const to = fromRequester ? [await user(t.assignee_id)].filter((u): u is Who => !!u).map((u) => ({ email: u.email, name: u.name, userId: u.id })) : people;
  const href = fromRequester ? `${siteOrigin()}/it/console/queue/${t.id}` : link(t);
  await deliver(t, to, `Re: [${t.ticket_number}] ${t.subject}`,
    page({ heading: fromRequester ? `${actor.name} replied` : `Update from ${first(actor.name)}`, ticket: t, message: String(rows[0].content), by: actor.name, cta: fromRequester ? "Open the conversation" : openCta(t), href }),
    actor, { kind: "reply", commentId });
  });
}

/** Status moved by someone working on it. */
export async function mailTicketStatus(ticketId: number, actorId: number, from: string, to: string) {
  if (from === to || !["in_progress", "pending", "resolved", "closed"].includes(to)) return;
  const [t, actor] = await Promise.all([loadTicket(ticketId), user(actorId)]);
  if (!t) return;
  const heading = { in_progress: "We're working on it", pending: "We need something from you", resolved: "Done. Please check it's sorted", closed: "This request is closed" }[to]!;
  // Get Help: 24-hour reply window and a rating, both in magistick
  const note = to === "resolved" && fromMagistick(t)
    ? "Should you have any further concern, you can reply to this ticket within 24 hours. After that the reply option closes. Please also rate how we did, it takes a few seconds."
    : undefined;
  const cta = to === "resolved" ? (fromMagistick(t) ? "Rate us or reply in Get Help" : "Not sorted? Reply here") : openCta(t);
  await inSite(t, async () =>
    deliver(t, await requesters(t), `[${t.ticket_number}] ${STATUS[to]}: ${t.subject}`,
      page({ heading, ticket: t, by: actor?.name, note, cta, href: link(t) }),
      actor, { kind: "status", status: to }));
}

/* ── Catalog requests: a mail as soon as one is sent ─────────────────── */

type ReqRow = { id: number; request_number: string; status: string; requester_id: number; form_data: unknown; item_name: string; approvals: number };

async function loadRequest(requestId: number) {
  const { rows } = await pool.query(
    `SELECT r.id, r.request_number, r.status, r.requester_id, r.form_data, i.name AS item_name,
            JSON_LENGTH(COALESCE(i.approval_chain, '[]')) AS approvals
     FROM service_catalog_requests r JOIN service_catalog_items i ON i.id = r.item_id WHERE r.id = $1`,
    [requestId],
  );
  return rows[0] as ReqRow | undefined;
}

/** Requester, the person it's for and everyone in CC. */
async function requestPeople(r: ReqRow): Promise<Recipient[]> {
  const data = (typeof r.form_data === "string" ? JSON.parse(r.form_data) : r.form_data ?? {}) as Record<string, unknown>;
  const to = new Map<string, Recipient>();
  const me = await user(r.requester_id);
  if (me) to.set(me.email.toLowerCase(), { email: me.email, name: me.name, userId: me.id });
  const f = data._requested_for as { email?: string; name?: string } | undefined;
  if (f?.email) to.set(f.email.toLowerCase(), { email: f.email, name: f.name ?? f.email, userId: null });
  for (const cc of list(data._cc)) if (!to.has(cc.toLowerCase())) to.set(cc.toLowerCase(), { email: cc, name: cc, userId: null });
  return [...to.values()].slice(0, 20);
}

async function sendRequestMail(r: ReqRow, to: string[], subject: string, html: string) {
  try {
    await sendEmail(to, subject, html, undefined, undefined, { fromEmail: brand().from, fromName: brand().desk });
  } catch (err) {
    console.warn("[servicedesk-mail] request mail not sent", { request: r.id, err: err instanceof Error ? err.message.slice(0, 160) : "error" });
  }
}

/** The people who can approve the waiting step: users with that role, else admins. */
export async function mailApprovalNeeded(requestId: number) {
  const r = await loadRequest(requestId);
  if (!r) return;
  const { rows: step } = await pool.query(
    `SELECT approver_role FROM approvals WHERE entity_type = 'catalog_request' AND entity_id = $1 AND status = 'pending'
     ORDER BY step_order LIMIT 1`,
    [String(requestId)],
  );
  const role = step[0]?.approver_role as string | undefined;
  if (!role) return;
  let { rows } = await pool.query(`SELECT email FROM users WHERE role = $1 AND email IS NOT NULL LIMIT 10`, [role]);
  if (!rows.length) ({ rows } = await pool.query(`SELECT email FROM users WHERE role IN ('admin','super_admin') AND email IS NOT NULL LIMIT 10`));
  const asker = await user(r.requester_id);
  const to = rows.map((x) => String(x.email)).filter((e) => e.toLowerCase() !== asker?.email.toLowerCase());
  if (!to.length) return;
  const pseudo = { id: r.id, ticket_number: r.request_number, subject: r.item_name, status: "pending" } as Ticket;
  await sendRequestMail(r, to, `[${r.request_number}] Needs your approval: ${r.item_name}`, page({
    heading: "A request needs your approval",
    ticket: pseudo,
    message: `${asker?.name ?? "Someone"} asked for ${r.item_name}. Approve or reject it so the team can start.`,
    cta: "Review it",
    href: `${siteOrigin()}/it/console/approvals`,
  }));
}

/** Approved (work starts) or rejected, to the requester, the person it's for and CC. */
export async function mailRequestDecision(requestId: number, decision: "approved" | "rejected", approverId: number, comment: string | null) {
  const r = await loadRequest(requestId);
  if (!r) return;
  const [people, approver] = await Promise.all([requestPeople(r), user(approverId)]);
  if (!people.length) return;
  const ok = decision === "approved";
  const who = approver ? first(approver.name) : "Your approver";
  const pseudo = { id: r.id, ticket_number: r.request_number, subject: r.item_name, status: ok ? "in_progress" : "closed" } as Ticket;
  await sendRequestMail(r, people.map((p) => p.email), `[${r.request_number}] ${ok ? "Approved" : "Not approved"}: ${r.item_name}`, page({
    heading: ok ? "Approved. We're on it" : "This request wasn't approved",
    ticket: pseudo,
    message: `${who} ${ok ? "approved" : "rejected"} it.${comment ? ` Note: ${comment}` : ""}${ok ? " You'll hear from us when it's done." : ""}`,
    cta: `Open it on ${brand().site}`,
    href: `${siteOrigin()}/it/requests/${r.id}`,
  }));
}

/** "We've got your request" to the requester, the person it's for and everyone in CC. */
export async function mailRequestCreated(requestId: number) {
  const r = await loadRequest(requestId);
  if (!r) return;
  const recipients = await requestPeople(r);
  if (!recipients.length) return;
  const waiting = Number(r.approvals) > 0 && r.status !== "approved";
  const pseudo = { id: r.id, ticket_number: r.request_number, subject: r.item_name, status: waiting ? "pending" : "open" } as Ticket;
  const html = page({
    heading: waiting ? "Got it. It's waiting for approval" : "We've got your request",
    ticket: pseudo,
    message: waiting ? "Your manager has been asked to approve it. You'll hear from us as soon as it moves." : undefined,
    cta: `Track it on ${brand().site}`,
    href: `${siteOrigin()}/it/requests/${r.id}`,
  });
  try {
    await sendEmail(recipients.map((p) => p.email), `[${r.request_number}] ${waiting ? "Waiting for approval" : "We've got it"}: ${r.item_name}`, html, undefined, undefined, {
      fromEmail: brand().from,
      fromName: brand().desk,
    });
  } catch (err) {
    console.warn("[servicedesk-mail] request mail not sent", { request: r.id, err: err instanceof Error ? err.message.slice(0, 160) : "error" });
  }
}
