/**
 * Snapshot analytics engine.
 *
 * Every number is computed "as of" the end of a selected IST day, using only records
 * at or before that instant (no later outcome leaks into an earlier snapshot).
 *
 * Metric definitions (also documented in README → Metric definitions):
 *  - Identified people  = distinct external person_ids with first_seen_at ≤ as-of.
 *  - Registered people  = distinct external person_ids with a registration created ≤ as-of.
 *  - Status             = latest registration-history version effective ≤ as-of, per registration.
 *  - Verified visitors  = distinct external person_ids with an admitted + verified check-in ≤ as-of.
 *  - Spend              = Σ net posted spend on activity dates ≤ as-of (credits are negative).
 *  - Attribution        = recorded acquisition source (registration.campaign_id; for people
 *                         without registration, people.first_campaign_id). Walk-ins = unattributed.
 */
import type {
  Campaign, CampaignPlan, Dataset, RegStatus, TargetVersion, InteractionType,
} from "@/lib/data/types";
import { endOfIstDay, istDate } from "@/lib/data/parse";

export const UNATTRIBUTED = "UNATTRIBUTED";

/** Explicit, editable planning assumptions (never presented as facts). */
export interface Assumptions {
  showRateOfConfirmed: number; // expected share of confirmed registrants who attend (pre-event projection)
  walkInShare: number; // walk-ins as share of registered visitors
  runRateWindowDays: number; // window for registration run-rate
}
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  showRateOfConfirmed: 0.7,
  walkInShare: 0.06,
  runRateWindowDays: 14,
};

export interface CampaignMetrics {
  id: string;
  name: string;
  channel: string;
  owner: string;
  status: string;
  plannedBudget: number | null;
  // anonymous platform activity (not unique people)
  impressions: number;
  clicks: number;
  reach: number;
  sessions: number;
  anonRegStarts: number;
  spend: number;
  activeDays: number;
  // identified person-level funnel
  identified: number;
  engaged: number;
  startedRegistration: number;
  registered: number;
  confirmed: number;
  cancelled: number;
  waitlisted: number;
  interested: number;
  visitors: number;
  optOuts: number;
  // ratios (null when the denominator is 0)
  ctr: number | null;
  clickToSession: number | null;
  identifiedToRegistered: number | null;
  cohortRegistrationRate: number | null; // registered ÷ people identified ≥14 days before as-of (removes recency lag)
  registeredToConfirmed: number | null;
  showRate: number | null; // visitors / registered
  showRateOfConfirmed: number | null; // visitors / (confirmed at as-of)
  cancellationRate: number | null;
  optOutRate: number | null;
  costPerRegistration: number | null;
  costPerVisitor: number | null; // actual (post-event) — null before any check-ins
  expectedVisitors: number; // actual visitors if event has happened, else confirmed × assumption
  effectiveCostPerVisitor: number | null; // spend / expectedVisitors
  budgetUtilisation: number | null; // spend / plannedBudget
  spendShare: number;
  visitorShare: number;
}

export interface FunnelStage {
  key: string;
  label: string;
  value: number;
  kind: "anonymous" | "identified";
  conversionFromPrev: number | null;
  note?: string;
}

export interface Snapshot {
  asOf: string;
  asOfMs: number;
  phase: "pre-launch" | "acquisition" | "event-live" | "post-event";
  daysToEvent: number;
  target: TargetVersion | null;
  totals: {
    identified: number;
    registered: number;
    confirmed: number;
    cancelled: number;
    waitlisted: number;
    interested: number;
    visitors: number;
    registeredVisitors: number;
    walkInVisitors: number;
    spend: number;
    impressions: number;
    clicks: number;
    reach: number;
    sessions: number;
    anonRegStarts: number;
    optOuts: number;
  };
  funnel: FunnelStage[];
  campaigns: CampaignMetrics[];
  unattributed: { identified: number; visitors: number };
  budget: { approved: number; spent: number; remaining: number; planned: number; utilisation: number | null };
  projection: {
    registrationsAtEvent: number;
    registrationRunRatePerDay: number;
    visitors: number;
    visitorsLow: number;
    visitorsHigh: number;
    method: string;
    isActual: boolean;
  };
  blendedCostPerVisitor: number | null;
  attainment: { identified: number | null; registered: number | null; visitors: number | null; budget: number | null };
}

/* ------------------------------------------------------------------ */
/* Indexes (built once per dataset object)                             */
/* ------------------------------------------------------------------ */

interface Index {
  external: Set<string>;
  regById: Map<string, { personId: string; campaignId: string | null; ts: number }>;
  historyByReg: Map<string, { ts: number; status: RegStatus }[]>;
  personRegCampaign: Map<string, string | null>;
  personCampaign: Map<string, string | null>;
}
const indexCache = new WeakMap<Dataset, Index>();

export function getIndex(ds: Dataset): Index {
  const hit = indexCache.get(ds);
  if (hit) return hit;
  const external = new Set(ds.people.filter((p) => p.type === "external").map((p) => p.id));
  const regById = new Map(ds.registrations.map((r) => [r.id, { personId: r.personId, campaignId: r.campaignId, ts: r.ts }]));
  const historyByReg = new Map<string, { ts: number; status: RegStatus }[]>();
  for (const h of ds.regHistory) {
    const arr = historyByReg.get(h.registrationId) ?? [];
    arr.push({ ts: h.ts, status: h.status });
    historyByReg.set(h.registrationId, arr);
  }
  for (const arr of historyByReg.values()) arr.sort((a, b) => a.ts - b.ts);
  const personRegCampaign = new Map<string, string | null>();
  for (const r of ds.registrations) if (!personRegCampaign.has(r.personId)) personRegCampaign.set(r.personId, r.campaignId);
  const personCampaign = new Map(ds.people.map((p) => [p.id, p.campaignId]));
  const idx = { external, regById, historyByReg, personRegCampaign, personCampaign };
  indexCache.set(ds, idx);
  return idx;
}

export function statusAt(idx: Index, registrationId: string, asOfMs: number): RegStatus | null {
  const arr = idx.historyByReg.get(registrationId);
  if (!arr) return null;
  let s: RegStatus | null = null;
  for (const h of arr) {
    if (h.ts <= asOfMs) s = h.status;
    else break;
  }
  return s;
}

export function activeTarget(ds: Dataset, asOfMs: number, extraTargets: TargetVersion[] = []): TargetVersion | null {
  const all = [...ds.targets, ...extraTargets].sort((a, b) => a.effectiveAt - b.effectiveAt);
  let t: TargetVersion | null = null;
  for (const v of all) if (v.effectiveAt <= asOfMs) t = v;
  return t;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const ENGAGED: InteractionType[] = ["page_visit", "brochure_download", "registration_start", "event_question_submitted", "nurture_email_clicked"];

/* ------------------------------------------------------------------ */
/* Snapshot                                                            */
/* ------------------------------------------------------------------ */

export interface SnapshotInput {
  ds: Dataset;
  asOf: string; // YYYY-MM-DD
  plans?: Record<string, CampaignPlan>;
  extraCampaigns?: Campaign[];
  extraTargets?: TargetVersion[];
  assumptions?: Assumptions;
}

export function computeSnapshot(input: SnapshotInput): Snapshot {
  const { ds, asOf } = input;
  const plans = input.plans ?? {};
  const A = input.assumptions ?? DEFAULT_ASSUMPTIONS;
  const asOfMs = endOfIstDay(asOf);
  const idx = getIndex(ds);
  const campaigns = [...ds.campaigns, ...(input.extraCampaigns ?? [])];

  type Acc = Omit<CampaignMetrics, "id" | "name" | "channel" | "owner" | "status" | "plannedBudget"> & { _days: Set<string> };
  const blank = (): Acc => ({
    impressions: 0, clicks: 0, reach: 0, sessions: 0, anonRegStarts: 0, spend: 0, activeDays: 0,
    identified: 0, engaged: 0, startedRegistration: 0, registered: 0, confirmed: 0, cancelled: 0,
    waitlisted: 0, interested: 0, visitors: 0, optOuts: 0, ctr: null, clickToSession: null,
    identifiedToRegistered: null, cohortRegistrationRate: null, registeredToConfirmed: null, showRate: null, showRateOfConfirmed: null,
    cancellationRate: null, optOutRate: null, costPerRegistration: null, costPerVisitor: null,
    expectedVisitors: 0, effectiveCostPerVisitor: null, budgetUtilisation: null, spendShare: 0, visitorShare: 0,
    _days: new Set(),
  });
  const acc = new Map<string, Acc>(campaigns.map((c) => [c.id, blank()]));
  const get = (id: string | null) => {
    const key = id ?? UNATTRIBUTED;
    if (!acc.has(key)) acc.set(key, blank());
    return acc.get(key)!;
  };

  // Anonymous daily activity
  for (const d of ds.daily) {
    if (d.date > asOf) continue;
    const a = get(d.campaignId);
    a.impressions += d.impressions; a.clicks += d.clicks; a.reach += d.reach;
    a.sessions += d.sessions; a.anonRegStarts += d.regStarts; a.spend += d.spend;
    if (d.impressions > 0 || d.spend !== 0) a._days.add(d.date);
  }

  // Identified people
  let identified = 0;
  let unattributedIdentified = 0;
  for (const p of ds.people) {
    if (p.type !== "external" || p.firstSeen > asOfMs) continue;
    identified++;
    if (p.campaignId) get(p.campaignId).identified++;
    else unattributedIdentified++;
  }

  // Engagement (distinct people per campaign context)
  const engagedSets = new Map<string, Set<string>>();
  const startedSets = new Map<string, Set<string>>();
  const optSets = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(v);
  };
  for (const it of ds.interactions) {
    if (it.ts > asOfMs || !idx.external.has(it.personId)) continue;
    const k = it.campaignId ?? UNATTRIBUTED;
    if (ENGAGED.includes(it.type)) add(engagedSets, k, it.personId);
    if (it.type === "registration_start") add(startedSets, k, it.personId);
    if (it.type === "opted_out") add(optSets, k, it.personId);
  }
  for (const [k, s] of engagedSets) get(k === UNATTRIBUTED ? null : k).engaged = s.size;
  for (const [k, s] of startedSets) get(k === UNATTRIBUTED ? null : k).startedRegistration = s.size;
  for (const [k, s] of optSets) get(k === UNATTRIBUTED ? null : k).optOuts = s.size;

  // Registrations & status (distinct external people)
  const regPersons = new Set<string>();
  const totals = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0 };
  const personBest = new Map<string, { status: RegStatus | null; campaignId: string | null }>();
  for (const r of ds.registrations) {
    if (r.ts > asOfMs || !idx.external.has(r.personId)) continue;
    const st = statusAt(idx, r.id, asOfMs);
    const prev = personBest.get(r.personId);
    // A person counts once; prefer a confirmed registration if they hold several.
    if (!prev || (st === "confirmed" && prev.status !== "confirmed")) personBest.set(r.personId, { status: st, campaignId: r.campaignId });
    regPersons.add(r.personId);
  }
  for (const { status, campaignId } of personBest.values()) {
    const a = get(campaignId);
    a.registered++;
    if (status === "confirmed") { a.confirmed++; totals.confirmed++; }
    else if (status === "cancelled") { a.cancelled++; totals.cancelled++; }
    else if (status === "waitlisted") { a.waitlisted++; totals.waitlisted++; }
    else { a.interested++; totals.interested++; }
  }

  // Matured-cohort registration rate (people identified ≥ 14 days before as-of)
  const matureCut = asOfMs - 14 * 86400000;
  const cohort = new Map<string, { n: number; reg: number }>();
  for (const p of ds.people) {
    if (p.type !== "external" || !p.campaignId || p.firstSeen > matureCut) continue;
    const c = cohort.get(p.campaignId) ?? { n: 0, reg: 0 };
    c.n++;
    if (personBest.has(p.id)) c.reg++;
    cohort.set(p.campaignId, c);
  }

  // Verified external visitors
  const visitorSet = new Set<string>();
  for (const c of ds.checkins) {
    if (c.ts > asOfMs || c.result !== "admitted" || !c.verified || !idx.external.has(c.personId)) continue;
    visitorSet.add(c.personId);
  }
  let walkIns = 0;
  let registeredVisitors = 0;
  for (const pid of visitorSet) {
    const regCampaign = personBest.has(pid) ? personBest.get(pid)!.campaignId : undefined;
    if (regCampaign !== undefined) {
      get(regCampaign).visitors++;
      registeredVisitors++;
    } else {
      walkIns++;
      get(null).visitors++;
    }
  }

  const eventHappened = asOfMs >= ds.event.startsAt;
  const totalSpend = [...acc.values()].reduce((s, a) => s + a.spend, 0);
  const totalVisitors = visitorSet.size;

  const metrics: CampaignMetrics[] = [];
  for (const [id, a] of acc) {
    const c = campaigns.find((x) => x.id === id);
    const plan = plans[id];
    a.activeDays = a._days.size;
    a.ctr = ratio(a.clicks, a.impressions);
    a.clickToSession = ratio(a.sessions, a.clicks);
    a.identifiedToRegistered = ratio(a.registered, a.identified);
    a.registeredToConfirmed = ratio(a.confirmed, a.registered);
    { const c = cohort.get(id); a.cohortRegistrationRate = c && c.n >= 20 ? c.reg / c.n : null; }
    a.showRate = eventHappened ? ratio(a.visitors, a.registered) : null;
    a.showRateOfConfirmed = eventHappened ? ratio(a.visitors, a.confirmed) : null;
    a.cancellationRate = ratio(a.cancelled, a.registered);
    a.optOutRate = ratio(a.optOuts, a.identified);
    a.costPerRegistration = a.registered ? a.spend / a.registered : null;
    a.costPerVisitor = eventHappened && a.visitors ? a.spend / a.visitors : null;
    a.expectedVisitors = eventHappened ? a.visitors : a.confirmed * A.showRateOfConfirmed;
    a.effectiveCostPerVisitor = a.expectedVisitors > 0 ? a.spend / a.expectedVisitors : null;
    a.budgetUtilisation = plan?.plannedBudget ? a.spend / plan.plannedBudget : null;
    a.spendShare = totalSpend ? a.spend / totalSpend : 0;
    a.visitorShare = totalVisitors ? a.visitors / totalVisitors : 0;
    const { _days, ...rest } = a;
    void _days;
    metrics.push({
      id,
      name: id === UNATTRIBUTED ? "Unattributed / walk-in" : c?.name ?? id,
      channel: id === UNATTRIBUTED ? "none" : c?.channel ?? "unknown",
      owner: plan?.ownerName ?? c?.ownerName ?? "—",
      status: id === UNATTRIBUTED ? "n/a" : plan?.status ?? "active",
      plannedBudget: plan?.plannedBudget ?? null,
      ...rest,
    });
  }
  const order = new Map(campaigns.map((c, i) => [c.id, i]));
  metrics.sort((x, y) => (order.get(x.id) ?? 99) - (order.get(y.id) ?? 99));

  const sum = (k: keyof CampaignMetrics) => metrics.reduce((s, m) => s + (Number(m[k]) || 0), 0);
  const target = activeTarget(ds, asOfMs, input.extraTargets);

  // Registration run-rate & projection
  const windowStart = asOfMs - A.runRateWindowDays * 86400000;
  let recentRegs = 0;
  for (const r of ds.registrations) {
    if (r.ts > windowStart && r.ts <= asOfMs && idx.external.has(r.personId)) recentRegs++;
  }
  const runRate = recentRegs / A.runRateWindowDays;
  const daysToEvent = Math.ceil((ds.event.startsAt - asOfMs) / 86400000);
  const remainingDays = Math.max(0, daysToEvent);
  const registrationsAtEvent = eventHappened ? regPersons.size : regPersons.size + runRate * remainingDays;
  const confirmedShare = regPersons.size ? totals.confirmed / regPersons.size : 0.85;
  let projection: Snapshot["projection"];
  const eventOver = asOfMs >= ds.event.endsAt;
  if (eventOver) {
    projection = {
      registrationsAtEvent: regPersons.size, registrationRunRatePerDay: runRate, visitors: totalVisitors,
      visitorsLow: totalVisitors, visitorsHigh: totalVisitors, isActual: true,
      method: "Actual: distinct verified external visitors (event has ended).",
    };
  } else {
    const confirmedAtEvent = registrationsAtEvent * confirmedShare;
    const base = confirmedAtEvent * A.showRateOfConfirmed * (1 + A.walkInShare);
    const already = eventHappened ? totalVisitors : 0;
    projection = {
      registrationsAtEvent, registrationRunRatePerDay: runRate,
      visitors: Math.max(already, base),
      visitorsLow: Math.max(already, confirmedAtEvent * (A.showRateOfConfirmed - 0.1) * (1 + A.walkInShare)),
      visitorsHigh: Math.max(already, confirmedAtEvent * Math.min(0.95, A.showRateOfConfirmed + 0.1) * (1 + A.walkInShare)),
      isActual: false,
      method: `Projection: registrations at event (current ${regPersons.size} + ${runRate.toFixed(1)}/day × ${remainingDays} days) × confirmed share ${(confirmedShare * 100).toFixed(0)}% × assumed show-rate ${(A.showRateOfConfirmed * 100).toFixed(0)}% × (1 + walk-in ${(A.walkInShare * 100).toFixed(0)}%). Show-rate and walk-in share are ASSUMPTIONS.`,
    };
  }

  const approved = target?.budgetInr ?? 0;
  const planned = Object.values(plans).reduce((s, p) => s + (p.plannedBudget || 0), 0);
  const attributedVisitors = registeredVisitors;

  const funnelVals: [string, string, number, FunnelStage["kind"], string?][] = [
    ["impressions", "Impressions", sum("impressions"), "anonymous", "Platform events — not unique people"],
    ["clicks", "Clicks", sum("clicks"), "anonymous", "Events, not people"],
    ["sessions", "Landing sessions", sum("sessions"), "anonymous", "Includes repeat & unidentified sessions"],
    ["identified", "Identified people", identified, "identified", "Distinct external person IDs"],
    ["engaged", "Engaged", sum("engaged"), "identified", "Visited / downloaded / started / asked"],
    ["registered", "Registered", regPersons.size, "identified", "Distinct external people with a registration"],
    ["confirmed", "Confirmed (current)", totals.confirmed, "identified", "Latest status at as-of date"],
    ["visitors", "Verified visitors", totalVisitors, "identified", "Admitted + verified, distinct external people"],
  ];
  const funnel: FunnelStage[] = funnelVals.map(([key, label, value, kind, note], i) => {
    const prev = i > 0 ? funnelVals[i - 1] : null;
    const comparable = prev && prev[3] === kind;
    return { key, label, value, kind, note, conversionFromPrev: comparable ? ratio(value, prev[2]) : null };
  });

  return {
    asOf, asOfMs,
    phase: eventOver ? "post-event" : eventHappened ? "event-live" : asOf < istDate(ds.campaigns.reduce((m, c) => Math.min(m, c.plannedStart), Infinity)) ? "pre-launch" : "acquisition",
    daysToEvent,
    target,
    totals: {
      identified, registered: regPersons.size, ...totals,
      visitors: totalVisitors, registeredVisitors, walkInVisitors: walkIns,
      spend: totalSpend, impressions: sum("impressions"), clicks: sum("clicks"), reach: sum("reach"),
      sessions: sum("sessions"), anonRegStarts: sum("anonRegStarts"), optOuts: sum("optOuts"),
    },
    funnel,
    campaigns: metrics,
    unattributed: { identified: unattributedIdentified, visitors: walkIns },
    budget: { approved, spent: totalSpend, remaining: approved - totalSpend, planned, utilisation: ratio(totalSpend, approved) },
    projection,
    blendedCostPerVisitor: eventHappened && attributedVisitors ? totalSpend / attributedVisitors : (() => {
      const exp = metrics.reduce((s, m) => s + (m.id === UNATTRIBUTED ? 0 : m.expectedVisitors), 0);
      return exp ? totalSpend / exp : null;
    })(),
    attainment: {
      identified: target ? ratio(identified, target.identifiedPeopleGoal) : null,
      registered: target ? ratio(regPersons.size, target.registrationGoal) : null,
      visitors: target ? ratio(eventOver ? totalVisitors : projection.visitors, target.visitorsGoal) : null,
      budget: target ? ratio(totalSpend, target.budgetInr) : null,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Time series                                                         */
/* ------------------------------------------------------------------ */

export type SeriesMetric =
  | "spend" | "impressions" | "clicks" | "sessions" | "registration_starts"
  | "identified_people" | "registrations" | "cancellations" | "visitors" | "opt_outs";

export interface SeriesPoint { date: string; value: number; cumulative: number }

export function timeSeries(ds: Dataset, metric: SeriesMetric, opts: { campaignId?: string | null; from?: string; to: string; granularity?: "day" | "week" }): SeriesPoint[] {
  const idx = getIndex(ds);
  const byDay = new Map<string, number>();
  const bump = (d: string, v = 1) => byDay.set(d, (byDay.get(d) ?? 0) + v);
  const cf = opts.campaignId;
  const match = (c: string | null) => cf === undefined || cf === null || c === cf;

  if (["spend", "impressions", "clicks", "sessions", "registration_starts"].includes(metric)) {
    const key = ({ spend: "spend", impressions: "impressions", clicks: "clicks", sessions: "sessions", registration_starts: "regStarts" } as const)[metric as "spend"];
    for (const d of ds.daily) if (match(d.campaignId)) bump(d.date, d[key]);
  } else if (metric === "identified_people") {
    for (const p of ds.people) if (p.type === "external" && match(p.campaignId)) bump(istDate(p.firstSeen));
  } else if (metric === "registrations") {
    const seen = new Set<string>();
    for (const r of [...ds.registrations].sort((a, b) => a.ts - b.ts)) {
      if (!idx.external.has(r.personId) || seen.has(r.personId) || !match(r.campaignId)) continue;
      seen.add(r.personId);
      bump(istDate(r.ts));
    }
  } else if (metric === "cancellations") {
    for (const h of ds.regHistory) {
      if (h.status !== "cancelled") continue;
      const r = idx.regById.get(h.registrationId);
      if (r && idx.external.has(r.personId) && match(r.campaignId)) bump(istDate(h.ts));
    }
  } else if (metric === "visitors") {
    const first = new Map<string, number>();
    for (const c of ds.checkins) {
      if (c.result !== "admitted" || !c.verified || !idx.external.has(c.personId)) continue;
      if (!first.has(c.personId) || c.ts < first.get(c.personId)!) first.set(c.personId, c.ts);
    }
    for (const [pid, ts] of first) {
      const camp = idx.personRegCampaign.get(pid) ?? null;
      if (match(camp)) bump(istDate(ts));
    }
  } else if (metric === "opt_outs") {
    for (const it of ds.interactions) if (it.type === "opted_out" && idx.external.has(it.personId) && match(it.campaignId)) bump(istDate(it.ts));
  }

  const from = opts.from ?? ds.event.historyStart;
  const out: SeriesPoint[] = [];
  let cum = 0;
  for (const [d, v] of byDay) if (d < from) cum += v; // cumulative includes history before window
  for (let t = Date.parse(`${from}T12:00:00Z`); ; t += 86400000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (d > opts.to) break;
    const v = byDay.get(d) ?? 0;
    cum += v;
    out.push({ date: d, value: v, cumulative: cum });
  }
  if (opts.granularity !== "week") return out;
  // ISO-week buckets labelled by week start (Monday)
  const weeks = new Map<string, SeriesPoint>();
  for (const p of out) {
    const dt = new Date(`${p.date}T12:00:00Z`);
    const dow = (dt.getUTCDay() + 6) % 7;
    const wk = new Date(dt.getTime() - dow * 86400000).toISOString().slice(0, 10);
    const w = weeks.get(wk) ?? { date: wk, value: 0, cumulative: 0 };
    w.value += p.value;
    w.cumulative = p.cumulative;
    weeks.set(wk, w);
  }
  return [...weeks.values()];
}

/* ------------------------------------------------------------------ */
/* Data quality                                                        */
/* ------------------------------------------------------------------ */

export function dataQuality(ds: Dataset, asOf: string) {
  const asOfMs = endOfIstDay(asOf);
  const idx = getIndex(ds);
  const typeCounts: Record<string, number> = {};
  for (const p of ds.people) typeCounts[p.type] = (typeCounts[p.type] ?? 0) + 1;
  const chk = ds.checkins.filter((c) => c.ts <= asOfMs);
  const resultCounts: Record<string, number> = {};
  for (const c of chk) {
    const k = `${c.result}/${c.verified ? "verified" : "unverified"}`;
    resultCounts[k] = (resultCounts[k] ?? 0) + 1;
  }
  const admittedVerified = chk.filter((c) => c.result === "admitted" && c.verified);
  const perPerson = new Map<string, number>();
  for (const c of admittedVerified) perPerson.set(c.personId, (perPerson.get(c.personId) ?? 0) + 1);
  const nonExternalAdmissions = admittedVerified.filter((c) => !idx.external.has(c.personId)).length;
  const credits = ds.daily.filter((d) => d.spend < 0 && d.date <= asOf);
  return {
    importReport: ds.report,
    personTypes: typeCounts,
    checkinResults: resultCounts,
    admissionEvents: admittedVerified.length,
    distinctAdmittedPeople: perPerson.size,
    peopleWithMultipleAdmissions: [...perPerson.values()].filter((n) => n > 1).length,
    nonExternalAdmissionsExcluded: nonExternalAdmissions,
    manualCheckins: chk.filter((c) => c.source === "manual").length,
    vendorCredits: credits.map((c) => ({ date: c.date, campaignId: c.campaignId, amount: c.spend })),
    caveats: [
      "Impressions, clicks, reach and sessions are anonymous platform events — summing them does not give unique people.",
      "Attribution = recorded acquisition source (registration campaign; first campaign for unregistered people). It is a source relationship, not proof of incremental lift.",
      "Only admitted + verified check-ins of external people count as attendance; denied/pending/unverified, internal, staff and test records are excluded.",
      "Multiple admissions (re-entry, day 2) of one person count once.",
      "Walk-ins have no campaign; their acquisition cost is unknown, not zero.",
    ],
  };
}
