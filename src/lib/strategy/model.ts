/**
 * CampusFest Mumbai 2026 — attendee growth model (Part 1, Slide 1).
 *
 * Evidence: 2025 channel economics computed from the supplied dataset (verified by `npm run verify`).
 * Assumptions: every parameter in `SCENARIOS` and `MUMBAI_SEGMENTS` is an explicit assumption.
 */

export interface ChannelBaseline {
  key: string;
  campaignId: string;
  name: string;
  spend2025: number;
  registrations2025: number;
  visitors2025: number;
  squadEligible: boolean; // channels where a group/“squad” pass multiplies registrations
}

/** SOURCED FACTS — CampusFest 2025 dataset (as of 2025-04-20, deduplicated, external people only). */
export const BASELINE_2025: ChannelBaseline[] = [
  { key: "ref", campaignId: "C05", name: "Student Referrals", spend2025: 19000, registrations2025: 350, visitors2025: 275, squadEligible: true },
  { key: "col", campaignId: "C04", name: "College Partnerships", spend2025: 31000, registrations2025: 450, visitors2025: 385, squadEligible: true },
  { key: "amb", campaignId: "C01", name: "Campus Ambassadors", spend2025: 42000, registrations2025: 520, visitors2025: 390, squadEligible: true },
  { key: "org", campaignId: "C06", name: "Organic Search", spend2025: 14000, registrations2025: 250, visitors2025: 195, squadEligible: false },
  { key: "com", campaignId: "C07", name: "Community Groups", spend2025: 16000, registrations2025: 200, visitors2025: 165, squadEligible: false },
  { key: "paid", campaignId: "C02", name: "Paid Social", spend2025: 93000, registrations2025: 680, visitors2025: 340, squadEligible: false },
  { key: "cre", campaignId: "C03", name: "Creator Partners", spend2025: 59000, registrations2025: 350, visitors2025: 175, squadEligible: false },
];
export const FACTS_2025 = {
  visitors: 2050, walkIns: 125, registered: 2800, confirmed: 2500, identified: 3625, spend: 274000,
  budget: 300000, visitorGoal: 2200, day1Unique: 1430, day2Unique: 1345,
};

/** 2026 allocation of the ₹3,00,000 budget (ASSUMPTION: flat vs 2025 revised budget). */
export const ALLOCATION_2026: Record<string, number> = {
  ref: 50000, col: 70000, amb: 55000, org: 20000, com: 25000, paid: 40000, cre: 10000,
};
export const SHOWUP_PROGRAM_BUDGET = 30000; // WhatsApp reminders, QR passes, station shuttles

export interface Scenario {
  key: "base" | "stretch";
  label: string;
  elasticity: number; // cost/registration rises with (budget ÷ 2025 spend)^elasticity when scaling
  showLift: number; // absolute show-rate uplift from the show-up program
  squadUplift: number; // extra registrations on squad-eligible channels from group passes
  walkIns: number;
  competitionsLever: number; // pre-registered inter-college competition participants (non-paid)
}
export const SCENARIOS: Scenario[] = [
  { key: "base", label: "Realistic base", elasticity: 0.35, showLift: 0.04, squadUplift: 0.06, walkIns: 150, competitionsLever: 0 },
  { key: "stretch", label: "Ambitious stretch", elasticity: 0.2, showLift: 0.08, squadUplift: 0.15, walkIns: 220, competitionsLever: 300 },
];

/** Capacity (ASSUMPTION): venue admits 2,500 people/day; 2025 visitors attended 1.35 days on average. */
export const CAPACITY = {
  perDay: 2500,
  daysPerVisitor: (FACTS_2025.day1Unique + FACTS_2025.day2Unique) / FACTS_2025.visitors,
  get maxUniqueVisitors() { return Math.floor((2 * this.perDay) / this.daysPerVisitor); },
};

export interface ChannelResult {
  key: string; name: string; budget: number; cpr2025: number; cpr2026: number;
  registrations: number; showRate2025: number; showRate2026: number; visitors: number; costPerVisitor: number;
}
export interface ScenarioResult {
  scenario: Scenario;
  channels: ChannelResult[];
  registrations: number;
  confirmed: number;
  identified: number;
  campaignVisitors: number;
  visitors: number;
  totalBudget: number;
  costPerVisitor: number;
  upliftVs2025: number;
  withinCapacity: boolean;
}

const CONFIRM_RATE = FACTS_2025.confirmed / FACTS_2025.registered; // 89.3%
const REG_RATE = 2800 / 3500; // identified (campaign-sourced) → registered = 80%

export function runScenario(sc: Scenario, allocation = ALLOCATION_2026): ScenarioResult {
  const channels = BASELINE_2025.map((b) => {
    const budget = allocation[b.key] ?? 0;
    const cpr2025 = b.spend2025 / b.registrations2025;
    const scale = budget / b.spend2025;
    const cpr2026 = cpr2025 * Math.pow(Math.max(1, scale), sc.elasticity);
    let registrations = budget / cpr2026;
    if (b.squadEligible) registrations *= 1 + sc.squadUplift;
    const showRate2025 = b.visitors2025 / b.registrations2025;
    const showRate2026 = Math.min(0.92, showRate2025 + sc.showLift);
    const visitors = registrations * showRate2026;
    return { key: b.key, name: b.name, budget, cpr2025, cpr2026, registrations, showRate2025, showRate2026, visitors, costPerVisitor: visitors ? budget / visitors : 0 };
  });
  const registrations = channels.reduce((s, c) => s + c.registrations, 0) + sc.competitionsLever;
  const campaignVisitors = channels.reduce((s, c) => s + c.visitors, 0) + sc.competitionsLever * 0.85;
  const visitors = Math.min(campaignVisitors + sc.walkIns, CAPACITY.maxUniqueVisitors);
  const totalBudget = channels.reduce((s, c) => s + c.budget, 0) + SHOWUP_PROGRAM_BUDGET;
  return {
    scenario: sc,
    channels,
    registrations,
    confirmed: registrations * CONFIRM_RATE,
    identified: registrations / REG_RATE,
    campaignVisitors,
    visitors,
    totalBudget,
    costPerVisitor: totalBudget / visitors,
    upliftVs2025: visitors / FACTS_2025.visitors - 1,
    withinCapacity: campaignVisitors + sc.walkIns <= CAPACITY.maxUniqueVisitors,
  };
}

/** Mumbai audience sizing — ASSUMPTIONS (order-of-magnitude, to be validated with partner colleges). */
export const MUMBAI_SEGMENTS = [
  { segment: "Partner-college students (≈30 colleges within 15 km / 2 rail stops of venue)", size: 90000, priority: 1, why: "Highest intent: 2025 college channel had 86% show-up and ₹81 cost/visitor; group travel is easy on suburban rail." },
  { segment: "Friends of registrants (referral graph: ~3 invitable friends per registrant)", size: 9000, priority: 1, why: "Cheapest channel in 2025 (₹69/visitor, 79% show-up); trust transfers attendance intent." },
  { segment: "MMR undergrad students reachable on Instagram/YouTube", size: 500000, priority: 2, why: "Large but low-intent: paid social showed 50% show-up; use only for retargeting engaged users." },
  { segment: "Student interest communities (coding, music, dance, debate clubs)", size: 40000, priority: 2, why: "82% show-up in 2025; competitions give a reason to come, not just to register." },
  { segment: "Junior-college (Class 11–12) & young professionals", size: 300000, priority: 3, why: "Deprioritised: parental consent/safety load and weekday-work constraints; weak fit for a 2-day campus fest." },
];
