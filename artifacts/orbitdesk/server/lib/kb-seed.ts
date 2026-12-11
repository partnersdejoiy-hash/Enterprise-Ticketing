/**
 * Starter knowledge articles for serve-me-now: the self-service answers a BPO
 * floor asks for every week. Added by title, so edits made by the team are
 * never overwritten and new articles still reach existing databases.
 * They describe how to get things done through serve-me-now; company policy
 * numbers (leave balances, limits) are left for HR and Finance to add.
 */
import { pool } from "@workspace/db";

type Article = { title: string; category: string; tags: string[]; content: string };

const A = (category: string, title: string, tags: string[], ...lines: string[]): Article => ({
  category, title, tags, content: lines.join("\n"),
});

export const KB_ARTICLES: Article[] = [
  // ── IT ──
  A("IT", "Laptop is slow: fix it in five minutes", ["laptop", "slow", "performance"],
    "Most slow laptops are fixed without a technician.",
    "",
    "1. Save your work and restart. A restart clears stuck updates and memory leaks.",
    "2. Close browser tabs you aren't using. Each tab can use as much memory as an app.",
    "3. Check updates: Settings → Windows Update → install anything pending, then restart again.",
    "4. Keep at least 15 GB free on the C: drive. Clear Downloads and empty the Recycle Bin.",
    "5. Plug in the charger. On battery saver the laptop runs slower on purpose.",
    "",
    "Still slow? Report an issue under Laptop or desktop → Very slow and tell us which app is slow."),
  A("IT", "Can't connect to the VPN", ["vpn", "remote", "network"],
    "1. Check your internet first: open any website. If it doesn't load, the problem is your Wi-Fi, not the VPN.",
    "2. Close the VPN app completely (also from the system tray) and open it again.",
    "3. Check the date and time on your laptop are correct. A wrong clock blocks the VPN sign-in.",
    "4. Sign out of the VPN and sign in again with your work email.",
    "5. On a hotel or café Wi-Fi, open a browser first and accept their login page.",
    "",
    "Still failing? Report an issue under Network and Wi-Fi → VPN won't connect and add a screenshot of the error."),
  A("IT", "Headset mic or sound not working", ["headset", "audio", "mic", "calls"],
    "1. Unplug the headset and plug it back in. For USB headsets, try another USB port.",
    "2. Right-click the speaker icon → Sound settings. Pick your headset for both Output and Input.",
    "3. In the dialler or Teams, open audio settings and pick the headset there too. Apps keep their own choice.",
    "4. Check the mute switch on the headset cable.",
    "5. Restart the dialler or Teams after changing devices.",
    "",
    "If the headset is physically damaged, order a new one from the catalog: USB headset."),
  A("IT", "Forgot password or account locked", ["password", "locked", "sign in"],
    "Your account locks after several wrong passwords. Wait 15 minutes and try once with the right password.",
    "",
    "For magistick and serve-me-now, use Forgot password on the sign-in page.",
    "For Windows or email, report an issue under Sign-in and access → Forgot password. IT verifies it's you before resetting.",
    "",
    "Never share your password in a ticket, chat or email. IT will never ask for it."),
  A("IT", "Spotted a suspicious email? Here's what to do", ["phishing", "security", "email"],
    "Signs of phishing: urgency (\"your account closes today\"), a sender address that doesn't match the name, links to odd websites, unexpected attachments.",
    "",
    "1. Don't click links, open attachments or reply.",
    "2. Report it: Report an issue → Security concern → Suspicious email.",
    "3. Delete it after reporting.",
    "",
    "Already clicked or typed your password? Report it straight away as \"I can't work at all\" so security acts fast. Reporting quickly matters more than anything else."),
  A("IT", "Printer won't print", ["printer", "print"],
    "1. Check the printer shows Ready, has paper and no paper jam light.",
    "2. On your laptop, open Printers & scanners, pick the office printer and open the queue. Cancel stuck jobs and print again.",
    "3. Make sure you're on the office network, not a hotspot.",
    "",
    "Still nothing? Report an issue under Printer or scanner and include the printer's name from its sticker."),

  // ── Admin ──
  A("Admin", "Lost your ID card? Do this first", ["id card", "lost", "access"],
    "1. Raise \"Report a lost ID card\" in the catalog right away. The admin team blocks the card so nobody else can use it.",
    "2. Ask reception for a temporary day pass so you can get in and out today.",
    "3. Collect your new card from the admin desk when your request says it's ready.",
    "",
    "Found your old card later? Hand it to the admin desk. It stays blocked."),
  A("Admin", "Getting your first ID card", ["id card", "new joiner"],
    "Raise \"New ID card\" from the catalog on your first day. Keep your employee ID handy.",
    "The admin team takes your photo at the desk, prints the card and hands it over, usually in two working days.",
    "Until then, reception gives you a day pass each morning."),
  A("Admin", "Booking a cab for your shift", ["cab", "transport", "night shift"],
    "Raise \"Cab / transport request\" with your full address, a landmark and your shift timing.",
    "Raise it before 4 pm for a pickup or drop the same night.",
    "Moved house? Use \"Change my cab pickup address\" so the route is updated from the next roster.",
    "Cab didn't come or was late? Raise \"Cab didn't come or came late\" with the date. It's taken up with the vendor."),
  A("Admin", "Bringing a visitor to the office", ["visitor", "guest", "reception"],
    "Raise \"Visitor pass\" at least four hours before the visit with the visitor's name, company, date and who they're meeting.",
    "On arrival they show a photo ID at reception and wear the pass at all times. You collect them from reception."),
  A("Admin", "Booking a meeting room or event space", ["meeting room", "event"],
    "Raise \"Meeting room or event space\" with the date, time, number of people and any setup (projector, snacks).",
    "For team celebrations use \"Team event or celebration\" at least three working days ahead."),

  // ── Facilities ──
  A("Facilities", "AC, lights or power not working at your desk", ["ac", "power", "lights", "facilities"],
    "Raise the matching catalog request and say exactly where: floor, bay and seat number. The more exact, the faster someone arrives.",
    "• AC too hot or too cold",
    "• Power socket or lights",
    "Sparks, burning smell or exposed wires? Move away and raise \"Safety concern\". It's looked at within 30 minutes."),
  A("Facilities", "Washroom or pantry needs attention", ["washroom", "pantry", "housekeeping"],
    "Raise \"Washroom needs attention\" or \"Pantry or drinking water\" with the floor and which washroom or pantry.",
    "Housekeeping is sent straight away. You'll get an update when it's done."),
  A("Facilities", "Report something unsafe", ["safety", "fire", "emergency"],
    "Blocked fire exit, missing extinguisher, wet floor, exposed wires: raise \"Safety concern\" from the catalog.",
    "In an emergency (fire, injury, someone unwell) call the floor emergency number or tell your manager first, then raise the request."),

  // ── HR ──
  A("HR", "Getting an experience, employment or relieving letter", ["letter", "experience letter", "hr documents"],
    "Raise \"Employment / experience letter\" and choose the letter you need.",
    "Add who it should be addressed to, if anyone. Leave it blank for \"To whom it may concern\".",
    "HR checks your records, signs it and shares a copy, usually within three working days."),
  A("HR", "Download your salary slip", ["salary slip", "payslip"],
    "Raise \"Salary slip copy\" with the months you need. HR shares them securely within one working day.",
    "Need it for a loan or visa? Also raise \"Address proof / bank letter\" if the bank asks for a letter."),
  A("HR", "Missed a punch or attendance looks wrong", ["attendance", "biometric", "punch"],
    "Raise \"Leave or attendance correction\" with the date and what it should say.",
    "Your manager approves it, then HR corrects the record. Raise it the same week so it's fixed before payroll closes."),
  A("HR", "Updating your phone, address or bank details", ["profile", "address", "bank"],
    "Raise \"Update my details\" and choose what's changing.",
    "For a new bank account, use \"Change salary bank account\" under Finance instead and bring a cancelled cheque or passbook copy in person.",
    "Never type a full bank account number into a ticket."),
  A("HR", "Raising a concern in confidence", ["grievance", "confidential", "posh"],
    "Use \"Raise a grievance (confidential)\" or \"Talk to HR (private)\". Only the HR team can see these requests.",
    "You'll get a call back within one working day. You can ask for the conversation to happen in person."),
  A("HR", "Resigning: what happens next", ["resignation", "exit", "notice period"],
    "Talk to your manager first, then raise \"Resignation and exit\" with your proposed last working day.",
    "HR confirms your notice period and starts the exit checklist: handover, asset return, ID card and access.",
    "After your last day, track your settlement with \"Full and final settlement status\"."),

  // ── Finance ──
  A("Finance", "Claiming a reimbursement", ["reimbursement", "expense", "claim"],
    "Raise \"Expense reimbursement\" with the type, amount, date and bill number. Keep the original bill.",
    "Your manager approves it and it's paid with the next payroll after approval."),
  A("Finance", "Night or shift allowance missing from salary", ["allowance", "night shift", "salary"],
    "Raise \"Shift or night allowance missing\" with the month and which shifts are missing.",
    "Finance checks your roster against payroll and pays any difference in the next cycle."),
  A("Finance", "Salary not credited or looks short", ["salary", "payroll"],
    "Wait until the end of the credit date; bank transfers can arrive late in the day.",
    "Still missing or short? Raise \"Salary or payroll question\" with the month and what looks wrong. Don't share your account number in the ticket."),
  A("Finance", "PF: activating your UAN or moving old PF", ["pf", "uan", "provident fund"],
    "Raise \"PF transfer or withdrawal help\" and choose what you need.",
    "Finance guides you through the EPFO portal and approves the transfer or withdrawal from the employer side."),

  // ── Workforce ──
  A("Workforce", "Swapping a shift with a teammate", ["shift swap", "roster"],
    "Agree the swap with your teammate first, then raise \"Shift swap\" with the date and their name.",
    "Your manager and WFM check coverage. The roster is updated once it's approved, so don't swap until you see Approved."),
  A("Workforce", "Login hours or aux don't match what you worked", ["login hours", "aux", "dialler"],
    "Raise \"Login hours or aux mismatch\" with the date and what it shows versus what it should show.",
    "WFM checks the dialler logs and corrects it. Raise it within the week so it doesn't affect your attendance or incentive."),
  A("Workforce", "Need a different week-off or shift timing", ["week off", "shift timing", "roster"],
    "For one week, raise \"Week-off change\". For a longer change (studies, family, transport), raise \"Roster or shift timing change\".",
    "Requests are approved based on floor coverage, so raise them as early as you can."),

  // ── Learning ──
  A("Learning", "Can't open your training course", ["lms", "training", "course"],
    "Sign out of the training portal and back in, then try another browser.",
    "Still locked out? Raise \"LMS or course access\" with the course name. It's fixed the same working day."),

  // ── Using serve-me-now ──
  A("Using serve-me-now", "Raising a request for your team or someone else", ["serve-me-now", "on behalf", "team"],
    "On any request or in the cart, choose who it's for: For me, For my team or For someone else.",
    "The person it's for can follow it too, and both of you get every update by email from ServiceDesk."),
  A("Using serve-me-now", "Ordering several things at once with the cart", ["cart", "catalog"],
    "Press Add to cart on each thing you need, then open the cart.",
    "Fill the short form on each item, choose who it's for, and send them together. Each becomes its own request with its own number, so the right team picks up each one."),
  A("Using serve-me-now", "Following up on a request", ["follow up", "status", "reply"],
    "Open My requests to see every request, its status and the full conversation.",
    "Reply there so the whole team sees it. Replying to a ServiceDesk email reaches the person working on it directly."),
];

/* ── OrbitDesk vs serve-me-now: the two guide articles (shared tables) ── */
const DIFF_TABLE = [
  "| | serve-me-now | OrbitDesk |",
  "|---|---|---|",
  "| Who it's for | Every DEJOIY person, for what they need to do their job | The teams that run DEJOIY's operations: agents, team leads, managers and admins |",
  "| What you do there | Ask for something, or report a problem, for yourself, your team or someone else | Work through queues of tickets: pick up, reply, hit the deadline, escalate, report |",
  "| Typical requests | Laptop, ID card, cab, salary slip, AC not working, shift swap | Employment and background verifications from our websites, document requests, client and process issues |",
  "| How it starts | Catalog (add to cart and send) or Report an issue | New ticket, website forms, email, bulk upload |",
  "| Who works on it | IT, Admin & Facilities, HR, Finance, Workforce and Training teams, in the Team console | The department queue that owns the work |",
  "| How you hear back | Email from ServiceDesk@serve-me-now.dejoiy.com, and My requests | Inside OrbitDesk and its notifications |",
  "| Sign in | Your magistick account, one click from magistick | Your magistick account, one click from magistick |",
  "| Address | [serve-me-now.dejoiy.com](https://serve-me-now.dejoiy.com) | [orbitdesk.dejoiy.com](https://orbitdesk.dejoiy.com) |",
];

const WHERE_TABLE = [
  "| What you need | Raise it in | Who handles it |",
  "|---|---|---|",
  "| Laptop, headset, software or access | serve-me-now → Catalog | IT |",
  "| Laptop, VPN, email or a business app not working | serve-me-now → Report an issue | IT |",
  "| New, lost or damaged ID card, day pass, visitor pass | serve-me-now → Catalog → Admin | Admin & Facilities |",
  "| Cab, pickup address change, cab didn't come | serve-me-now → Catalog → Admin | Admin & Facilities |",
  "| AC, lights, washroom, pantry, furniture, something unsafe | serve-me-now → Catalog → Facilities | Admin & Facilities |",
  "| Experience letter, salary slip, NOC, update my details | serve-me-now → Catalog → HR | HR |",
  "| Reimbursement, allowance missing, salary question, PF | serve-me-now → Catalog → Finance | Finance |",
  "| Shift swap, week-off, overtime, login hours mismatch | serve-me-now → Catalog → Workforce | Workforce Management |",
  "| Training, course access, certification | serve-me-now → Catalog → Learning | Training & Development |",
  "| A quick HR, payroll, WFM or transport question while you're in magistick | magistick → Get Help | The same teams. Follow it in Get Help or serve-me-now |",
  "| A customer's employment or background verification | Arrives from our websites into OrbitDesk → Employment / Background Verification | The verification queue in OrbitDesk |",
  "| A document request for a client or customer | OrbitDesk → Document Requests | The owning department in OrbitDesk |",
  "| A client, process or system issue in your work queue | OrbitDesk → New ticket | The owning department in OrbitDesk |",
  "| A sexual harassment (POSH) complaint | Not a ticket anywhere. Write to the Internal Committee | Internal Committee |",
];

KB_ARTICLES.push(
  A("Using serve-me-now", "serve-me-now: what it's for and what to raise where", ["serve-me-now", "orbitdesk", "difference", "where to raise", "which desk"],
    "![Two colleagues sorting a request together on a laptop. Photo: Unsplash](/kb/two-at-laptop.jpg)",
    "serve-me-now is the one place every DEJOIY person goes for what they need at work: a laptop, an ID card, a cab, a letter from HR, a broken AC. You can ask for yourself, for your team or for someone else, and follow every reply until it's done.",
    "",
    "**Rule of thumb:** if it's something you or your team need to do your job, it goes to serve-me-now. If it's work for a customer, a client or a DEJOIY process, it goes to OrbitDesk.",
    "## What you see when you open it",
    "![serve-me-now home: search, report an issue, browse the catalog](/kb/smn-home.jpg)",
    "![The catalog: add what you need to the cart and send it in one go](/kb/smn-catalog.jpg)",
    "## How to ask for something",
    "1. Open serve-me-now from the tile in magistick. You're signed in with one click.",
    "2. Find it in the Catalog and press Add to cart, or use Report an issue if something is broken.",
    "3. Choose who it's for: For me, For my team or For someone else.",
    "4. Send it. Every update arrives by email from ServiceDesk and shows in My requests.",
    "## serve-me-now and OrbitDesk side by side",
    ...DIFF_TABLE,
    "## What to raise where, and who handles it",
    ...WHERE_TABLE,
    "## For service teams",
    "IT, Admin & Facilities, HR, Finance, Workforce and Training teams work their requests in the Team console. Replies you post there reach the person who raised it and everyone in CC by email, with a button that brings them back to where they raised it.",
    "![The Team console: every team's queue in one view](/kb/smn-console.jpg)"),
  A("Using OrbitDesk", "OrbitDesk: what it's for and what to raise where", ["orbitdesk", "serve-me-now", "difference", "where to raise", "which desk"],
    "![A busy operations floor. Photo: Unsplash](/kb/office-floor.jpg)",
    "OrbitDesk is where DEJOIY's operations run. Department queues pick up tickets, reply, meet their deadlines and close them. Verification requests from our websites, document requests and client or process issues all land here, with SLAs, automation and live reports for managers.",
    "",
    "**Rule of thumb:** if it's work for a customer, a client or a DEJOIY process, it goes to OrbitDesk. If it's something you or your team need to do your job (laptop, ID card, cab, letter, salary question), use serve-me-now instead.",
    "## What you see when you open it",
    "![OrbitDesk dashboard: your queue and what needs attention today](/kb/orbitdesk-dashboard.jpg)",
    "![The ticket list: filter by status, priority, department and category](/kb/orbitdesk-tickets.jpg)",
    "## What OrbitDesk does",
    "- **Tickets and queues:** every ticket has an owner, a department, a priority and a deadline.",
    "- **Website requests:** employment and background verifications from dejoiy.co.in and solutions.dejoiy.com arrive as tickets, and the requester gets the ticket number and updates.",
    "- **Document requests:** requests for documents are tracked to delivery.",
    "- **SLAs and automation:** deadlines and rules route and escalate work so nothing sits unowned.",
    "- **For managers:** Command Center, Executive Brief and Risk Radar show what's late, what's stuck and where it's heading.",
    "## OrbitDesk and serve-me-now side by side",
    ...DIFF_TABLE,
    "## What to raise where, and who handles it",
    ...WHERE_TABLE,
    "## Signing in",
    "Use your magistick account. From magistick, the OrbitDesk tile signs you in with one click."),
);

let seeded: Promise<void> | null = null;

export function ensureKnowledge(): Promise<void> {
  if (!seeded) {
    seeded = (async () => {
      const { rows } = await pool.query(`SELECT title FROM knowledge_articles WHERE deleted_at IS NULL`);
      const have = new Set(rows.map((r) => String(r.title)));
      for (const a of KB_ARTICLES) {
        if (have.has(a.title)) continue;
        await pool.query(
          `INSERT INTO knowledge_articles (title, content, category, tags, status, version, view_count, helpful_count, searchable, published_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, 'published', 1, 0, 0, true, now(), now(), now())`,
          [a.title, a.content, a.category, JSON.stringify(a.tags)],
        );
      }
    })().catch((err) => {
      seeded = null;
      throw err;
    });
  }
  return seeded;
}
