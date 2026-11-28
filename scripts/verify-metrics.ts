/**
 * Regression check: engine output vs independently computed (pandas) reference values
 * on the ORIGINAL dataset. Run: npm run verify
 */
import { readFileSync } from "node:fs";
import type { Dataset } from "../src/lib/data/types";
import { computeSnapshot } from "../src/lib/analytics/engine";
import { decide } from "../src/lib/analytics/decisions";

const ds: Dataset = JSON.parse(readFileSync("data/processed/campusfest-2025.json", "utf8"));
const s = computeSnapshot({ ds, asOf: "2025-04-20" });
let fail = 0;
const eq = (label: string, got: number, want: number) => {
  const ok = Math.abs(got - want) < 1e-6;
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${got}, want ${want}`);
};

eq("identified external people (incl. walk-ins)", s.totals.identified, 3625);
eq("registered external people", s.totals.registered, 2800);
eq("confirmed (final status)", s.totals.confirmed, 2500);
eq("cancelled (final status)", s.totals.cancelled, 183 - 0);
eq("unique verified external visitors", s.totals.visitors, 2050);
eq("walk-in visitors", s.totals.walkInVisitors, 125);
eq("net marketing spend", s.totals.spend, 274000);
eq("approved budget (revised plan)", s.budget.approved, 300000);
eq("visitor goal (revised plan)", s.target!.visitorsGoal, 2200);
const want: Record<string, [number, number, number]> = {
  C01: [520, 390, 42000], C02: [680, 340, 93000], C03: [350, 175, 59000], C04: [450, 385, 31000],
  C05: [350, 275, 19000], C06: [250, 195, 14000], C07: [200, 165, 16000],
};
for (const c of s.campaigns) {
  const w = want[c.id];
  if (!w) continue;
  eq(`${c.name} registered`, c.registered, w[0]);
  eq(`${c.name} visitors`, c.visitors, w[1]);
  eq(`${c.name} spend`, c.spend, w[2]);
}
// Snapshot leakage check: before the event there must be zero visitors.
const pre = computeSnapshot({ ds, asOf: "2025-04-11" });
eq("no visitors before event (leakage check)", pre.totals.visitors, 0);
eq("launch target active on 2025-03-14", computeSnapshot({ ds, asOf: "2025-03-14" }).target!.visitorsGoal, 1800);
eq("revised target active on 2025-03-15", computeSnapshot({ ds, asOf: "2025-03-15" }).target!.visitorsGoal, 2200);

console.log("\nDecisions (2025-04-20):");
for (const d of decide(s)) console.log(`  ${d.verdict.padEnd(6)} ${d.campaign.padEnd(22)} score ${d.score}  ratio ${d.costRatio?.toFixed(2)}  realloc ${d.reallocation}`);
console.log(`\nBlended cost/attributed visitor: ₹${s.blendedCostPerVisitor?.toFixed(1)}`);
console.log(fail ? `\n${fail} check(s) FAILED` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
