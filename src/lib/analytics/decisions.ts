/**
 * Scale / Change / Stop decision engine.
 * Thresholds are the same ones stated on Slide 3 and in the README — one source of truth.
 */
import type { CampaignMetrics, Snapshot } from "./engine";
import { UNATTRIBUTED } from "./engine";

export const THRESHOLDS = {
  minRegistrationsForEvidence: 30, // below this, results are noise → keep testing
  scaleCostRatio: 0.85, // effective cost/visitor ≤ 85% of blended → candidate to scale
  changeCostRatio: 1.3, // ≥ 130% of blended → change creative/targeting/offer
  stopCostRatio: 2.0, // ≥ 200% of blended AND weak show-up → stop / cut to retargeting
  goodShowRate: 0.75, // visitors ÷ registrations (post-event) — scale requires this
  minShowRate: 0.6, // below → intent quality problem
  maxOptOutRate: 0.08, // opted-out ÷ identified — fatigue signal
  minRegistrationRate: 0.75, // registered ÷ identified — form / offer friction
};

export type Verdict = "SCALE" | "HOLD" | "CHANGE" | "STOP" | "TEST";

export interface Decision {
  campaignId: string;
  campaign: string;
  verdict: Verdict;
  score: number; // 0-100 efficiency score (higher = better)
  costRatio: number | null;
  reasons: string[]; // evidence
  action: string;
  suggestedTask: { title: string; priority: "P0" | "P1" | "P2" };
  reallocation: number; // suggested INR to move in (+) or out (−) of the remaining budget
}

const pct = (v: number | null) => (v === null ? "n/a" : `${(v * 100).toFixed(1)}%`);
const inr = (v: number | null) => (v === null ? "n/a" : `₹${Math.round(v).toLocaleString("en-IN")}`);

export function decide(snapshot: Snapshot): Decision[] {
  const blended = snapshot.blendedCostPerVisitor;
  const post = snapshot.phase === "post-event" || snapshot.phase === "event-live";
  const rows = snapshot.campaigns.filter((c) => c.id !== UNATTRIBUTED && c.status !== "stopped");
  const decisions = rows.map((c) => decideOne(c, blended, post));

  // Reallocation: shift ~30% of STOP/CHANGE spend pace toward SCALE campaigns (proportional to efficiency).
  const remaining = Math.max(0, snapshot.budget.remaining);
  const losers = decisions.filter((d) => d.verdict === "STOP" || d.verdict === "CHANGE");
  const winners = decisions.filter((d) => d.verdict === "SCALE");
  if (winners.length && losers.length) {
    const pool = Math.min(remaining * 0.5, losers.reduce((s, d) => s + (rows.find((r) => r.id === d.campaignId)?.spend ?? 0) * (d.verdict === "STOP" ? 0.5 : 0.25), 0));
    const lossTotal = losers.reduce((s, d) => s + (d.verdict === "STOP" ? 2 : 1), 0);
    for (const d of losers) d.reallocation = -Math.round((pool * (d.verdict === "STOP" ? 2 : 1)) / lossTotal / 500) * 500;
    const winTotal = winners.reduce((s, d) => s + d.score, 0);
    for (const d of winners) d.reallocation = Math.round((pool * d.score) / winTotal / 500) * 500;
  }
  return decisions.sort((a, b) => b.score - a.score);
}

function decideOne(c: CampaignMetrics, blended: number | null, post: boolean): Decision {
  const T = THRESHOLDS;
  const reasons: string[] = [];
  const cpv = c.effectiveCostPerVisitor;
  const costRatio = cpv !== null && blended ? cpv / blended : null;
  const show = post ? c.showRate : null;

  reasons.push(`${post ? "Cost per verified visitor" : "Projected cost per visitor"} ${inr(cpv)} vs blended ${inr(blended)} (${costRatio === null ? "n/a" : costRatio.toFixed(2) + "×"}).`);
  if (show !== null) reasons.push(`Show-up rate (visitors ÷ registrations) ${pct(show)}.`);
  const regRate = c.cohortRegistrationRate ?? c.identifiedToRegistered;
  reasons.push(`Registration rate ${pct(regRate)} (${c.cohortRegistrationRate !== null ? "people identified ≥14 days ago" : "all identified"}); cancellation ${pct(c.cancellationRate)}.`);
  reasons.push(`Opt-out rate ${pct(c.optOutRate)}; spend share ${pct(c.spendShare)} vs ${post ? "visitor" : "registration"} share ${pct(post ? c.visitorShare : null)}.`);

  // efficiency score: cost (50) + show (30) + reg rate (20)
  const costPts = costRatio === null ? 25 : Math.max(0, Math.min(50, 50 * (1.6 - costRatio)));
  const showPts = show === null ? 15 : Math.max(0, Math.min(30, ((show - 0.4) / 0.5) * 30));
  const regPts = regRate === null ? 10 : Math.max(0, Math.min(20, ((regRate - 0.5) / 0.45) * 20));
  const score = Math.round(costPts + showPts + regPts);

  let verdict: Verdict = "HOLD";
  let action = "Maintain spend; monitor weekly against thresholds.";
  if (c.registered < T.minRegistrationsForEvidence) {
    verdict = "TEST";
    action = `Only ${c.registered} registrations — not enough evidence. Run a capped test until ≥${T.minRegistrationsForEvidence} registrations before deciding.`;
  } else if (costRatio !== null && costRatio >= T.stopCostRatio && (show === null || show < T.minShowRate)) {
    verdict = "STOP";
    action = "Stop prospecting spend; keep only retargeting/performance-based terms and move the freed budget to SCALE campaigns.";
  } else if ((costRatio !== null && costRatio >= T.changeCostRatio) || (show !== null && show < T.minShowRate) || (c.optOutRate ?? 0) > T.maxOptOutRate || (regRate ?? 1) < T.minRegistrationRate) {
    verdict = "CHANGE";
    const fixes: string[] = [];
    if (costRatio !== null && costRatio >= T.changeCostRatio) fixes.push("cut cost: narrow targeting / retarget engaged users only");
    if (show !== null && show < T.minShowRate) fixes.push("fix intent: add confirmation step + WhatsApp reminders + squad passes");
    if ((c.optOutRate ?? 0) > T.maxOptOutRate) fixes.push("reduce contact frequency (opt-outs above 8%)");
    if ((regRate ?? 1) < T.minRegistrationRate) fixes.push("simplify the registration form / clarify offer");
    action = `Change before adding budget: ${fixes.join("; ")}.`;
  } else if (costRatio !== null && costRatio <= T.scaleCostRatio && (show === null || show >= T.goodShowRate)) {
    verdict = "SCALE";
    action = "Scale in +25% budget steps; stop scaling when marginal cost/visitor rises above the blended average.";
  }

  const taskTitles: Record<Verdict, string> = {
    SCALE: `Scale ${c.name}: add +25% budget and track marginal cost/visitor`,
    HOLD: `Review ${c.name} weekly vs thresholds`,
    CHANGE: `Fix ${c.name}: ${action.replace("Change before adding budget: ", "").slice(0, 80)}`,
    STOP: `Pause prospecting on ${c.name} and reallocate budget`,
    TEST: `Run capped test for ${c.name} to reach ${T.minRegistrationsForEvidence} registrations`,
  };
  return {
    campaignId: c.id,
    campaign: c.name,
    verdict,
    score,
    costRatio,
    reasons,
    action,
    suggestedTask: { title: taskTitles[verdict], priority: verdict === "STOP" || verdict === "CHANGE" ? "P0" : verdict === "SCALE" ? "P1" : "P2" },
    reallocation: 0,
  };
}

/** What-if: move `amount` INR from one campaign to another, using observed cost/visitor with diminishing returns. */
export function simulateReallocation(snapshot: Snapshot, fromId: string, toId: string, amount: number, elasticity = 0.35) {
  const from = snapshot.campaigns.find((c) => c.id === fromId);
  const to = snapshot.campaigns.find((c) => c.id === toId);
  if (!from || !to) return { error: "Unknown campaign id." };
  if (!from.effectiveCostPerVisitor || !to.effectiveCostPerVisitor) return { error: "One of the campaigns has no visitors yet, so cost per visitor is undefined." };
  const moved = Math.min(amount, Math.max(0, from.spend));
  const lost = moved / from.effectiveCostPerVisitor;
  const scale = to.spend > 0 ? (to.spend + moved) / to.spend : 2;
  const marginalCpv = to.effectiveCostPerVisitor * Math.pow(scale, elasticity);
  const gained = moved / marginalCpv;
  return {
    from: from.name, to: to.name, amountMoved: moved,
    visitorsLost: Math.round(lost), visitorsGained: Math.round(gained), netVisitors: Math.round(gained - lost),
    fromCostPerVisitor: Math.round(from.effectiveCostPerVisitor), toMarginalCostPerVisitor: Math.round(marginalCpv),
    assumptions: [
      `Visitors lost assume the source campaign's average cost/visitor (₹${Math.round(from.effectiveCostPerVisitor)}) — its marginal cost is likely higher, so losses may be overstated.`,
      `Destination marginal cost = average × (new spend ÷ current spend)^${elasticity} (diminishing-returns ASSUMPTION, not observed).`,
      "Attribution is a recorded source relationship, not causal lift.",
    ],
  };
}
