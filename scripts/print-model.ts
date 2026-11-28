/** Prints the strategy model (Slide 1/2 numbers) for the README. Run: npm run model */
import { SCENARIOS, runScenario, CAPACITY } from "../src/lib/strategy/model";
import { BETS } from "../src/lib/strategy/bets";

for (const sc of SCENARIOS) {
  const r = runScenario(sc);
  console.log(`\n== ${sc.label} ==`);
  console.table(r.channels.map((c) => ({ channel: c.name, budget: c.budget, cpr25: c.cpr2025.toFixed(1), cpr26: c.cpr2026.toFixed(1), regs: Math.round(c.registrations), show25: c.showRate2025.toFixed(3), show26: c.showRate2026.toFixed(3), visitors: Math.round(c.visitors), cpv: Math.round(c.costPerVisitor) })));
  console.log({ registrations: Math.round(r.registrations), confirmed: Math.round(r.confirmed), identified: Math.round(r.identified), campaignVisitors: Math.round(r.campaignVisitors), visitors: Math.round(r.visitors), budget: r.totalBudget, cpv: r.costPerVisitor.toFixed(1), uplift: (r.upliftVs2025 * 100).toFixed(1) + "%", withinCapacity: r.withinCapacity });
}
console.log("\ncapacity max unique visitors:", CAPACITY.maxUniqueVisitors, "days/visitor:", CAPACITY.daysPerVisitor.toFixed(3));
console.table(BETS.map((b) => ({ rank: b.rank, bet: b.name, budget: b.budget, gainBase: Math.round(b.gainBase), gainStretch: Math.round(b.gainStretch), conf: b.confidence, score: b.score.toFixed(2) })));
