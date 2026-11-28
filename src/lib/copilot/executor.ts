/**
 * Executes copilot tools against the CURRENT app state (source dataset + overlay edits + plans + tasks).
 * Pure functions of the provided context — shared by the Claude tool loop and the offline analyst.
 */
import type { CampaignPlan, ChangeLogEntry, Dataset, Task } from "@/lib/data/types";
import { computeSnapshot, timeSeries, dataQuality, UNATTRIBUTED, type Assumptions, type CampaignMetrics, type SeriesMetric, type Snapshot } from "@/lib/analytics/engine";
import { decide, simulateReallocation, THRESHOLDS } from "@/lib/analytics/decisions";
import type { Proposal } from "./types";
import { evaluate } from "./calc";

export interface ExecContext {
  ds: Dataset;
  asOf: string;
  plans: Record<string, CampaignPlan>;
  assumptions: Assumptions;
  tasks: Task[];
  log: ChangeLogEntry[];
  addProposal: (p: Proposal) => void;
}

export interface ToolResult {
  ok: boolean;
  data: unknown;
  summary: string; // one-line human summary for the tool trace
  proposalId?: string;
}

const r1 = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const p1 = (v: number | null | undefined) => (v === null || v === undefined ? null : `${(v * 100).toFixed(1)}%`);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function resolveCampaign(ds: Dataset, q: unknown): { id: string; name: string } | null {
  if (typeof q !== "string" || !q.trim()) return null;
  const s = q.trim().toLowerCase();
  if (["unattributed", "walk-in", "walk-ins", "walkin", "walk in"].some((k) => s.includes(k))) return { id: UNATTRIBUTED, name: "Unattributed / walk-in" };
  const exact = ds.campaigns.find((c) => c.id.toLowerCase() === s || c.name.toLowerCase() === s);
  if (exact) return { id: exact.id, name: exact.name };
  const partial = ds.campaigns.find((c) => c.name.toLowerCase().includes(s) || s.includes(c.name.toLowerCase()) || c.channel.toLowerCase() === s.replace(/\s+/g, "_"));
  if (partial) return { id: partial.id, name: partial.name };
  const words = s.split(/\s+/).filter((w) => w.length > 3);
  const loose = ds.campaigns.find((c) => words.some((w) => c.name.toLowerCase().includes(w)));
  return loose ? { id: loose.id, name: loose.name } : null;
}

function campaignRow(c: CampaignMetrics) {
  return {
    id: c.id, name: c.name, channel: c.channel, owner: c.owner, status: c.status, planned_budget_inr: c.plannedBudget,
    spend_inr: c.spend, budget_utilisation: p1(c.budgetUtilisation), active_days: c.activeDays,
    anonymous: { impressions: c.impressions, clicks: c.clicks, landing_sessions: c.sessions, form_start_events: c.anonRegStarts, ctr: p1(c.ctr) },
    identified_people: c.identified, engaged: c.engaged, started_registration: c.startedRegistration,
    registered: c.registered, confirmed: c.confirmed, cancelled: c.cancelled, waitlisted: c.waitlisted, interested: c.interested,
    verified_visitors: c.visitors, opt_outs: c.optOuts,
    registration_rate: p1(c.identifiedToRegistered), confirmation_rate: p1(c.registeredToConfirmed),
    show_up_rate_of_registered: p1(c.showRate), show_up_rate_of_confirmed: p1(c.showRateOfConfirmed),
    cancellation_rate: p1(c.cancellationRate), opt_out_rate: p1(c.optOutRate),
    cost_per_registration_inr: r1(c.costPerRegistration), cost_per_verified_visitor_inr: r1(c.costPerVisitor),
    expected_visitors: r1(c.expectedVisitors), effective_cost_per_visitor_inr: r1(c.effectiveCostPerVisitor),
    spend_share: p1(c.spendShare), visitor_share: p1(c.visitorShare),
  };
}

export function createExecutor(ctx: ExecContext) {
  const cache = new Map<string, Snapshot>();
  const snap = (d?: unknown): Snapshot => {
    const date = typeof d === "string" && DATE.test(d) ? d : ctx.asOf;
    if (!cache.has(date)) cache.set(date, computeSnapshot({ ds: ctx.ds, asOf: date, plans: ctx.plans, assumptions: ctx.assumptions }));
    return cache.get(date)!;
  };
  const owner = (campaignId?: string | null) => (campaignId ? ctx.plans[campaignId]?.ownerName ?? ctx.ds.campaigns.find((c) => c.id === campaignId)?.ownerName : undefined);

  const tools: Record<string, (i: Record<string, unknown>) => ToolResult> = {
    get_overview: (i) => {
      const s = snap(i.as_of);
      const t = s.target;
      return {
        ok: true,
        summary: `Overview @ ${s.asOf}: ${s.totals.visitors} visitors, ${s.totals.registered} registered, ₹${s.totals.spend.toLocaleString("en-IN")} spent`,
        data: {
          as_of: s.asOf, phase: s.phase, days_to_event: s.daysToEvent,
          event: { name: ctx.ds.event.name, starts: new Date(ctx.ds.event.startsAt).toISOString(), ends: new Date(ctx.ds.event.endsAt).toISOString() },
          active_target: t ? { label: t.label, effective: new Date(t.effectiveAt).toISOString(), identified_people_goal: t.identifiedPeopleGoal, registration_goal: t.registrationGoal, unique_visitors_goal: t.visitorsGoal, budget_inr: t.budgetInr } : null,
          actuals: {
            identified_external_people: s.totals.identified, registered_people: s.totals.registered,
            status_now: { confirmed: s.totals.confirmed, cancelled: s.totals.cancelled, waitlisted: s.totals.waitlisted, interested: s.totals.interested },
            verified_unique_visitors: s.totals.visitors, of_which_registered: s.totals.registeredVisitors, of_which_walk_in_unattributed: s.totals.walkInVisitors,
            spend_inr: s.totals.spend, opt_outs: s.totals.optOuts,
          },
          attainment_vs_target: { identified: p1(s.attainment.identified), registrations: p1(s.attainment.registered), visitors: p1(s.attainment.visitors), budget_used: p1(s.attainment.budget) },
          budget: { approved_inr: s.budget.approved, spent_inr: s.budget.spent, remaining_inr: s.budget.remaining, planned_allocations_inr: s.budget.planned },
          projection: { ...s.projection, visitors: Math.round(s.projection.visitors), visitorsLow: Math.round(s.projection.visitorsLow), visitorsHigh: Math.round(s.projection.visitorsHigh), registrationsAtEvent: Math.round(s.projection.registrationsAtEvent), registrationRunRatePerDay: r1(s.projection.registrationRunRatePerDay) },
          blended_cost_per_attributed_visitor_inr: r1(s.blendedCostPerVisitor),
          assumptions_in_use: ctx.assumptions,
          dataset: ctx.ds.report.source,
        },
      };
    },

    get_campaign_metrics: (i) => {
      const s = snap(i.as_of);
      let rows = s.campaigns;
      if (i.campaign) {
        const c = resolveCampaign(ctx.ds, i.campaign);
        if (!c) return { ok: false, summary: `Unknown campaign “${i.campaign}”`, data: { error: `No campaign matches “${i.campaign}”.`, available: ctx.ds.campaigns.map((x) => `${x.id} ${x.name}`) } };
        rows = rows.filter((r) => r.id === c.id);
      }
      const key = i.sort_by as keyof CampaignMetrics | undefined;
      if (key) rows = [...rows].sort((a, b) => (Number(b[key] ?? -Infinity) || 0) - (Number(a[key] ?? -Infinity) || 0));
      return { ok: true, summary: `Campaign metrics @ ${s.asOf} (${rows.length} rows)`, data: { as_of: s.asOf, blended_cost_per_attributed_visitor_inr: r1(s.blendedCostPerVisitor), campaigns: rows.map(campaignRow) } };
    },

    get_funnel: (i) => {
      const s = snap(i.as_of);
      if (i.campaign) {
        const c = resolveCampaign(ctx.ds, i.campaign);
        const m = c && s.campaigns.find((x) => x.id === c.id);
        if (!m) return { ok: false, summary: "Unknown campaign", data: { error: `No campaign matches “${i.campaign}”.` } };
        const stages = [
          ["impressions", m.impressions], ["clicks", m.clicks], ["landing_sessions", m.sessions],
          ["identified_people", m.identified], ["engaged", m.engaged], ["registered", m.registered], ["confirmed_now", m.confirmed], ["verified_visitors", m.visitors],
        ] as const;
        return { ok: true, summary: `Funnel for ${m.name} @ ${s.asOf}`, data: { campaign: m.name, as_of: s.asOf, stages: stages.map(([k, v], idx) => ({ stage: k, value: v, conversion_from_previous: idx === 0 || idx === 3 ? null : p1(stages[idx - 1][1] ? v / stages[idx - 1][1] : null) })), note: "Stages 1-3 are anonymous platform events; 4-8 are distinct identified external people. Do not compute conversion across that boundary." } };
      }
      const worst = s.funnel.filter((f) => f.kind === "identified" && f.conversionFromPrev !== null).sort((a, b) => (a.conversionFromPrev ?? 1) - (b.conversionFromPrev ?? 1))[0];
      return { ok: true, summary: `Funnel @ ${s.asOf}`, data: { as_of: s.asOf, stages: s.funnel.map((f) => ({ stage: f.label, value: f.value, kind: f.kind, conversion_from_previous: p1(f.conversionFromPrev), note: f.note })), largest_identified_drop: worst ? `${worst.label} (${p1(worst.conversionFromPrev)} of previous stage)` : null } };
    },

    get_trend: (i) => {
      const metric = String(i.metric) as SeriesMetric;
      const valid = ["spend", "impressions", "clicks", "sessions", "registration_starts", "identified_people", "registrations", "cancellations", "visitors", "opt_outs"];
      if (!valid.includes(metric)) return { ok: false, summary: "Invalid metric", data: { error: `metric must be one of ${valid.join(", ")}` } };
      let cid: string | undefined;
      if (i.campaign) {
        const c = resolveCampaign(ctx.ds, i.campaign);
        if (!c) return { ok: false, summary: "Unknown campaign", data: { error: `No campaign matches “${i.campaign}”.` } };
        cid = c.id;
      }
      const to = typeof i.to === "string" && DATE.test(i.to) ? i.to : ctx.asOf;
      const from = typeof i.from === "string" && DATE.test(i.from) ? i.from : undefined;
      const gran = i.granularity === "day" ? "day" : "week";
      const pts = timeSeries(ctx.ds, metric, { campaignId: cid, from, to, granularity: gran });
      const trimmed = gran === "day" && pts.length > 60 ? pts.slice(-60) : pts;
      return { ok: true, summary: `${metric} by ${gran}${cid ? ` for ${cid}` : ""} to ${to}`, data: { metric, granularity: gran, campaign: cid ?? "all", to, points: trimmed, truncated: trimmed.length < pts.length } };
    },

    compare_periods: (i) => {
      if (!DATE.test(String(i.from_date)) || !DATE.test(String(i.to_date))) return { ok: false, summary: "Bad dates", data: { error: "from_date and to_date must be YYYY-MM-DD" } };
      const a = snap(i.from_date), b = snap(i.to_date);
      let ids = b.campaigns.map((c) => c.id);
      if (i.campaign) {
        const c = resolveCampaign(ctx.ds, i.campaign);
        if (c) ids = [c.id];
      }
      const rows = ids.map((id) => {
        const x = a.campaigns.find((c) => c.id === id), y = b.campaigns.find((c) => c.id === id)!;
        const d = (k: keyof CampaignMetrics) => (Number(y?.[k]) || 0) - (Number(x?.[k]) || 0);
        return { campaign: y.name, spend_delta: d("spend"), identified_delta: d("identified"), registered_delta: d("registered"), confirmed_delta: d("confirmed"), cancelled_delta: d("cancelled"), visitors_delta: d("visitors") };
      }).sort((p, q) => Math.abs(q.registered_delta) - Math.abs(p.registered_delta));
      return {
        ok: true, summary: `Change ${a.asOf} → ${b.asOf}`,
        data: { from: a.asOf, to: b.asOf, totals: { registered_delta: b.totals.registered - a.totals.registered, confirmed_delta: b.totals.confirmed - a.totals.confirmed, cancelled_delta: b.totals.cancelled - a.totals.cancelled, visitors_delta: b.totals.visitors - a.totals.visitors, spend_delta: b.totals.spend - a.totals.spend }, target_changed: a.target?.label !== b.target?.label ? { from: a.target?.label, to: b.target?.label } : null, by_campaign: rows },
      };
    },

    get_recommendations: (i) => {
      const s = snap(i.as_of);
      const ds = decide(s);
      return { ok: true, summary: `Decision engine @ ${s.asOf}: ${ds.map((d) => `${d.campaign}=${d.verdict}`).join(", ")}`, data: { as_of: s.asOf, basis: s.phase === "post-event" || s.phase === "event-live" ? "actual verified visitors" : `projected visitors (confirmed × assumed show-rate ${ctx.assumptions.showRateOfConfirmed})`, blended_cost_per_visitor_inr: r1(s.blendedCostPerVisitor), remaining_budget_inr: s.budget.remaining, thresholds: THRESHOLDS, decisions: ds.map((d) => ({ ...d, costRatio: r1(d.costRatio) })) } };
    },

    simulate_reallocation: (i) => {
      const s = snap(i.as_of);
      const a = resolveCampaign(ctx.ds, i.from_campaign), b = resolveCampaign(ctx.ds, i.to_campaign);
      if (!a || !b) return { ok: false, summary: "Unknown campaign", data: { error: "Could not resolve one of the campaigns." } };
      const amt = Number(i.amount_inr);
      if (!Number.isFinite(amt) || amt <= 0) return { ok: false, summary: "Bad amount", data: { error: "amount_inr must be a positive number" } };
      const res = simulateReallocation(s, a.id, b.id, amt);
      return { ok: !("error" in res), summary: `Simulated ₹${amt.toLocaleString("en-IN")} ${a.name} → ${b.name}`, data: { as_of: s.asOf, ...res } };
    },

    get_data_quality: (i) => {
      const q = dataQuality(ctx.ds, snap(i.as_of).asOf);
      return { ok: true, summary: "Data quality report", data: q };
    },

    get_data_dictionary: () => ({ ok: true, summary: "Data dictionary", data: DATA_DICTIONARY }),

    list_tasks: (i) => {
      let t = ctx.tasks;
      if (i.status) t = t.filter((x) => x.status === i.status);
      if (typeof i.owner === "string") t = t.filter((x) => x.owner.toLowerCase().includes(String(i.owner).toLowerCase()));
      if (i.campaign) {
        const c = resolveCampaign(ctx.ds, i.campaign);
        if (c) t = t.filter((x) => x.campaignId === c.id);
      }
      return { ok: true, summary: `${t.length} task(s)`, data: { selected_date: ctx.asOf, tasks: t.map((x) => ({ id: x.id, title: x.title, owner: x.owner, due: x.dueDate, status: x.status, priority: x.priority, campaign: x.campaignId, source: x.source, overdue: x.status !== "done" && x.dueDate < ctx.asOf })) } };
    },

    get_change_log: (i) => {
      const n = Math.min(50, Number(i.limit) || 15);
      return { ok: true, summary: `Last ${Math.min(n, ctx.log.length)} change(s)`, data: { changes: ctx.log.slice(0, n).map((l) => ({ when: new Date(l.ts).toISOString(), actor: l.actor, kind: l.kind, summary: l.summary })) } };
    },

    calculate: (i) => {
      try {
        const v = evaluate(String(i.expression ?? ""));
        return { ok: true, summary: `${i.expression} = ${v}`, data: { expression: i.expression, result: v } };
      } catch (e) {
        return { ok: false, summary: "Calculation error", data: { error: (e as Error).message } };
      }
    },

    propose_task: (i) => {
      const c = i.campaign ? resolveCampaign(ctx.ds, i.campaign) : null;
      const due = typeof i.due_date === "string" && DATE.test(i.due_date) ? i.due_date : addDays(ctx.asOf, 7);
      const id = `P-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const p: Proposal = {
        id, kind: "task", status: "pending", rationale: String(i.rationale ?? ""),
        task: { title: String(i.title ?? "Untitled task").slice(0, 140), description: i.description ? String(i.description) : undefined, campaignId: c?.id && c.id !== UNATTRIBUTED ? c.id : null, owner: String(i.owner ?? owner(c?.id) ?? "Growth Lead"), dueDate: due, priority: (["P0", "P1", "P2"].includes(String(i.priority)) ? i.priority : "P1") as "P0" | "P1" | "P2" },
      };
      ctx.addProposal(p);
      return { ok: true, proposalId: id, summary: `Proposed task “${p.task.title}” (awaiting confirmation)`, data: { status: "awaiting_user_confirmation", proposal_id: id, task: p.task, note: "Shown to the user as a confirmation card. It is not on the board until they click Confirm." } };
    },

    propose_campaign_update: (i) => {
      const c = resolveCampaign(ctx.ds, i.campaign);
      if (!c || c.id === UNATTRIBUTED) return { ok: false, summary: "Unknown campaign", data: { error: `No campaign matches “${i.campaign}”.` } };
      const statuses = ["active", "scaling", "testing", "paused", "stopped"];
      const change: { status?: string; plannedBudget?: number } = {};
      if (typeof i.status === "string" && statuses.includes(i.status)) change.status = i.status;
      if (i.planned_budget !== undefined && Number.isFinite(Number(i.planned_budget)) && Number(i.planned_budget) >= 0) change.plannedBudget = Math.round(Number(i.planned_budget));
      if (!Object.keys(change).length) return { ok: false, summary: "No change", data: { error: "Provide status and/or planned_budget." } };
      const plan = ctx.plans[c.id];
      const id = `P-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      ctx.addProposal({ id, kind: "campaign", status: "pending", rationale: String(i.rationale ?? ""), campaignId: c.id, campaignName: c.name, change, before: { status: plan?.status, plannedBudget: plan?.plannedBudget } });
      return { ok: true, proposalId: id, summary: `Proposed ${c.name} update (awaiting confirmation)`, data: { status: "awaiting_user_confirmation", proposal_id: id, campaign: c.name, before: { status: plan?.status, planned_budget: plan?.plannedBudget }, after: change } };
    },
  };

  return (name: string, input: unknown): ToolResult => {
    const fn = tools[name];
    if (!fn) return { ok: false, summary: `Unknown tool ${name}`, data: { error: `Unknown tool ${name}` } };
    const args = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
    try {
      return fn(args);
    } catch (e) {
      return { ok: false, summary: `Tool error in ${name}`, data: { error: (e as Error).message } };
    }
  };
}

export function addDays(date: string, n: number) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

export const DATA_DICTIONARY = {
  available: {
    event: "Name, dates (12–13 Apr 2025), timezone, currency.",
    targets: "Dated target versions: identified people, registrations, unique visitors, approved marketing budget.",
    campaigns: "7 campaigns (id, channel, audience description, objective, owner, planned dates) + campaigns created in the app.",
    daily_marketing: "Per campaign per day: impressions, clicks, reported reach, landing sessions, form starts (anonymous events), net spend INR.",
    people: "Identified people: type (external/internal/staff/test), first seen, first-touch source, first campaign. Names are display labels only.",
    interactions: "Identified actions: page visit, brochure download, registration start, question submitted, nurture email sent/opened/clicked, opted out.",
    registrations: "Registration created date and recorded acquisition campaign.",
    registration_history: "Status versions over time: interested, confirmed, cancelled, waitlisted.",
    checkins: "Admission events: admitted/denied/pending, verified/unverified, scanner/manual, timestamp.",
    management_layer: "Campaign plans (status, planned budget, owner), tasks, change log, assumptions — created by the team in this app (seed values are simulated).",
  },
  not_available: [
    "Demographics (age, gender, college name, year, course, home location)",
    "Ticket prices or revenue (event appears free) and per-attendee spend at the event",
    "Sponsor deals or sponsorship cash (separate dataset, not loaded in this track)",
    "Satisfaction / NPS / survey feedback and on-site activity (which stage/session people attended)",
    "Creative-level or ad-set-level data, audience targeting settings, A/B test assignments",
    "Cross-day unique reach or deduplicated reach across campaigns",
    "Causal/incremental lift — attribution is a recorded source relationship only",
    "Competitor events, weather, exam calendars or any external context",
    "Cost of walk-in acquisition (walk-ins have no campaign)",
  ],
};
