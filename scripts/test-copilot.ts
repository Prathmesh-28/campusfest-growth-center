/**
 * Copilot test harness: runs the offline analyst (same tools Claude uses) over a question battery,
 * including follow-ups, out-of-scope questions, calculations and CHANGED data. Run: npm run test:copilot
 */
import { readFileSync } from "node:fs";
import type { Dataset } from "../src/lib/data/types";
import { createExecutor } from "../src/lib/copilot/executor";
import { runLocalAnalyst, EMPTY_LOCAL_CONTEXT } from "../src/lib/copilot/local-analyst";
import { DEFAULT_ASSUMPTIONS } from "../src/lib/analytics/engine";
import { applyOverlay, EMPTY_OVERLAY } from "../src/lib/store/overlay";
import { SEED_PLANS, SEED_TASKS } from "../src/lib/store/seed";
import type { Proposal } from "../src/lib/copilot/types";

const base: Dataset = JSON.parse(readFileSync("data/processed/campusfest-2025.json", "utf8"));
const proposals: Proposal[] = [];
let fail = 0;

function ask(ds: Dataset, asOf: string, q: string, ctx = EMPTY_LOCAL_CONTEXT) {
  const exec = createExecutor({ ds, asOf, plans: SEED_PLANS, assumptions: DEFAULT_ASSUMPTIONS, tasks: SEED_TASKS, log: [], addProposal: (p) => proposals.push(p) });
  return runLocalAnalyst(q, ds, exec, ctx);
}
function expect(label: string, text: string, ...needles: (string | RegExp)[]) {
  const ok = needles.every((n) => (typeof n === "string" ? text.includes(n) : n.test(text)));
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `\n----\n${text}\n----`}`);
}

let r = ask(base, "2025-04-20", "Are we on track for the visitor target?");
expect("overview post-event", r.text, "2,050", "2,200", "short by 150");

r = ask(base, "2025-03-01", "How are we doing against target?");
expect("overview mid-campaign uses launch target + projection", r.text, "Attendee launch plan", "Projected");

r = ask(base, "2025-04-20", "Which campaigns should we scale, change or stop?");
expect("recommendations", r.text, "STOP", "Creator Partners", "SCALE");

r = ask(base, "2025-04-20", "Compare Paid Social and Student Referrals");
expect("compare", r.text, "Paid Social", "Student Referrals", "₹274", "₹69");

r = ask(base, "2025-04-20", "Tell me about paid social");
expect("single campaign", r.text, "₹93,000", "340");
const ctx = r.ctx;
r = ask(base, "2025-04-20", "and creators?", ctx);
expect("follow-up switches campaign", r.text, "Creator Partners", "₹59,000");
r = ask(base, "2025-04-20", "why?", r.ctx);
expect("why follow-up keeps context", r.text, "Creator Partners", "Verdict");

r = ask(base, "2025-04-20", "Where is the biggest bottleneck in the funnel?");
expect("funnel", r.text, "Biggest identified drop", "Registered");

r = ask(base, "2025-04-20", "What if we move ₹20,000 from Creator Partners to College Partnerships?");
expect("reallocation", r.text, /net \+\d+ visitors/, "Assumptions");

r = ask(base, "2025-04-20", "How did registrations change between 1 March and 1 April?");
expect("period compare", r.text, "2025-03-01 → 2025-04-01", "registrations");

r = ask(base, "2025-04-20", "What is the average age of our attendees?");
expect("out-of-scope: age", r.text, "can't answer", "demographics");
r = ask(base, "2025-04-20", "How much ticket revenue did we make?");
expect("out-of-scope: revenue", r.text, "can't answer");

r = ask(base, "2025-04-20", "calculate 93000/340");
expect("calculator", r.text, "273.5");

r = ask(base, "2025-04-20", "Which campaign has the lowest show-up rate?");
expect("ranking lowest show-up", r.text, /1\. (Paid Social|Creator Partners)/);

const before = proposals.length;
r = ask(base, "2025-04-20", "Create a task for Paid Social to fix the show-up rate, P0");
expect("task proposal (needs confirmation)", r.text, "Confirm");
if (proposals.length !== before + 1 || proposals.at(-1)!.kind !== "task") { fail++; console.log("FAIL  proposal not recorded"); }

r = ask(base, "2025-04-20", "Pause creator partners campaign");
expect("campaign change proposal", r.text, "Creator Partners", "paused");

r = ask(base, "2025-04-20", "List overdue tasks");
expect("tasks", r.text, "task(s)");

// CHANGED DATA: add ₹50,000 of extra Paid Social spend → answers must move.
const changed = applyOverlay(base, { ...EMPTY_OVERLAY, dailyAdds: [{ id: "TEST-1", campaignId: "C02", date: "2025-04-01", impressions: 0, clicks: 0, reach: 0, sessions: 0, regStarts: 0, spend: 50000, platform: "test" }] });
r = ask(changed, "2025-04-20", "Tell me about paid social");
expect("changed data reflected", r.text, "₹1,43,000");
r = ask(changed, "2025-04-20", "How are we doing on budget?");
expect("changed data: budget overspent", r.text, "₹3,24,000");

console.log(fail ? `\n${fail} copilot check(s) FAILED` : "\nAll copilot checks passed");
process.exit(fail ? 1 : 0);
