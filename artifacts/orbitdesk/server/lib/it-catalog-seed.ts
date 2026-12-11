/**
 * Starter catalog for DEJOIY IT (it.dejoiy.com). Inserted once, only when the
 * catalog has no IT items yet, so admin edits are never overwritten.
 */
import { pool } from "@workspace/db";

type Field = {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "checkbox";
  required?: boolean;
  options?: string[];
};
type Seed = {
  name: string;
  kind: "service" | "item";
  group: string;
  icon: string;
  description: string;
  delivery: string;
  approvals: string[]; // approver roles, in order
  fields: Field[];
  tasks: string[];
  featured?: boolean;
};

const DEPARTMENTS = [
  "Operations", "IT", "HR", "Finance", "Background Verification", "Employment Verification",
  "Payroll & Benefits", "Workforce Management", "Quality Assurance", "Training & Development",
  "Administration & Facilities", "Information Security & Compliance",
];
const neededBy: Field = { name: "needed_by", label: "Needed by", type: "date" };
const notes: Field = { name: "notes", label: "Anything else IT should know", type: "textarea" };
const reason = (opts: string[]): Field => ({ name: "reason", label: "Reason", type: "select", required: true, options: opts });
const handover = ["Allocate from stock and record the asset tag", "Image, encrypt and enrol in device management", "Hand over and get the asset form signed"];

const SEEDS: Seed[] = [
  // Get started
  {
    name: "New joiner IT setup", kind: "service", group: "Get started", icon: "user-plus", featured: true,
    description: "Everything a new team member needs on day one: accounts, laptop, headset, DMail, VPN and app access.",
    delivery: "Ready before the start date (raise 3 working days ahead)",
    approvals: ["manager"],
    fields: [
      { name: "joiner_name", label: "Joiner's full name", type: "text", required: true },
      { name: "employee_id", label: "Employee ID", type: "text", required: true },
      { name: "department", label: "Department", type: "select", required: true, options: DEPARTMENTS },
      { name: "role_title", label: "Role / designation", type: "text", required: true },
      { name: "start_date", label: "Start date", type: "date", required: true },
      { name: "location", label: "Location", type: "select", required: true, options: ["Delhi", "Noida", "Remote"] },
      { name: "device", label: "Device", type: "select", required: true, options: ["Standard laptop", "Developer laptop", "Desktop at the site"] },
      { name: "apps", label: "Apps and shared folders they need", type: "textarea" },
    ],
    tasks: [
      "Create directory account and DMail mailbox",
      "Assign laptop and headset, record asset tags",
      "Add to Chronix, OrbitDesk and magistick",
      "Set up VPN and multi-factor sign-in",
      "Add to team groups and shared folders",
      "Day-one welcome call and password change",
    ],
  },
  {
    name: "Leaver IT offboarding", kind: "service", group: "Get started", icon: "user-minus",
    description: "Close accounts on the last day, collect equipment and hand files to the manager.",
    delivery: "On the last working day",
    approvals: ["manager"],
    fields: [
      { name: "leaver_name", label: "Leaver's full name", type: "text", required: true },
      { name: "employee_id", label: "Employee ID", type: "text", required: true },
      { name: "last_day", label: "Last working day", type: "date", required: true },
      { name: "files_to", label: "Hand mailbox and files to", type: "text", required: true },
      notes,
    ],
    tasks: [
      "Disable accounts at the end of the last shift",
      "Collect laptop, headset and ID card",
      "Transfer mailbox and files to the named person",
      "Revoke VPN, multi-factor and app access",
      "Wipe device and return it to stock",
    ],
  },
  // Hardware
  {
    name: "Standard laptop", kind: "item", group: "Hardware", icon: "laptop", featured: true,
    description: "Business laptop for operations and support roles. Encrypted, managed and ready for Chronix, OrbitDesk and DMail.",
    delivery: "3–5 working days", approvals: ["manager"],
    fields: [reason(["New joiner", "Replacement – damaged", "Replacement – old or slow", "Additional device"]), neededBy, notes],
    tasks: handover,
  },
  {
    name: "Developer laptop", kind: "item", group: "Hardware", icon: "laptop",
    description: "High-spec laptop for engineering, analytics and automation work.",
    delivery: "5–8 working days", approvals: ["manager", "admin"],
    fields: [
      { name: "justification", label: "Why a high-spec machine is needed", type: "textarea", required: true },
      { name: "os", label: "Operating system", type: "select", required: true, options: ["Windows 11", "Ubuntu 22.04"] },
      neededBy,
    ],
    tasks: handover,
  },
  {
    name: "USB headset", kind: "item", group: "Hardware", icon: "headphones", featured: true,
    description: "Noise-cancelling headset certified for our dialler and Shine calls.",
    delivery: "1–2 working days", approvals: ["manager"],
    fields: [
      { name: "type", label: "Type", type: "select", required: true, options: ["Wired USB", "Wireless"] },
      reason(["New joiner", "Damaged", "Lost", "Poor audio quality"]),
    ],
    tasks: ["Allocate from stock and record the asset tag", "Test with the dialler and hand over"],
  },
  {
    name: "Monitor", kind: "item", group: "Hardware", icon: "monitor",
    description: "24-inch full-HD monitor with cables.",
    delivery: "2–3 working days", approvals: ["manager"],
    fields: [
      { name: "quantity", label: "How many", type: "select", required: true, options: ["1", "2"] },
      { name: "desk", label: "Desk / seat number", type: "text", required: true },
    ],
    tasks: ["Allocate from stock", "Install at the desk"],
  },
  {
    name: "Keyboard and mouse", kind: "item", group: "Hardware", icon: "keyboard",
    description: "Wired keyboard and mouse set. No approval needed.",
    delivery: "Same day", approvals: [],
    fields: [{ name: "desk", label: "Desk / seat number", type: "text", required: true }],
    tasks: ["Hand over at the desk"],
  },
  {
    name: "Docking station", kind: "item", group: "Hardware", icon: "cable",
    description: "USB-C dock for one-cable desk setup.",
    delivery: "2–3 working days", approvals: ["manager"],
    fields: [{ name: "desk", label: "Desk / seat number", type: "text", required: true }],
    tasks: ["Allocate from stock", "Install and test at the desk"],
  },
  {
    name: "Company mobile phone", kind: "item", group: "Hardware", icon: "smartphone",
    description: "Managed smartphone with optional company SIM, for on-call and field roles.",
    delivery: "5–7 working days", approvals: ["manager", "admin"],
    fields: [
      { name: "justification", label: "Business reason", type: "textarea", required: true },
      { name: "sim", label: "Needs a company SIM", type: "select", required: true, options: ["Yes", "No"] },
    ],
    tasks: ["Allocate device and SIM", "Enrol in device management", "Hand over and get the asset form signed"],
  },
  {
    name: "Hardware repair", kind: "service", group: "Hardware", icon: "wrench",
    description: "Something physically wrong with your laptop, headset or monitor.",
    delivery: "1–3 working days", approvals: [],
    fields: [
      { name: "asset_tag", label: "Asset tag (sticker on the device)", type: "text" },
      { name: "problem", label: "What's wrong", type: "textarea", required: true },
      { name: "spare", label: "Need a loan device meanwhile", type: "select", required: true, options: ["Yes", "No"] },
    ],
    tasks: ["Diagnose", "Repair or replace", "Return to the user"],
  },
  // Software
  {
    name: "Microsoft 365 licence", kind: "item", group: "Software & licences", icon: "package",
    description: "Word, Excel, PowerPoint and Teams. Choose web-only or desktop apps.",
    delivery: "1 working day", approvals: ["manager"],
    fields: [{ name: "plan", label: "Plan", type: "select", required: true, options: ["Business Basic (web apps)", "Business Standard (desktop apps)"] }],
    tasks: ["Assign licence", "Confirm sign-in with the user"],
  },
  {
    name: "Adobe Acrobat Pro", kind: "item", group: "Software & licences", icon: "package",
    description: "Edit, sign and redact PDFs.",
    delivery: "1–2 working days", approvals: ["manager"],
    fields: [{ name: "justification", label: "What you'll use it for", type: "textarea", required: true }],
    tasks: ["Assign licence", "Install and confirm"],
  },
  {
    name: "Other software", kind: "service", group: "Software & licences", icon: "download",
    description: "Any approved software not listed here. IT checks licensing and security first.",
    delivery: "2–5 working days", approvals: ["manager"],
    fields: [
      { name: "software", label: "Software name", type: "text", required: true },
      { name: "link", label: "Vendor link", type: "text" },
      { name: "justification", label: "Business reason", type: "textarea", required: true },
      { name: "asset_tag", label: "Install on (asset tag)", type: "text" },
    ],
    tasks: ["Security and licence review", "Install or deploy", "Confirm with the user"],
  },
  // Access & accounts
  {
    name: "Application access", kind: "service", group: "Access & accounts", icon: "app-window", featured: true,
    description: "Get access to a DEJOIY or client application, or change your access level.",
    delivery: "1 working day after approval", approvals: ["manager"],
    fields: [
      { name: "application", label: "Application", type: "select", required: true, options: ["Chronix", "OrbitDesk", "DMail", "Shine", "magistick admin", "Client CRM / dialler", "Other"] },
      { name: "level", label: "Access level", type: "select", required: true, options: ["View only", "Standard", "Admin"] },
      { name: "justification", label: "Why you need it", type: "textarea", required: true },
    ],
    tasks: ["Check the approval", "Grant access", "Confirm with the requester"],
  },
  {
    name: "Password reset or account unlock", kind: "service", group: "Access & accounts", icon: "key-round", featured: true,
    description: "Locked out? We verify it's you by call-back, then reset.",
    delivery: "Within 1 hour in shift", approvals: [],
    fields: [
      { name: "account", label: "Which account", type: "select", required: true, options: ["Windows / directory", "DMail", "VPN", "Chronix", "OrbitDesk", "Other"] },
      { name: "callback", label: "Call-back number", type: "text", required: true },
    ],
    tasks: ["Verify identity by call-back", "Reset and share through a secure channel"],
  },
  {
    name: "Shared folder access", kind: "service", group: "Access & accounts", icon: "folder-lock",
    description: "Read or edit access to a team or client shared folder.",
    delivery: "1 working day", approvals: ["manager"],
    fields: [
      { name: "folder", label: "Folder path or name", type: "text", required: true },
      { name: "access", label: "Access", type: "select", required: true, options: ["Read", "Read and write"] },
    ],
    tasks: ["Check with the folder owner", "Grant access"],
  },
  {
    name: "Distribution list or shared mailbox", kind: "service", group: "Access & accounts", icon: "mail",
    description: "Join or create a DMail distribution list, or get shared mailbox access.",
    delivery: "1 working day", approvals: ["manager"],
    fields: [
      { name: "type", label: "What you need", type: "select", required: true, options: ["Join a distribution list", "Create a distribution list", "Shared mailbox access"] },
      { name: "name", label: "List or mailbox name", type: "text", required: true },
    ],
    tasks: ["Set up in DMail", "Confirm with the requester"],
  },
  // Network
  {
    name: "VPN / remote access", kind: "service", group: "Network & remote work", icon: "shield-check", featured: true,
    description: "Secure access to DEJOIY systems from home or while travelling.",
    delivery: "1 working day after approval", approvals: ["manager"],
    fields: [
      reason(["Work from home", "Travel", "Business continuity"]),
      { name: "from", label: "From", type: "date", required: true },
      { name: "to", label: "Until", type: "date" },
    ],
    tasks: ["Create VPN profile", "Enrol multi-factor sign-in", "Test connection with the user"],
  },
  {
    name: "Guest Wi-Fi", kind: "service", group: "Network & remote work", icon: "wifi",
    description: "Time-limited Wi-Fi for a visitor or client.",
    delivery: "Same day", approvals: ["manager"],
    fields: [
      { name: "guest", label: "Guest name and company", type: "text", required: true },
      { name: "date", label: "Visit date", type: "date", required: true },
    ],
    tasks: ["Create a time-limited voucher", "Share with the host"],
  },
  // Workplace
  {
    name: "Printer or scanner setup", kind: "service", group: "Workplace", icon: "printer",
    description: "Add a printer to your laptop or fix scanning to email.",
    delivery: "Same day", approvals: [],
    fields: [{ name: "location", label: "Floor and printer name", type: "text", required: true }],
    tasks: ["Set up and test a print"],
  },
  {
    name: "Desk or seat move", kind: "service", group: "Workplace", icon: "move",
    description: "Move your equipment and network to a new seat.",
    delivery: "2 working days", approvals: ["manager"],
    fields: [
      { name: "from_desk", label: "From desk", type: "text", required: true },
      { name: "to_desk", label: "To desk", type: "text", required: true },
      { name: "date", label: "Move date", type: "date", required: true },
    ],
    tasks: ["Move equipment", "Patch network and test"],
  },
  // Security
  {
    name: "Report a lost or stolen device", kind: "service", group: "Security", icon: "siren",
    description: "Tell us straight away. We lock and wipe the device and protect your accounts.",
    delivery: "Acted on immediately", approvals: [],
    fields: [
      { name: "device", label: "Device", type: "select", required: true, options: ["Laptop", "Mobile phone", "Headset", "ID card", "Other"] },
      { name: "when", label: "When did you notice", type: "date", required: true },
      { name: "details", label: "Where and how", type: "textarea", required: true },
    ],
    tasks: ["Remote lock and wipe", "Sign out sessions and reset passwords", "Record the incident with Information Security", "Raise a replacement"],
  },
  {
    name: "Multi-factor sign-in reset", kind: "service", group: "Security", icon: "smartphone",
    description: "New phone or lost your authenticator app.",
    delivery: "Within 1 hour in shift", approvals: [],
    fields: [{ name: "callback", label: "Call-back number", type: "text", required: true }],
    tasks: ["Verify identity by call-back", "Reset multi-factor and re-enrol"],
  },
];

let seeded: Promise<void> | null = null;

/** Seeds the IT catalog once per process if there is none yet. */
export function ensureItCatalog(itDepartmentId: number | null): Promise<void> {
  if (!seeded) {
    seeded = (async () => {
      const { rows } = await pool.query(`SELECT 1 FROM service_catalog_items WHERE category = 'IT' LIMIT 1`);
      if (rows.length) return;
      const tenant = await pool.query(`SELECT id FROM tenants WHERE slug = 'default' LIMIT 1`);
      const tenantId = tenant.rows[0]?.id ?? null;
      for (const [i, s] of SEEDS.entries()) {
        await pool.query(
          `INSERT INTO service_catalog_items
             (tenant_id, name, category, description, form_schema, approval_chain, department_id,
              kind, group_name, icon, delivery, featured, sort_order, fulfilment_tasks)
           VALUES ($1,$2,'IT',$3,$4::jsonb,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
          [
            tenantId, s.name, s.description,
            JSON.stringify({ fields: s.fields }),
            JSON.stringify(s.approvals.map((role, n) => ({ role, order: n + 1 }))),
            itDepartmentId, s.kind, s.group, s.icon, s.delivery, !!s.featured, i + 1,
            JSON.stringify(s.tasks),
          ],
        );
      }
    })().catch((err) => {
      seeded = null;
      throw err;
    });
  }
  return seeded;
}

/* ── serve-me-now: self-service beyond IT ─────────────────────────────
   Admin, HR, Finance, Learning and Facilities requests. Each block is seeded
   once (by category), routed to its team's department. */
type Team = { category: string; department: string; seeds: Seed[] };
const t = (s: string) => ({ name: "details", label: s, type: "textarea" as const });
const when = (label = "Needed by"): Field => ({ name: "needed_by", label, type: "date", required: true });

const SERVICE_SEEDS: Team[] = [
  {
    category: "Admin", department: "Administration & Facilities",
    seeds: [
      { name: "ID card (new or replacement)", kind: "item", group: "Admin", icon: "id-card", featured: true,
        description: "New joiner card, damaged card or a lost one. Old card is blocked as soon as you ask.",
        delivery: "2 working days", approvals: [],
        fields: [{ name: "type", label: "Request", type: "select", required: true, options: ["New card", "Replacement (damaged)", "Replacement (lost)"] }, { name: "employee_id", label: "Employee ID", type: "text", required: true }],
        tasks: ["Block the old card", "Print the new card", "Hand over and record"] },
      { name: "Seat or desk allocation", kind: "service", group: "Admin", icon: "armchair",
        description: "A desk for a new joiner, a move closer to your team, or a fixed seat for a shift.",
        delivery: "2–3 working days", approvals: ["manager"],
        fields: [{ name: "location", label: "Office / floor", type: "select", required: true, options: ["Delhi", "Noida", "Other"] }, { name: "shift", label: "Shift", type: "select", options: ["Morning", "Day", "Evening", "Night", "Rotational"] }, when("From date"), t("Team or seat you want to be near")],
        tasks: ["Check seat plan", "Allocate seat and update the floor map", "Tell the employee and the manager"] },
      { name: "Stationery", kind: "item", group: "Admin", icon: "pen-line",
        description: "Notebooks, pens, files, sticky notes and other desk supplies.",
        delivery: "Next working day", approvals: [],
        fields: [{ name: "items", label: "What you need (with quantity)", type: "textarea", required: true }],
        tasks: ["Pick from store", "Deliver to desk"] },
      { name: "Visitor pass", kind: "service", group: "Admin", icon: "badge",
        description: "A pass for a guest, client or candidate visiting the office.",
        delivery: "Same day (raise 4 hours ahead)", approvals: [],
        fields: [{ name: "visitor", label: "Visitor's name", type: "text", required: true }, { name: "company", label: "Company", type: "text" }, { name: "date", label: "Visit date", type: "date", required: true }, { name: "host", label: "Who are they meeting", type: "text", required: true }],
        tasks: ["Add to reception list", "Issue pass on arrival"] },
      { name: "Cab / transport request", kind: "service", group: "Admin", icon: "car",
        description: "Pick-up or drop for late, night or early shifts.",
        delivery: "Raise by 4 pm for the same night", approvals: ["manager"],
        fields: [{ name: "type", label: "Request", type: "select", required: true, options: ["Pick-up", "Drop", "Both"] }, { name: "address", label: "Address", type: "textarea", required: true }, { name: "date", label: "From date", type: "date", required: true }, { name: "shift", label: "Shift timing", type: "text", required: true }],
        tasks: ["Add to roster", "Share cab and driver details"] },
      { name: "Meeting room or event space", kind: "service", group: "Admin", icon: "calendar",
        description: "Book a room for interviews, client calls, trainings or team events.",
        delivery: "Confirmed within 4 working hours", approvals: [],
        fields: [{ name: "date", label: "Date", type: "date", required: true }, { name: "time", label: "Time and duration", type: "text", required: true }, { name: "people", label: "Number of people", type: "number", required: true }, t("Setup needed (projector, snacks…)")],
        tasks: ["Block the room", "Arrange setup", "Confirm to requester"] },
      { name: "Courier or parcel", kind: "service", group: "Admin", icon: "package",
        description: "Send documents or a parcel, or collect one that arrived for you.",
        delivery: "Same or next working day", approvals: [],
        fields: [{ name: "type", label: "Request", type: "select", required: true, options: ["Send", "Collect"] }, t("Address and what is inside")],
        tasks: ["Book courier / collect from reception", "Share tracking or hand over"] },
    ],
  },
  {
    category: "Facilities", department: "Administration & Facilities",
    seeds: [
      { name: "Report a facility problem", kind: "service", group: "Facilities", icon: "wrench", featured: true,
        description: "AC, lights, power, water, washroom, furniture or cleaning: tell us what and where.",
        delivery: "Within 1 working day", approvals: [],
        fields: [{ name: "area", label: "What is it about", type: "select", required: true, options: ["AC / temperature", "Lights / power", "Water / pantry", "Washroom", "Furniture", "Cleaning", "Other"] }, { name: "where", label: "Where exactly (floor, seat, room)", type: "text", required: true }, t("What is wrong")],
        tasks: ["Inspect", "Fix or call the vendor", "Confirm with the requester"] },
      { name: "Locker", kind: "item", group: "Facilities", icon: "lock",
        description: "A personal locker for your bag and belongings during the shift.",
        delivery: "2 working days", approvals: [],
        fields: [{ name: "location", label: "Office / floor", type: "text", required: true }],
        tasks: ["Allocate locker", "Hand over key"] },
    ],
  },
  {
    category: "HR", department: "HR",
    seeds: [
      { name: "Employment / experience letter", kind: "service", group: "HR documents", icon: "file-text", featured: true,
        description: "Letter confirming your role, joining date and, if you are leaving, your last day.",
        delivery: "3 working days", approvals: [],
        fields: [{ name: "letter", label: "Letter", type: "select", required: true, options: ["Employment letter", "Experience letter", "Relieving letter"] }, { name: "addressed_to", label: "Addressed to (leave blank for 'To whom it may concern')", type: "text" }],
        tasks: ["Verify records", "Prepare and sign the letter", "Share the signed copy"] },
      { name: "Salary slip copy", kind: "item", group: "HR documents", icon: "receipt",
        description: "Copies of your payslips for any months you need.",
        delivery: "1 working day", approvals: [],
        fields: [{ name: "months", label: "Which months", type: "text", required: true }],
        tasks: ["Download from payroll", "Share securely"] },
      { name: "Address proof / bank letter", kind: "service", group: "HR documents", icon: "landmark",
        description: "Letter for your bank account, loan, rent agreement or visa.",
        delivery: "3 working days", approvals: [],
        fields: [{ name: "purpose", label: "Purpose", type: "select", required: true, options: ["Bank account", "Loan", "Rent agreement", "Visa", "Other"] }, t("Exact name of the bank / office")],
        tasks: ["Prepare letter", "Sign and share"] },
      { name: "Update my details", kind: "service", group: "Me at work", icon: "user-cog",
        description: "Change your address, phone, emergency contact, bank account or name on records.",
        delivery: "2 working days", approvals: [],
        fields: [{ name: "what", label: "What changes", type: "select", required: true, options: ["Address", "Phone", "Emergency contact", "Bank account", "Name", "Other"] }, t("New details")],
        tasks: ["Verify proof", "Update HR and payroll records"] },
      { name: "Leave or attendance correction", kind: "service", group: "Me at work", icon: "calendar-check",
        description: "Missed punch, wrong leave type or attendance that doesn't match your shift.",
        delivery: "2 working days", approvals: ["manager"],
        fields: [{ name: "date", label: "Date", type: "date", required: true }, t("What should it say")],
        tasks: ["Check roster and punches", "Correct the record"] },
      { name: "Talk to HR (private)", kind: "service", group: "Me at work", icon: "message-circle",
        description: "A private question or concern. Only the HR team sees it.",
        delivery: "Reply within 1 working day", approvals: [],
        fields: [t("What would you like to talk about")],
        tasks: ["Call back the employee"] },
    ],
  },
  {
    category: "Finance", department: "Finance",
    seeds: [
      { name: "Expense reimbursement", kind: "service", group: "Money", icon: "wallet", featured: true,
        description: "Get paid back for travel, food, internet or anything you spent for work.",
        delivery: "Paid in the next payroll after approval", approvals: ["manager"],
        fields: [{ name: "type", label: "Expense type", type: "select", required: true, options: ["Travel", "Food", "Internet / phone", "Client meeting", "Other"] }, { name: "amount", label: "Amount (₹)", type: "number", required: true }, { name: "date", label: "Date spent", type: "date", required: true }, t("What it was for (bill number)")],
        tasks: ["Check bill and policy", "Approve for payroll"] },
      { name: "Salary or payroll question", kind: "service", group: "Money", icon: "indian-rupee",
        description: "Deductions, arrears, PF, tax or anything that looks off on your salary.",
        delivery: "Reply within 2 working days", approvals: [],
        fields: [{ name: "month", label: "Which month", type: "text", required: true }, t("What looks wrong")],
        tasks: ["Check payroll", "Reply or correct"] },
      { name: "Tax declaration / Form 16", kind: "service", group: "Money", icon: "file-text",
        description: "Submit investment proofs or get your Form 16.",
        delivery: "3 working days", approvals: [],
        fields: [{ name: "need", label: "Request", type: "select", required: true, options: ["Submit investment proof", "Form 16", "Other"] }, { name: "year", label: "Financial year", type: "text", required: true }],
        tasks: ["Verify", "Share or record"] },
    ],
  },
  {
    category: "Learning", department: "Training & Development",
    seeds: [
      { name: "Training or course request", kind: "service", group: "Grow", icon: "graduation-cap",
        description: "Ask for a training, certification or course that helps you in your role.",
        delivery: "Reply within 3 working days", approvals: ["manager"],
        fields: [{ name: "course", label: "Course or skill", type: "text", required: true }, { name: "mode", label: "Mode", type: "select", options: ["Online", "Classroom", "Either"] }, t("How it helps your work")],
        tasks: ["Review with manager", "Enrol and share the schedule"] },
      { name: "Process refresher", kind: "service", group: "Grow", icon: "book-open",
        description: "A quick refresher on a process, tool or script you work with.",
        delivery: "Scheduled within 5 working days", approvals: [],
        fields: [{ name: "topic", label: "Process or tool", type: "text", required: true }],
        tasks: ["Schedule a session", "Share material"] },
    ],
  },
];

/* More self-service a BPO floor needs every week. Added by name, so new
   entries also reach databases that already have the starter catalog. */
type Opt = { kind?: "service" | "item"; approvals?: string[]; featured?: boolean };
const sel = (name: string, label: string, options: string[], required = true): Field => ({ name, label, type: "select", required, options });
const txt = (name: string, label: string, required = true): Field => ({ name, label, type: "text", required });
const area = (label: string, required = true): Field => ({ name: "details", label, type: "textarea", required });
const day = (label = "Date", name = "date"): Field => ({ name, label, type: "date", required: true });
const where = txt("where", "Where exactly (floor, bay, seat or room)");
const S = (name: string, group: string, icon: string, description: string, delivery: string, fields: Field[], tasks: string[], o: Opt = {}): Seed => ({
  name, group, icon, description, delivery, fields, tasks, kind: o.kind ?? "service", approvals: o.approvals ?? [], featured: o.featured,
});

const MORE_SEEDS: Team[] = [
  {
    category: "Admin", department: "Administration & Facilities",
    seeds: [
      S("New ID card", "ID & access", "id-card", "Your first DEJOIY ID card with photo, printed and handed over at the admin desk.", "2 working days",
        [txt("employee_id", "Employee ID"), sel("location", "Collect from", ["Delhi", "Noida", "Other"])], ["Take photo", "Print card", "Hand over and record"], { kind: "item", featured: true }),
      S("Report a lost ID card", "ID & access", "shield-alert", "Lost your card? We block it straight away so nobody else can use it, then print a new one.", "Blocked at once, new card in 2 days",
        [txt("employee_id", "Employee ID"), day("When did you lose it?"), area("Where do you think you lost it?", false)], ["Block the lost card", "Print replacement", "Hand over and record"], { featured: true }),
      S("Replace a damaged ID card", "ID & access", "id-card", "Cracked, faded or not scanning. Bring the old card when you collect the new one.", "2 working days",
        [txt("employee_id", "Employee ID"), sel("problem", "What's wrong", ["Not scanning", "Cracked or broken", "Photo or print faded", "Name or details wrong"])], ["Print replacement", "Collect old card", "Hand over"], { kind: "item" }),
      S("Floor or door access", "ID & access", "key-round", "Your card doesn't open a door you need for your process: production floor, training room, server room.", "Same working day",
        [txt("door", "Which door or floor"), area("Why you need it")], ["Check with manager", "Grant access", "Confirm it works"], { approvals: ["manager"] }),
      S("Temporary day pass", "ID & access", "badge", "Forgot your card today? Get a one-day pass so you can badge in and out.", "15 minutes at reception",
        [txt("employee_id", "Employee ID")], ["Issue day pass", "Collect at end of shift"]),
      S("Business cards", "Desk & supplies", "contact", "A box of printed DEJOIY business cards for client-facing roles.", "5 working days",
        [txt("title", "Title to print"), txt("phone", "Phone number to print"), sel("qty", "Quantity", ["100", "200"])], ["Proof", "Print", "Deliver"], { kind: "item", approvals: ["manager"] }),
      S("Parking pass", "Transport & travel", "car", "Two-wheeler or car parking at the office for your shift.", "3 working days",
        [sel("vehicle", "Vehicle", ["Two-wheeler", "Car"]), txt("number", "Vehicle number")], ["Check slot", "Issue sticker"], { kind: "item" }),
      S("Change my cab pickup address", "Transport & travel", "map-pin", "Moved house or staying somewhere else for a while? Update where the cab picks you up.", "From the next roster",
        [area("New full address with landmark"), day("From date")], ["Update roster", "Confirm new route"]),
      S("Cab didn't come or came late", "Transport & travel", "clock-alert", "Tell us about a missed or late pickup so the vendor is held to it and it doesn't happen again.", "Reply within 1 working day",
        [day("Date of the trip"), sel("what", "What happened", ["Cab didn't come", "Came late", "Driver behaviour", "Vehicle condition", "Other"]), area("Details")], ["Check GPS log", "Raise with vendor", "Reply to employee"]),
      S("Travel or hotel booking", "Transport & travel", "plane", "Train, flight or hotel for official travel: client visits, trainings, another site.", "Options within 1 working day",
        [txt("from_to", "From and to"), day("Travel date"), area("Purpose and any preferences")], ["Share options", "Book after approval", "Send tickets"], { approvals: ["manager"] }),
      S("Lost and found", "Help at the office", "search", "Lost something at the office, or found something that isn't yours.", "Reply the same day",
        [sel("type", "Request", ["I lost something", "I found something"]), area("What it is, and where and when")], ["Check lost and found", "Reply"]),
      S("CCTV footage request", "Help at the office", "cctv", "Footage for an incident: a missing item, a dispute or a safety concern. Only reviewed by the admin team.", "2 working days",
        [day("Date"), txt("time", "Approximate time"), where, area("What happened")], ["Check with security", "Review footage", "Share outcome"], { approvals: ["manager"] }),
      S("Team event or celebration", "Help at the office", "party-popper", "Birthday, process milestone or festival: space, setup, cake and snacks for your team.", "Raise 3 working days ahead",
        [day("Event date"), txt("people", "Number of people"), area("What you need")], ["Book space", "Arrange setup", "Confirm"], { approvals: ["manager"] }),
      S("Pantry or drinking water", "Help at the office", "coffee", "Water dispenser empty, coffee machine out, pantry running low.", "Within 2 hours",
        [where, sel("what", "What's needed", ["Drinking water", "Tea or coffee", "Cups", "Snacks", "Other"])], ["Refill", "Confirm"]),
    ],
  },
  {
    category: "Facilities", department: "Administration & Facilities",
    seeds: [
      S("AC too hot or too cold", "Fix it", "thermometer", "Bay too hot, too cold or AC dripping. Tell us where and we'll send someone.", "Within 2 hours",
        [where, sel("problem", "Problem", ["Too hot", "Too cold", "Water dripping", "Noise or smell"])], ["Inspect", "Adjust or repair", "Confirm"], { featured: true }),
      S("Power socket or lights", "Fix it", "plug", "A dead socket at your desk, a flickering tube light or a dark corner.", "Same working day",
        [where, sel("problem", "Problem", ["Socket not working", "Light not working", "Light flickering", "Sparks or burning smell"])], ["Electrician visit", "Repair", "Confirm"]),
      S("Washroom needs attention", "Keep it clean", "droplets", "Not clean, no water, no soap or tissue, or something broken.", "Within 1 hour",
        [where, sel("problem", "Problem", ["Not clean", "No water", "No soap or tissue", "Something broken", "Bad smell"])], ["Housekeeping visit", "Confirm"]),
      S("Housekeeping or cleaning", "Keep it clean", "sparkles", "A spill, a dusty desk, a full bin or a bay that needs a proper clean.", "Within 1 hour",
        [where, area("What needs cleaning", false)], ["Clean", "Confirm"]),
      S("Water leak or plumbing", "Fix it", "droplet", "A leaking tap, a wet patch on the floor or a blocked drain.", "Within 2 hours",
        [where, area("What you see")], ["Plumber visit", "Repair", "Confirm"]),
      S("Chair or desk repair", "Fix it", "armchair", "A broken chair, wobbly desk, missing drawer key or a chair that won't adjust.", "Next working day",
        [where, sel("item", "What's broken", ["Chair", "Desk", "Drawer or pedestal", "Partition or screen"])], ["Inspect", "Repair or replace"]),
      S("Ergonomic chair or footrest", "Comfort at work", "armchair", "Back or neck trouble at your desk? Ask for an ergonomic chair, footrest or monitor riser.", "5 working days",
        [sel("need", "What you need", ["Ergonomic chair", "Footrest", "Monitor riser", "Wrist rest"]), area("Anything we should know", false)], ["Check stock", "Deliver and set up"], { kind: "item", approvals: ["manager"] }),
      S("Pest control", "Keep it clean", "bug", "Seen insects or rodents near desks, the pantry or washrooms.", "Within 1 working day",
        [where, area("What you saw")], ["Vendor visit", "Treat area", "Follow-up check"]),
      S("Lift not working", "Fix it", "arrow-up-down", "A lift is stuck, making noise or not stopping at a floor.", "Within 1 hour",
        [txt("lift", "Which lift"), area("What's happening")], ["Inform building", "Vendor visit", "Confirm"]),
      S("Safety concern", "Stay safe", "siren", "Blocked exit, missing fire extinguisher, exposed wire, wet floor or anything that feels unsafe.", "Looked at within 30 minutes",
        [where, area("What's unsafe")], ["Secure area", "Fix", "Report to safety officer"], { featured: true }),
    ],
  },
  {
    category: "HR", department: "HR",
    seeds: [
      S("Offer or appointment letter copy", "HR documents", "file-text", "A fresh copy of your offer or appointment letter.", "2 working days",
        [sel("letter", "Which letter", ["Offer letter", "Appointment letter"])], ["Pull from records", "Share signed copy"]),
      S("No objection certificate (NOC)", "HR documents", "file-check", "NOC for higher studies, a passport, a visa or a second activity.", "3 working days",
        [sel("purpose", "Purpose", ["Passport", "Visa", "Higher studies", "Other"]), area("Who it's addressed to and anything it must say")], ["Check eligibility", "Prepare NOC", "Sign and share"], { approvals: ["manager"] }),
      S("Health insurance card or add family", "Benefits", "heart-pulse", "Get your e-card, add a spouse, child or parent, or ask how to claim.", "3 working days",
        [sel("need", "What you need", ["My e-card", "Add a family member", "How to claim", "Claim status"]), area("Details", false)], ["Check with insurer", "Update and share"]),
      S("Leave policy question", "Me at work", "calendar-days", "Earned, sick, maternity, paternity or comp-off: how much you have and how it works.", "Reply within 1 working day",
        [sel("type", "Leave type", ["Earned", "Sick", "Maternity", "Paternity", "Comp-off", "Other"]), area("Your question")], ["Reply"]),
      S("Resignation and exit", "Leaving DEJOIY", "door-open", "Start your resignation, check your notice period and see what happens next.", "Reply within 1 working day",
        [day("Last working day you're proposing", "last_day"), area("Anything you'd like HR to know", false)], ["Talk to employee", "Inform manager", "Start exit checklist"]),
      S("Full and final settlement status", "Leaving DEJOIY", "receipt", "Where your F&F stands after your last day, and when it will be paid.", "Reply within 2 working days",
        [day("Last working day", "last_day")], ["Check clearances", "Check payroll", "Reply"]),
      S("Referral bonus", "Money", "users", "You referred someone who joined. Check your bonus status.", "Reply within 2 working days",
        [txt("candidate", "Candidate's name"), day("Their joining date", "joined")], ["Verify joining", "Check payout"]),
      S("Submit joining or BGV documents", "Me at work", "upload", "Documents HR still needs from you for joining or background verification.", "Checked in 2 working days",
        [sel("doc", "Document", ["ID proof", "Address proof", "Education", "Previous employment", "Other"]), area("Details or link", false)], ["Collect document", "Verify", "Update records"]),
      S("Raise a grievance (confidential)", "Me at work", "shield", "Something isn't right at work. Only the HR team sees this, and you'll get a call back.", "Call back within 1 working day",
        [area("Tell us what happened")], ["Call back", "Investigate", "Close with employee"]),
    ],
  },
  {
    category: "Finance", department: "Finance",
    seeds: [
      S("Shift or night allowance missing", "Money", "moon", "Your night, shift or weekend allowance didn't show up on your payslip.", "Reply within 2 working days",
        [txt("month", "Which month"), area("Which shifts are missing")], ["Check roster", "Check payroll", "Pay in next cycle"], { featured: true }),
      S("Incentive or bonus question", "Money", "trophy", "Process incentive, performance bonus or contest payout looks wrong or hasn't come.", "Reply within 2 working days",
        [txt("month", "Which month"), area("What you expected")], ["Check with process lead", "Check payroll", "Reply"]),
      S("Salary advance", "Money", "hand-coins", "Need part of your salary early for an emergency. Recovered from next salaries.", "Decision within 2 working days",
        [txt("amount", "Amount you need (₹)"), area("Reason")], ["Check eligibility", "Approve", "Pay"], { approvals: ["manager"] }),
      S("Change salary bank account", "Money", "landmark", "Move your salary to a different bank account. Bring a cancelled cheque or passbook copy.", "Before the next payroll",
        [txt("bank", "New bank name"), area("Branch and IFSC (do not type the account number here)")], ["Collect proof in person", "Update payroll"]),
      S("PF transfer or withdrawal help", "Money", "piggy-bank", "Help with your UAN, transferring PF from your old job, or a withdrawal.", "Reply within 3 working days",
        [sel("need", "What you need", ["Activate UAN", "Transfer old PF", "Withdrawal", "Update KYC"]), area("Details", false)], ["Guide employee", "Approve on portal"]),
      S("Travel advance or claim", "Money", "plane", "Advance before official travel, or settle what you spent after.", "Paid after approval",
        [sel("type", "Request", ["Advance", "Claim after travel"]), txt("amount", "Amount (₹)"), area("Trip details")], ["Check policy", "Approve", "Pay"], { approvals: ["manager"] }),
    ],
  },
  {
    category: "Workforce", department: "Workforce Management",
    seeds: [
      S("Shift swap", "Roster", "repeat", "Swap a shift with a teammate. Both of you need to agree before WFM approves.", "Decision within 1 working day",
        [day("Shift date"), txt("swap_with", "Swapping with (name)"), area("Reason", false)], ["Check coverage", "Approve and update roster"], { approvals: ["manager"], featured: true }),
      S("Week-off change", "Roster", "calendar-range", "Need a different week-off this week or going forward.", "Decision within 1 working day",
        [day("Week starting", "week"), txt("new_off", "Week-off you'd like"), area("Reason", false)], ["Check coverage", "Update roster"], { approvals: ["manager"] }),
      S("Roster or shift timing change", "Roster", "clock", "A longer-term change to your shift timing: studies, family, transport.", "Decision within 3 working days",
        [txt("shift", "Shift you'd like"), day("From date"), area("Reason")], ["Check coverage", "Discuss with manager", "Update roster"], { approvals: ["manager"] }),
      S("Overtime approval", "Roster", "timer", "Get extra hours approved so they show in attendance and pay.", "Decision within 1 working day",
        [day("Date"), txt("hours", "Extra hours"), area("Why it was needed")], ["Verify login hours", "Approve"], { approvals: ["manager"] }),
      S("Login hours or aux mismatch", "Roster", "activity", "Your login, break or aux time in the dialler doesn't match what you worked.", "Reply within 1 working day",
        [day("Date"), area("What it shows and what it should show")], ["Pull dialler logs", "Correct and reply"]),
    ],
  },
  {
    category: "Learning", department: "Training & Development",
    seeds: [
      S("LMS or course access", "Grow", "monitor-play", "Can't open your training portal or an assigned course.", "Same working day",
        [txt("course", "Course or portal"), area("What happens", false)], ["Check enrolment", "Fix access"]),
      S("Communication or language coaching", "Grow", "message-circle", "Accent, grammar, email writing or call-handling coaching sessions.", "Scheduled within 5 working days",
        [sel("area", "Focus", ["Spoken English", "Accent", "Email writing", "Call handling", "Other"])], ["Assess", "Schedule sessions"], { approvals: ["manager"] }),
      S("Process certification or re-test", "Grow", "badge-check", "Book a process certification or a re-test after training.", "Scheduled within 5 working days",
        [txt("process", "Process"), sel("type", "Request", ["First attempt", "Re-test"])], ["Schedule test", "Share result"]),
    ],
  },
];

let serviceSeeded: Promise<void> | null = null;


/** Seeds each serve-me-now team's starter catalog once (when that category has no items). */
export function ensureServiceCatalog(): Promise<void> {
  if (!serviceSeeded) {
    serviceSeeded = (async () => {
      const tenant = await pool.query(`SELECT id FROM tenants WHERE slug = 'default' LIMIT 1`);
      const tenantId = tenant.rows[0]?.id ?? null;
      // IT items seeded before the IT department existed: route them to IT now
      await pool.query(
        `UPDATE service_catalog_items SET department_id = (SELECT id FROM departments WHERE lower(name) = 'it' LIMIT 1)
         WHERE category = 'IT' AND department_id IS NULL`,
      );
      // the combined ID card entry was split into new / lost / damaged
      await pool.query(`UPDATE service_catalog_items SET is_active = false WHERE name = 'ID card (new or replacement)' AND category = 'Admin'`);
      let order = 100;
      for (const team of [...SERVICE_SEEDS, ...MORE_SEEDS]) {
        if (team.seeds.length === 0) continue;
        if (team.seeds[0].name === "ID card (new or replacement)") team.seeds = team.seeds.slice(1);
        const dept = await pool.query(`SELECT id FROM departments WHERE lower(name) = lower($1) LIMIT 1`, [team.department]);
        const { rows: have } = await pool.query(`SELECT name FROM service_catalog_items WHERE category = $1`, [team.category]);
        const existing = new Set(have.map((r) => String(r.name)));
        for (const s of team.seeds) {
          order++;
          if (existing.has(s.name)) continue;
          await pool.query(
            `INSERT INTO service_catalog_items
               (tenant_id, name, category, description, form_schema, approval_chain, department_id,
                kind, group_name, icon, delivery, featured, sort_order, fulfilment_tasks)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)`,
            [
              tenantId, s.name, team.category, s.description,
              JSON.stringify({ fields: s.fields }),
              JSON.stringify(s.approvals.map((role, n) => ({ role, order: n + 1 }))),
              dept.rows[0]?.id ?? null, s.kind, s.group, s.icon, s.delivery, !!s.featured, order,
              JSON.stringify(s.tasks),
            ],
          );
        }
      }
    })().catch((err) => {
      serviceSeeded = null;
      throw err;
    });
  }
  return serviceSeeded;
}
