import { isServeMeNow, mailDomain, siteOrigin } from "./site.js";
import nodemailer from "nodemailer";
import { db, systemSettingsTable, emailAccountsTable, eq } from "@workspace/db";
import { escapeHtml } from "./security.js";
import { getDecryptedCredentials } from "./email-credentials.js";
import {
  encryptSecret,
  decryptSecret,
  isEncrypted,
} from "./credential-vault.js";

export interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
  enabled: boolean;
}

const DEFAULT_FROM_EMAIL = "noreply.notifications@dejoiy.com";
// the request's own host decides the sender (see site.ts)
export { isServeMeNow, mailDomain, siteOrigin };
// serve-me-now may have its own Swiss Mail key (a key can be limited to one sending domain)
const mailKeyRaw = () => ((isServeMeNow() && process.env.SWISS_MAIL_API_SERVE_ME_NOW) || process.env.SWISS_MAIL_API || "").trim();
const defaultFromName = () => (isServeMeNow() ? "serve-me-now by DEJOIY" : "OrbitDesk by Dejoiy");

export const EMAIL_NOT_CONFIGURED_ERROR = "Email service is not configured";

export interface AgentFromAddress {
  email: string;
  name: string;
}

/**
 * Per-agent sender identity for AI team chat email, e.g. "Mew" ->
 * { email: "mew-orbitdesk@dejoiy.com", name: "Mew · OrbitDesk AI" }.
 * Requires the dejoiy.com domain to be a verified identity in the
 * SMTP provider (e.g. Amazon SES) for delivery to succeed.
 */
export function getAgentFromAddress(workerName: string): AgentFromAddress {
  const display = (workerName || "").trim() || "Agent";
  const slug = display.toLowerCase().replace(/[^a-z0-9]/g, "") || "agent";
  return {
    email: `${slug}-orbitdesk@dejoiy.com`,
    name: `${display} · OrbitDesk AI`,
  };
}

export interface SendEmailOptions {
  fromEmail?: string;
  fromName?: string;
  replyTo?: string;
}

async function getEmailConfig(): Promise<EmailConfig> {
  try {
    // First: try primary account from email_accounts table
    const accounts = await db.select().from(emailAccountsTable);
    const primary = accounts.find(
      (a) => a.isPrimarySender && a.smtpEnabled && a.smtpHost && a.smtpUser,
    );
    const anySmtp = accounts.find(
      (a) => a.smtpEnabled && a.smtpHost && a.smtpUser,
    );
    const chosen = primary ?? anySmtp;
    if (chosen) {
      // Passwords are stored encrypted at rest (migration 009); decrypt for
      // the SMTP handshake only. Unmigrated rows are migrated on read.
      const creds = await getDecryptedCredentials(chosen.id).catch(() => ({
        smtpPass: "",
        imapPass: "",
      }));
      return {
        host: chosen.smtpHost ?? "",
        port: chosen.smtpPort ?? 587,
        secure: !!chosen.smtpSecure,
        user: chosen.smtpUser ?? "",
        pass: creds.smtpPass,
        fromEmail:
          chosen.smtpFromEmail || chosen.smtpUser || DEFAULT_FROM_EMAIL,
        fromName: chosen.smtpFromName || defaultFromName(),
        enabled: true,
      };
    }

    // Fallback: legacy system_settings SMTP config. The password may be
    // vault-encrypted (new writes) or legacy plaintext (old rows) — handle
    // both; new writes via PUT /settings/email are always encrypted.
    const rows = await db.select().from(systemSettingsTable);
    const get = (key: string) => rows.find((r) => r.key === key)?.value ?? "";
    const legacyPass = get("smtp_pass") || "";
    let legacyDecrypted = "";
    try {
      legacyDecrypted = legacyPass
        ? isEncrypted(legacyPass)
          ? decryptSecret(legacyPass)
          : legacyPass
        : "";
    } catch {
      legacyDecrypted = "";
    }
    return {
      host: get("smtp_host") || "",
      port: parseInt(get("smtp_port") || "587"),
      secure: get("smtp_secure") === "true",
      user: get("smtp_user") || "",
      pass: legacyDecrypted,
      fromEmail: get("email_from") || DEFAULT_FROM_EMAIL,
      fromName: get("email_from_name") || defaultFromName(),
      enabled: get("email_enabled") === "true",
    };
  } catch {
    return {
      host: "",
      port: 587,
      secure: false,
      user: "",
      pass: "",
      fromEmail: DEFAULT_FROM_EMAIL,
      fromName: defaultFromName(),
      enabled: false,
    };
  }
}

function createTransporter(cfg: EmailConfig) {
  return nodemailer.createTransport({
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });
}

function baseTemplate(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f3f4f6;color:#1f2937}
  .wrap{max-width:600px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 8px rgba(0,0,0,.08)}
  .header{background:#1e40af;padding:24px 32px;display:flex;align-items:center;gap:12px}
  .header-title{color:#fff;font-size:18px;font-weight:700;letter-spacing:-.01em}
  .header-sub{color:rgba(255,255,255,.7);font-size:11px;margin-top:2px}
  .body{padding:32px}.body h2{font-size:17px;font-weight:700;margin-bottom:8px}
  .body p{font-size:14px;color:#374151;line-height:1.6;margin-bottom:12px}
  .card{background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:20px 0}
  .card-row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f3f4f6;font-size:13px}
  .card-row:last-child{border-bottom:none}.card-row .label{color:#6b7280;font-weight:500}.card-row .val{font-weight:600;color:#111827}
  .badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.03em}
  .badge-open{background:#fef3c7;color:#92400e}.badge-resolved{background:#d1fae5;color:#065f46}
  .badge-closed{background:#f3f4f6;color:#374151}.badge-in_progress{background:#dbeafe;color:#1e40af}
  .badge-urgent{background:#fee2e2;color:#991b1b}.badge-high{background:#fef3c7;color:#92400e}
  .footer{background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 32px;text-align:center;font-size:11px;color:#9ca3af}
  </style></head><body><div class="wrap">
  <div class="header"><div><div class="header-title">OrbitDesk</div><div class="header-sub">Powered by Dejoiy &bull; Enterprise Ticketing</div></div></div>
  <div class="body">${bodyHtml}</div>
  <div class="footer">This is an automated message from ${defaultFromName()}. Please do not reply to this email.<br>&copy; ${new Date().getFullYear()} Dejoiy. All rights reserved.</div>
  </div></body></html>`;
}

function statusBadge(status: string): string {
  // The CSS class is whitelisted (alphanumeric/underscore only); the label
  // is HTML-escaped. Status values can be user-influenced via ticket data.
  const safeClass = String(status).replace(/[^a-z0-9_]/gi, "") || "open";
  return `<span class="badge badge-${safeClass}">${escapeHtml(String(status).replace("_", " "))}</span>`;
}

export interface EmailAttachmentInput {
  filename: string;
  content: string;
  encoding: "base64";
  contentType: string;
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** One line at startup saying whether mail can go out (never prints the key). */
export function describeMailSetup(): string {
  const check = (raw: string, who: string) =>
    !raw.trim()
      ? `${who}: no key`
      : /dsm_[A-Za-z0-9_-]+/.test(raw)
        ? `${who}: key found`
        : `${who}: not a Swiss Mail key (${raw.trim().length} characters starting "${raw.trim().slice(0, 3)}")`;
  const smn = process.env.SWISS_MAIL_API_SERVE_ME_NOW ?? "";
  return [
    check(process.env.SWISS_MAIL_API ?? "", "OrbitDesk care@orbitdesk.dejoiy.com"),
    smn
      ? check(smn, "serve-me-now ServiceDesk@serve-me-now.dejoiy.com")
      : "serve-me-now ServiceDesk@serve-me-now.dejoiy.com: SWISS_MAIL_API_SERVE_ME_NOW not set, using the OrbitDesk key (Swiss Mail refuses it if serve-me-now.dejoiy.com is in another project)",
  ].join(" | ");
}

// Dejoiy Swiss Mail (Resend-style HTTP API). SWISS_MAIL_API holds the dsm_ API key;
// tolerate a pasted "KEY=" prefix, quotes or a full "Bearer dsm_..." value.
function swissMailKey(): string {
  const raw = mailKeyRaw();
  return /dsm_[A-Za-z0-9_-]+/.exec(raw)?.[0] ?? "";
}
export function swissMailEnabled(): boolean {
  return !!swissMailKey();
}

async function sendViaSwissMail(
  to: string[],
  subject: string,
  html: string,
  attachments?: EmailAttachmentInput[],
  cc?: string[],
  opts?: SendEmailOptions,
) {
  const base = (process.env.SWISS_MAIL_URL || "https://api-swiss.dejoiy.com").replace(/\/+$/, "");
  // only addresses on this site's own mail domain are allowed as sender
  const ownDomain = `@${mailDomain()}`;
  const fromEmail = (opts?.fromEmail?.trim() && opts.fromEmail.trim().toLowerCase().endsWith(ownDomain))
    ? opts.fromEmail.trim()
    : process.env.SWISS_MAIL_FROM?.trim() || `no-reply@${mailDomain()}`;
  const fromName = (opts?.fromName?.trim() || defaultFromName()).replace(/[<>"]/g, "");
  // shortcut: the JSON endpoint has no attachment field; files stay in OrbitDesk and the mail says so.
  const note = attachments?.length
    ? `<p style="color:#6b6963;font-size:13px">${attachments.length} attachment(s) are available on the ticket in OrbitDesk.</p>`
    : "";
  const r = await fetch(`${base}/emails`, {
    method: "POST",
    headers: { Authorization: `Bearer ${swissMailKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${fromName} <${fromEmail}>`,
      to: [...to, ...(cc ?? [])].slice(0, 50),
      subject,
      html: html + note,
      text: htmlToText(html),
      reply_to: opts?.replyTo?.trim() || process.env.SWISS_MAIL_REPLY_TO?.trim() || undefined,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const body = await r.text().catch(() => "");
    throw new Error(`Swiss Mail rejected the email (${r.status}): ${body.slice(0, 200)}`);
  }
}

export async function sendEmail(
  to: string | string[],
  subject: string,
  html: string,
  attachments?: EmailAttachmentInput[],
  cc?: string | string[],
  opts?: SendEmailOptions,
): Promise<void> {
  if (swissMailEnabled()) {
    const list = (v?: string | string[]) => (v ? (Array.isArray(v) ? v : v.split(",")).map((x) => x.trim()).filter(Boolean) : []);
    return sendViaSwissMail(list(to), subject, html, attachments, list(cc), opts);
  }
  const cfg = await getEmailConfig();
  if (!cfg.enabled || !cfg.host) {
    throw new Error(EMAIL_NOT_CONFIGURED_ERROR);
  }
  const fromEmail = opts?.fromEmail?.trim() || cfg.fromEmail;
  const fromName = opts?.fromName?.trim() || cfg.fromName;
  try {
    const transporter = createTransporter(cfg);
    const recipients = Array.isArray(to) ? to.join(", ") : to;
    const ccRecipients = cc
      ? Array.isArray(cc)
        ? cc.join(", ")
        : cc
      : undefined;
    const messageId = `<${Date.now()}.${Math.random().toString(36).slice(2)}@${fromEmail.split("@")[1] || "orbitdesk.app"}>`;
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      replyTo: `"${fromName}" <${fromEmail}>`,
      to: recipients,
      ...(ccRecipients ? { cc: ccRecipients } : {}),
      subject,
      messageId,
      headers: {
        "X-Mailer": "OrbitDesk by Dejoiy",
        "X-Priority": "3",
        Precedence: "bulk",
        "List-Unsubscribe": `<mailto:${fromEmail}?subject=unsubscribe>`,
      },
      text: htmlToText(html),
      html,
      attachments: attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(
          a.content.replace(/^data:[^;]+;base64,/, ""),
          "base64",
        ),
        contentType: a.contentType,
      })),
    });
  } catch (err: any) {
    // SMTP error class only (EAUTH, ETIMEDOUT, 535...) — never credentials.
    const code = [err?.code, err?.responseCode].filter(Boolean).join(" ");
    console.warn("SMTP send failed", {
      code: err?.code,
      responseCode: err?.responseCode,
      command: err?.command,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
    });
    throw new Error(code ? `Email delivery failed (${code})` : "Email delivery failed");
  }
}

export async function sendTicketCreatedEmail(opts: {
  ticketNumber: string;
  subject: string;
  status: string;
  priority: string;
  departmentName?: string;
  createdByName: string;
  raisedForName?: string;
  raisedForEmail?: string;
  createdByEmail?: string;
  ccEmails?: string[];
}): Promise<void> {
  return; // replaced by the ServiceDesk mail (servicedesk-mail.ts) on every site
  const to: string[] = [];
  if (opts.createdByEmail) to.push(opts.createdByEmail);
  if (opts.raisedForEmail && opts.raisedForEmail !== opts.createdByEmail)
    to.push(opts.raisedForEmail);
  if (!to.length) return;

  const forLine = opts.raisedForName
    ? `<p>This ticket was raised by <strong>${escapeHtml(opts.createdByName)}</strong> on behalf of <strong>${escapeHtml(opts.raisedForName)}</strong>.</p>`
    : `<p>Your ticket has been received and assigned a tracking number. Our team will review and respond shortly.</p>`;

  const html = baseTemplate(
    `Ticket Created: ${escapeHtml(opts.ticketNumber)}`,
    `
    <h2>Ticket Created Successfully</h2>
    ${forLine}
    <div class="card">
      <div class="card-row"><span class="label">Ticket #</span><span class="val">${escapeHtml(opts.ticketNumber)}</span></div>
      <div class="card-row"><span class="label">Subject</span><span class="val">${escapeHtml(opts.subject)}</span></div>
      <div class="card-row"><span class="label">Status</span><span class="val">${statusBadge(opts.status)}</span></div>
      <div class="card-row"><span class="label">Priority</span><span class="val">${statusBadge(opts.priority)}</span></div>
      ${opts.departmentName ? `<div class="card-row"><span class="label">Department</span><span class="val">${escapeHtml(opts.departmentName)}</span></div>` : ""}
    </div>
    <p>You will be notified when there are updates. Please keep this ticket number for reference.</p>
  `,
  );

  const cc = (opts.ccEmails ?? []).filter((e) => !to.includes(e));
  await sendEmail(
    to,
    `[OrbitDesk] Ticket Created: ${opts.ticketNumber}`,
    html,
    undefined,
    cc.length ? cc : undefined,
  );
}

export async function sendTicketStatusEmail(opts: {
  ticketNumber: string;
  subject: string;
  oldStatus: string;
  newStatus: string;
  priority: string;
  departmentName?: string;
  changedByName: string;
  raisedForEmail?: string;
  createdByEmail?: string;
}): Promise<void> {
  return; // replaced by the ServiceDesk status mail (servicedesk-mail.ts)
  const to: string[] = [];
  if (opts.createdByEmail) to.push(opts.createdByEmail);
  if (opts.raisedForEmail && opts.raisedForEmail !== opts.createdByEmail)
    to.push(opts.raisedForEmail);
  const { acceptsStatusEmail } = await import("./ticket-notifications.js");
  const recipients = (
    await Promise.all(
      to.map(async (email) =>
        (await acceptsStatusEmail(email)) ? email : null,
      ),
    )
  ).filter((email): email is string => !!email);
  if (!recipients.length) return;

  const actionMap: Record<string, { title: string; msg: string }> = {
    resolved: {
      title: "Ticket Resolved",
      msg: `Your ticket has been resolved by <strong>${escapeHtml(opts.changedByName)}</strong>. If you have further questions, please open a new ticket.`,
    },
    closed: {
      title: "Ticket Closed",
      msg: `Your ticket has been closed. Thank you for using OrbitDesk.`,
    },
    in_progress: {
      title: "Ticket In Progress",
      msg: `Our team is now actively working on your ticket.`,
    },
    waiting: {
      title: "Ticket Awaiting Your Response",
      msg: `Your ticket is waiting for additional information from you.`,
    },
    assigned: {
      title: "Ticket Assigned",
      msg: `Your ticket has been assigned and will be attended to shortly.`,
    },
    open: { title: "Ticket Reopened", msg: `Your ticket has been reopened.` },
  };
  const info = actionMap[opts.newStatus] ?? {
    title: `Ticket Status Updated`,
    msg: `Your ticket status has been updated to <strong>${escapeHtml(opts.newStatus.replace("_", " "))}</strong>.`,
  };

  const html = baseTemplate(
    `${escapeHtml(info.title)}: ${escapeHtml(opts.ticketNumber)}`,
    `
    <h2>${escapeHtml(info.title)}</h2>
    <p>${info.msg}</p>
    <div class="card">
      <div class="card-row"><span class="label">Ticket #</span><span class="val">${escapeHtml(opts.ticketNumber)}</span></div>
      <div class="card-row"><span class="label">Subject</span><span class="val">${escapeHtml(opts.subject)}</span></div>
      <div class="card-row"><span class="label">Previous Status</span><span class="val">${statusBadge(opts.oldStatus)}</span></div>
      <div class="card-row"><span class="label">New Status</span><span class="val">${statusBadge(opts.newStatus)}</span></div>
      ${opts.departmentName ? `<div class="card-row"><span class="label">Department</span><span class="val">${escapeHtml(opts.departmentName)}</span></div>` : ""}
    </div>
  `,
  );

  await sendEmail(
    recipients,
    `[OrbitDesk] ${info.title}: ${opts.ticketNumber}`,
    html,
  );
}

export async function sendDocumentRequestEmail(opts: {
  ticketNumber: string;
  subject: string;
  status: string;
  requesterEmail: string;
  requesterName: string;
  changedByName?: string;
}): Promise<void> {
  if (!opts.requesterEmail) return;

  const isNew = opts.status === "open";
  const title = isNew
    ? "Document Request Received"
    : `Document Request ${opts.status.replace("_", " ")}`;

  const html = baseTemplate(
    `${escapeHtml(title)}: ${escapeHtml(opts.ticketNumber)}`,
    `
    <h2>${escapeHtml(title)}</h2>
    <p>Hi <strong>${escapeHtml(opts.requesterName)}</strong>,</p>
    <p>${
      isNew
        ? "Your document request has been received and is being processed by the HR team."
        : `Your document request status has been updated${opts.changedByName ? ` by <strong>${escapeHtml(opts.changedByName)}</strong>` : ""}.`
    }</p>
    <div class="card">
      <div class="card-row"><span class="label">Request #</span><span class="val">${escapeHtml(opts.ticketNumber)}</span></div>
      <div class="card-row"><span class="label">Document</span><span class="val">${escapeHtml(opts.subject.replace("Document Request: ", ""))}</span></div>
      <div class="card-row"><span class="label">Status</span><span class="val">${statusBadge(opts.status)}</span></div>
    </div>
    <p>${isNew ? "You will receive updates via email as your request progresses." : ""}</p>
  `,
  );

  await sendEmail(
    opts.requesterEmail,
    `[OrbitDesk] ${title}: ${opts.ticketNumber}`,
    html,
  );
}

export async function saveEmailConfig(
  config: Partial<EmailConfig>,
): Promise<void> {
  const entries: [string, string][] = [
    [
      "email_enabled",
      config.enabled !== undefined ? String(config.enabled) : undefined,
    ],
    ["smtp_host", config.host],
    ["smtp_port", config.port !== undefined ? String(config.port) : undefined],
    [
      "smtp_secure",
      config.secure !== undefined ? String(config.secure) : undefined,
    ],
    ["smtp_user", config.user],
    ["smtp_pass", config.pass],
    ["email_from", config.fromEmail],
    ["email_from_name", config.fromName],
  ].filter(([, v]) => v !== undefined) as [string, string][];

  for (const [key, value] of entries) {
    await db
      .insert(systemSettingsTable)
      .values({ key, value })
      .onConflictDoUpdate({
        target: systemSettingsTable.key,
        set: { value, updatedAt: new Date() },
      });
  }
}

export { getEmailConfig };

/**
 * Send an email as an AI agent (e.g. "Mew" -> "mew-orbitdesk@dejoiy.com").
 * Never throws: if email is not configured the send is skipped with a
 * console warning, so automatic agent emails can never break ticket flows.
 */
export async function sendAgentEmail(
  workerName: string,
  to: string,
  subject: string,
  htmlBody: string,
): Promise<void> {
  const from = getAgentFromAddress(workerName);
  try {
    await sendEmail(to, subject, htmlBody, undefined, undefined, {
      fromEmail: from.email,
      fromName: from.name,
    });
  } catch (err) {
    console.warn(
      `[agent-email] ${from.email} -> ${to} skipped:`,
      (err as Error)?.message ?? err,
    );
  }
}
