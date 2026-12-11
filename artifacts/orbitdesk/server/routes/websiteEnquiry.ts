/**
 * Contact, careers and employee-document forms on solutions.dejoiy.com post here straight
 * from the visitor's browser (the site itself is static). Each becomes a ticket in the
 * matching department and the sender gets a short "we've got it" mail from OrbitDesk Care.
 */
import { Router } from "express";
import { randomBytes } from "node:crypto";
import { pool } from "@workspace/db";
import { digest, escapeHtml, rateLimit } from "../lib/security.js";
import { sendEmail } from "../lib/emailService.js";

const router = Router();

const ORIGINS = new Set(["https://solutions.dejoiy.com", "https://www.solutions.dejoiy.com", "https://business.dejoiy.com"]);
const okOrigin = (o: string) => ORIGINS.has(o) || /^http:\/\/localhost:\d+$/.test(o) && process.env.NODE_ENV !== "production";

type Kind = "contact" | "careers" | "employee-documents";
const KINDS: Record<Kind, { fields: string[]; optional: string[]; long: string; team: string; subject: (v: Record<string, string>) => string; label: string }> = {
  contact: {
    fields: ["name", "email", "company", "country", "industry", "service", "message"],
    optional: ["workload", "timeline"],
    long: "message",
    team: "Sales & BD",
    subject: (v) => `Business enquiry — ${v.company}`,
    label: "business enquiry",
  },
  careers: {
    fields: ["name", "email", "location", "experience", "role", "message"],
    optional: [],
    long: "message",
    team: "Recruitment",
    subject: (v) => `Job application — ${v.role} — ${v.name}`,
    label: "application",
  },
  "employee-documents": {
    fields: ["name", "email", "location", "requestType", "message"],
    optional: ["employeeId"],
    long: "message",
    team: "HR",
    subject: (v) => `Employee document request — ${v.requestType} — ${v.name}`,
    label: "document request",
  },
};
const REQUEST_TYPES = ["experience-letter", "clearance", "final-pay", "other"];

function validate(kind: Kind, b: Record<string, unknown>) {
  const c = KINDS[kind];
  const fields: Record<string, string> = {};
  const v: Record<string, string> = {};
  for (const name of [...c.fields, ...c.optional]) {
    const raw = b[name];
    const optional = c.optional.includes(name);
    const max = name === c.long ? 4000 : name === "email" ? 254 : 150;
    if ((raw == null || raw === "") && optional) { v[name] = ""; continue; }
    if (typeof raw !== "string" || !raw.trim() || raw.length > max) { fields[name] = `Please provide a valid value within ${max} characters.`; continue; }
    v[name] = raw.trim();
    if (name === c.long && v[name].length < 10) fields[name] = "Please provide at least 10 characters.";
    if (name !== c.long && /[\r\n]/.test(raw)) fields[name] = "Please use a single line.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || "")) fields.email = "Please enter a valid email address.";
  if (kind === "employee-documents" && !REQUEST_TYPES.includes(v.requestType)) fields.requestType = "Please choose a listed request type.";
  if (b.consent !== true) fields.consent = "Please confirm the privacy notice and permission to submit.";
  let pdf: Buffer | null = null;
  if (kind === "careers" && b.attachment) {
    const a = b.attachment as { content?: unknown; filename?: unknown };
    const ok = typeof a?.content === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(a.content) && a.content.length <= 2_800_000;
    const bytes = ok ? Buffer.from(a.content as string, "base64") : null;
    if (!bytes || bytes.length > 2 * 1024 * 1024 || bytes.subarray(0, 5).toString() !== "%PDF-") fields.attachment = "Please attach a PDF up to 2 MB.";
    else pdf = bytes;
  }
  return { fields, v, pdf };
}

router.use("/integrations/website/enquiry", (req, res, next) => {
  const origin = req.get("Origin") || "";
  if (okOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") {
    res.status(okOrigin(origin) ? 204 : 403).end();
    return;
  }
  next();
});

router.post("/integrations/website/enquiry", async (req, res) => {
  try {
    const origin = req.get("Origin") || "";
    if (origin && !okOrigin(origin)) return res.status(403).json({ error: "Please submit the form from our website." });
    const b = req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
    const kind = b.kind as Kind;
    if (!KINDS[kind]) return res.status(400).json({ error: "Unknown form." });
    if (b.website || (Number(b.startedAt) && Date.now() - Number(b.startedAt) < 1500)) {
      return res.status(400).json({ error: "Please take a moment to review the form, then try again." });
    }
    const email = typeof b.email === "string" ? b.email.toLowerCase() : "";
    if (!(await rateLimit(`enquiry-ip:${req.ip}`, 10, 3600)) || !(await rateLimit(`enquiry-email:${email}`, 5, 3600))) {
      res.setHeader("Retry-After", "900");
      return res.status(429).json({ error: "Too many attempts. Please try again later." });
    }
    const { fields, v, pdf } = validate(kind, b);
    if (Object.keys(fields).length) return res.status(400).json({ error: "Please check the highlighted fields.", fields });

    const requestId = typeof b.requestId === "string" && /^[0-9a-f-]{36}$/i.test(b.requestId) ? b.requestId : null;
    const hash = digest(JSON.stringify({ kind, v, pdf: pdf ? digest(pdf.toString("base64")) : "" }));
    if (requestId) {
      const { rows } = await pool.query("SELECT payload_hash, ticket_number FROM orbit_intake_receipts WHERE request_id=$1", [requestId]);
      if (rows[0]) {
        if (rows[0].payload_hash !== hash) return res.status(409).json({ error: "Please refresh the page and submit again." });
        return res.json({ success: true, ticketNumber: rows[0].ticket_number, reference: rows[0].ticket_number, duplicate: true });
      }
    }

    const c = KINDS[kind];
    const { rows: depts } = await pool.query("SELECT id, name, sla_resolution_hours FROM departments");
    const dept = depts.find((d) => String(d.name).toLowerCase() === c.team.toLowerCase());
    const number = `DJ-WEB-${randomBytes(6).toString("hex").toUpperCase()}`;
    const details = Object.entries(v).map(([k, val]) => `${k}: ${val || "Not provided"}`).join("\n");
    const { rows: t } = await pool.query(
      `INSERT INTO tickets(ticket_number,subject,description,status,priority,department_id,created_by_id,tags,raised_for_name,raised_for_email,sla_deadline)
       VALUES($1,$2,$3,'open','medium',$4,0,$5,$6,$7,$8) RETURNING id`,
      [
        number,
        c.subject(v).slice(0, 200),
        `Source: ${origin.replace(/^https?:\/\//, "") || "website"}\n\n${details}\n\nPrivacy notice and permission to submit confirmed.`,
        dept?.id ?? null,
        ["web-request", "business-website", kind],
        v.name,
        v.email,
        dept ? new Date(Date.now() + Number(dept.sla_resolution_hours || 48) * 3600000) : null,
      ],
    );
    const ticketId = Number(t[0]?.id ?? (await pool.query("SELECT id FROM tickets WHERE ticket_number=$1", [number])).rows[0]?.id);
    if (pdf) {
      await pool.query(
        "INSERT INTO ticket_attachments(ticket_id,file_name,file_type,file_size,file_data,uploaded_by_id) VALUES($1,'candidate-cv.pdf','application/pdf',$2,$3,0)",
        [ticketId, pdf.length, pdf.toString("base64")],
      );
    }
    await pool.query(
      "INSERT INTO ticket_history(ticket_id,action,new_value,changed_by_id) VALUES($1,'website_request_received',$2,0)",
      [ticketId, c.label],
    );
    if (requestId) {
      await pool.query(
        "INSERT INTO orbit_intake_receipts(request_id,payload_hash,ticket_id,ticket_number,request_type) VALUES($1,$2,$3,$4,$5)",
        [requestId, hash, ticketId, number, kind],
      );
    }
    // short receipt; never echoes the visitor's message, so the form can't relay content
    void sendEmail(
      [v.email],
      `We've got your ${c.label} — ${number}`,
      `<div style="font-family:Arial,sans-serif;color:#0f1b3d;line-height:1.55"><p>Hello ${escapeHtml(v.name)},</p><p>Thank you for contacting DEJOIY. Your ${c.label} has reached our ${escapeHtml(c.team)} team and someone will reply to this address.</p><p><b>Reference:</b> ${number}</p><p>DEJOIY Solutions<br><a href="https://solutions.dejoiy.com">solutions.dejoiy.com</a></p></div>`,
      undefined,
      undefined,
      { fromName: "DEJOIY Solutions" },
    ).catch((err) => console.warn("[enquiry] receipt not sent", { ticket: number, err: err instanceof Error ? err.message.slice(0, 120) : "error" }));
    res.json({ success: true, ticketNumber: number, reference: number });
  } catch (err) {
    console.error("[enquiry] failed", err instanceof Error ? err.message : err);
    res.status(500).json({ error: "Your request could not be sent. Please try again or email hello@dejoiy.com." });
  }
});

export default router;
