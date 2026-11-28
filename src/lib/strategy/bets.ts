/**
 * Slide 2 & 3 content: five ranked bets with contributions computed from the scenario model,
 * plus the monitoring plan whose thresholds mirror the decision engine.
 */
import { BASELINE_2025, SCENARIOS, runScenario, SHOWUP_PROGRAM_BUDGET, ALLOCATION_2026, type ScenarioResult } from "./model";
import { THRESHOLDS } from "@/lib/analytics/decisions";

const base = runScenario(SCENARIOS[0]);
const stretch = runScenario(SCENARIOS[1]);
const ch = (r: ScenarioResult, key: string) => r.channels.find((c) => c.key === key)!;
const v25 = (key: string) => BASELINE_2025.find((b) => b.key === key)!.visitors2025;

/** Incremental visitors vs 2025, holding show-rate at 2025 levels (the show-up program is credited separately). */
function channelGain(r: ScenarioResult, keys: string[]) {
  return keys.reduce((s, k) => {
    const c = ch(r, k);
    return s + c.registrations * c.showRate2025 - v25(k);
  }, 0);
}
function showupGain(r: ScenarioResult) {
  return r.channels.reduce((s, c) => s + c.registrations * (c.showRate2026 - c.showRate2025), 0);
}

export interface Bet {
  rank: number;
  name: string;
  concept: string;
  why: string; // evidence
  budget: number;
  gainBase: number;
  gainStretch: number;
  confidence: number; // 0-1
  ease: number; // 1-5
  resources: string;
  timeline: string;
  test: string;
  kpis: string;
  score: number; // confidence-weighted base visitors per ₹1k
}

const raw: Omit<Bet, "rank" | "score">[] = [
  {
    name: "Squad Pass referral engine",
    concept: "Every registrant gets a personal link; a squad of 5 unlocks fast-lane entry + merch. Referral credit only on verified attendance.",
    why: "Referrals were the cheapest channel in 2025: ₹69 per verified visitor, 79% show-up (vs ₹142 blended).",
    budget: ALLOCATION_2026.ref,
    gainBase: channelGain(base, ["ref"]),
    gainStretch: channelGain(stretch, ["ref"]),
    confidence: 0.75, ease: 4,
    resources: "1 growth PM + 1 dev (2 wks) · rewards budget",
    timeline: "Build W1–2 · live W3 → event",
    test: "A/B: squad perk vs plain referral link on 20% of registrants for 2 weeks",
    kpis: "Invites sent / registrant · invite→registration % · squad completion % · referral ₹/visitor",
  },
  {
    name: "College Partnership MoUs + inter-college competitions",
    concept: "Nodal coordinators at ~30 colleges near the venue; bulk group registration; competitions (hackathon, dance, debate) give a reason to show up, not just register.",
    why: "College partnerships: 86% show-up — the highest — at ₹81 per visitor; group travel on suburban rail is easy.",
    budget: ALLOCATION_2026.col,
    gainBase: channelGain(base, ["col"]) + SCENARIOS[0].competitionsLever * 0.85,
    gainStretch: channelGain(stretch, ["col"]) + SCENARIOS[1].competitionsLever * 0.85,
    confidence: 0.7, ease: 3,
    resources: "Partnerships lead + 30 college coordinators · competition prize pool",
    timeline: "MoUs W1–4 · competitions open W5 · finals at fest",
    test: "Pilot with 8 colleges first; expand if per-college registrations ≥ 40 by week 3",
    kpis: "Signed MoUs · registrations per partner college · group size · show-up of group registrants",
  },
  {
    name: "Show-up rescue program",
    concept: "WhatsApp reminders (D-7, D-1, morning-of) with QR pass, one-tap reconfirm, waitlist auto-promotion on cancellation, station shuttles from Andheri/Dadar.",
    why: "In 2025, 575 of 2,500 confirmed people (23%) never arrived — fixing no-shows is the cheapest visitor there is.",
    budget: SHOWUP_PROGRAM_BUDGET,
    gainBase: showupGain(base),
    gainStretch: showupGain(stretch),
    confidence: 0.8, ease: 4,
    resources: "Ops lead + WhatsApp Business API + shuttle vendor",
    timeline: "Set up W6 · runs final 10 days",
    test: "Hold out 10% of confirmed registrants from reminders; measure show-up difference",
    kpis: "Reminder delivery/read % · reconfirm % · waitlist fill % · show-up vs holdout",
  },
  {
    name: "Ambassador league, paid per verified attendee",
    concept: "Tiered ambassador leaderboard; payouts move from per-registration to per-verified-attendee, with bonuses for squads.",
    why: "Ambassadors delivered 390 visitors at ₹108; 75% show-up means pay-per-registration rewarded some low-intent sign-ups.",
    budget: ALLOCATION_2026.amb,
    gainBase: channelGain(base, ["amb"]),
    gainStretch: channelGain(stretch, ["amb"]),
    confidence: 0.6, ease: 3,
    resources: "Community manager · 60 ambassadors · leaderboard in app",
    timeline: "Recruit W1–3 · league W4 → event",
    test: "Compare cohorts paid per-attendee vs per-registration for 3 weeks",
    kpis: "Active ambassadors · registrations per ambassador · ambassador-sourced show-up %",
  },
  {
    name: "Interest-club content engine (organic + communities)",
    concept: "One SEO landing page per competition/club; club takeovers in student communities; opt-out-aware nurture.",
    why: "Organic (₹72/visitor, 78%) and community (₹97, 82%) are efficient and low-risk; opt-outs stayed ≤ 5%.",
    budget: ALLOCATION_2026.org + ALLOCATION_2026.com,
    gainBase: channelGain(base, ["org", "com"]),
    gainStretch: channelGain(stretch, ["org", "com"]),
    confidence: 0.65, ease: 4,
    resources: "Content writer + designer · club leads",
    timeline: "Pages W1–3 · club drops weekly",
    test: "Publish 5 pages first; keep the format if page→registration ≥ 10%",
    kpis: "Organic sessions · page→registration % · community registrations · opt-out %",
  },
];

export const BETS: Bet[] = raw
  .map((b) => ({ ...b, score: (b.gainBase * b.confidence) / (b.budget / 1000) }))
  .sort((a, b) => b.score - a.score)
  .map((b, i) => ({ ...b, rank: i + 1 }));

export const DEPRIORITISED = [
  { name: "Paid social prospecting", verdict: "Cut ₹93k → ₹40k, retargeting + attendee look-alikes only", why: "₹274/visitor (1.9× blended), 50% show-up, 12% opt-out." },
  { name: "Creator / influencer push", verdict: "Cut ₹59k → ₹10k, pay per verified attendee", why: "₹337/visitor (2.4× blended), 50% show-up: worst unit economics in the data." },
  { name: "Billboards / OOH", verdict: "Reject", why: "No attribution path: we could not tell if it worked before the event." },
  { name: "Celebrity headliner as an acquisition lever", verdict: "Reject for this budget", why: "Fees exceed the whole ₹3L budget; capacity (~3,700 unique) caps the upside." },
];

export const MONITORING = [
  { bet: "Squad Pass", variable: "Invites per registrant × invite conversion", risk: "Incentive gaming / fake squads", early: "Week 1: ≥1.5 invites per registrant; ≥15% invite→registration", scale: `Referral ₹/visitor ≤ ${THRESHOLDS.scaleCostRatio}× blended & show-up ≥ ${THRESHOLDS.goodShowRate * 100}% → +25% rewards`, change: "Invites < 1.0 → change perk (fast-lane → merch drop)", stop: "Squad show-up < 60% or fraud > 5% → pay on attendance only", action: "Decision engine flags; AI drafts task for Dev Malhotra" },
  { bet: "College MoUs + competitions", variable: "Registrations per partner college", risk: "Coordinators go quiet near exams", early: "Week 3: ≥ 40 regs per pilot college", scale: "≥ 40/college → add 10 colleges", change: "15–40 → swap coordinator, add competition", stop: "< 15 after 3 weeks → drop college", action: "Campaign drill-down by week; reassign owner in Campaigns" },
  { bet: "Show-up rescue", variable: "Show-up of confirmed vs holdout", risk: "WhatsApp opt-in rate too low", early: "D-7: ≥ 70% read rate; reconfirm ≥ 50%", scale: "Lift ≥ +4 pp → extend to all channels + 2nd shuttle route", change: "Lift 1–4 pp → change copy/timing", stop: "No lift vs holdout → cut to SMS only", action: "Projection updates; AI compares holdout cohorts" },
  { bet: "Ambassador league", variable: "Ambassador-sourced show-up %", risk: "Top-heavy: 10% of ambassadors drive 80%", early: "Week 2: ≥ 60% ambassadors active", scale: `Show-up ≥ ${THRESHOLDS.goodShowRate * 100}% → raise attendee bounty`, change: `Show-up < ${THRESHOLDS.minShowRate * 100}% → tighten payout to verified only`, stop: `₹/visitor ≥ ${THRESHOLDS.stopCostRatio}× blended → pause recruiting`, action: "Scorecard + reallocation what-if" },
  { bet: "Content engine", variable: "Page → registration %", risk: "Slow SEO ramp before event", early: "Week 2: pages indexed; ≥ 10% page→reg", scale: "≥ 10% → produce 10 more pages", change: "5–10% → rewrite CTA / add competition hooks", stop: `< 5% or opt-out > ${THRESHOLDS.maxOptOutRate * 100}% → stop nurture emails`, action: "Trend panel; opt-out alert in diagnosis" },
];

export const SCENARIO_RESULTS = { base, stretch };
