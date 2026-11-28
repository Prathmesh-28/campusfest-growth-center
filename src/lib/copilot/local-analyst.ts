/**
 * Offline Growth Analyst — used when no LLM key is configured (or the API is unreachable).
 * Not canned answers: it parses intent, calls the SAME tools Claude uses on live app data,
 * and composes the answer from the returned numbers. Keeps follow-up context between turns.
 */
import type { Dataset } from "@/lib/data/types";
import { resolveCampaign, type ToolResult } from "./executor";
import type { ToolTrace } from "./types";

export interface LocalContext {
  lastCampaigns: string[]; // campaign ids discussed last
  lastIntent: string | null;
  lastMetric: string | null;
}
export const EMPTY_LOCAL_CONTEXT: LocalContext = { lastCampaigns: [], lastIntent: null, lastMetric: null };

type Exec = (name: string, input: Record<string, unknown>) => ToolResult;

const inr = (v: unknown) => (typeof v === "number" ? `₹${Math.round(v).toLocaleString("en-IN")}` : "n/a");
const n = (v: unknown) => (typeof v === "number" ? Math.round(v).toLocaleString("en-IN") : String(v ?? "n/a"));

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

export function parseDates(q: string): string[] {
  const out: string[] = [];
  for (const m of q.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) out.push(m[0]);
  for (const m of q.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi)) out.push(`2025-${MONTHS[m[2].toLowerCase().slice(0, 3)]}-${m[1].padStart(2, "0")}`);
  for (const m of q.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi)) out.push(`2025-${MONTHS[m[1].toLowerCase().slice(0, 3)]}-${m[2].padStart(2, "0")}`);
  return [...new Set(out)];
}

function findCampaigns(ds: Dataset, q: string): string[] {
  const s = q.toLowerCase();
  const hits: { id: string; pos: number }[] = [];
  const aliases: Record<string, string[]> = {
    C01: ["ambassador"], C02: ["paid social", "paid", "social ads", "instagram ads", "meta ads"], C03: ["creator", "influencer"],
    C04: ["college partner", "college", "partnership"], C05: ["referral", "refer"], C06: ["organic", "seo", "search"], C07: ["community"],
  };
  for (const c of ds.campaigns) {
    const keys = [c.name.toLowerCase(), c.id.toLowerCase(), ...(aliases[c.id] ?? [])];
    for (const k of keys) {
      const re = new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
      const m = re.exec(s);
      if (m) { hits.push({ id: c.id, pos: m.index }); break; }
    }
  }
  if (/walk[- ]?in|unattributed/.test(s)) hits.push({ id: "UNATTRIBUTED", pos: s.search(/walk|unattrib/) });
  return hits.sort((a, b) => a.pos - b.pos).map((h) => h.id);
}

const METRICS: [RegExp, string, string][] = [
  [/cost per (verified )?(visitor|attendee)|cpv|cost\/visitor|cost per head/, "effectiveCostPerVisitor", "cost per visitor"],
  [/cost per reg|cpr|cost per sign/, "costPerRegistration", "cost per registration"],
  [/show[- ]?(up)?[- ]?rate|attendance rate|no[- ]?show|turn ?out/, "showRate", "show-up rate"],
  [/opt[- ]?out|unsubscrib|fatigue/, "optOutRate", "opt-out rate"],
  [/registration rate|conversion|convert/, "identifiedToRegistered", "registration rate"],
  [/visitor|attendee|footfall|attend/, "visitors", "verified visitors"],
  [/registration|sign[- ]?up|registered/, "registered", "registrations"],
  [/spend|spent|cost|budget/, "spend", "spend"],
];
const metricOf = (q: string) => METRICS.find(([re]) => re.test(q));

const OUT_OF_SCOPE: [RegExp, string, string][] = [
  [/\b(age|gender|demograph|male|female|year of study|which college|college names?|course|city of|hometown|location of)\b/, "demographics (age, gender, college name, course, home location)", "I can break attendance down by campaign/channel, person type, and first-touch source instead."],
  [/\b(revenue|ticket price|ticket sales|profit|roas|roi)\b/, "ticket revenue or prices (no monetary inflow is recorded; the event appears free)", "I can give cost per registration and cost per verified visitor by campaign, which is the efficiency measure the data supports."],
  [/\bsponsor/, "sponsorship deals or sponsor cash (that is the Challenge B dataset, not loaded in this attendee track)", "I can show which attendee campaigns performed best, which is what sponsor activations were linked to."],
  [/\b(nps|satisf|feedback|survey|rating|enjoy|liked)\b/, "satisfaction, NPS or survey feedback", "Closest available signal: re-entry (people admitted more than once) and cancellations."],
  [/\b(weather|rain|competitor|exam|holiday|ipl)\b/, "external context (weather, competitor events, exam calendars)", "I can show the daily registration trend so you can line it up against those dates yourself."],
  [/\b(creative|ad set|adset|a\/b|ab test|headline|thumbnail|which post)\b/, "creative-level or A/B test data (only campaign-day aggregates exist)", "I can compare campaigns and their weekly trends."],
  [/\b(which stage|which session|performer|artist|headliner|band|food stall)\b/, "on-site activity (which stage, session or stall people visited)", "I only have admission check-ins (time, day, scanner/manual)."],
];

export function runLocalAnalyst(q: string, ds: Dataset, exec: Exec, ctx: LocalContext): { text: string; tools: ToolTrace[]; proposalIds: string[]; ctx: LocalContext } {
  const tools: ToolTrace[] = [];
  const proposalIds: string[] = [];
  const call = (name: string, input: Record<string, unknown> = {}) => {
    const r = exec(name, input);
    tools.push({ name, input, summary: r.summary });
    if (r.proposalId) proposalIds.push(r.proposalId);
    return r;
  };
  const s = q.toLowerCase().trim();
  const dates = parseDates(q);
  const asOf = dates[0];
  let camps = findCampaigns(ds, q);
  const followUp = /^(and|what about|how about|same for|also|ok,? |now )|\b(it|that one|this one|them|those)\b/.test(s) || s.length < 25;
  if (!camps.length && followUp && ctx.lastCampaigns.length && !/\b(all|overall|total|every)\b/.test(s)) camps = ctx.lastCampaigns;
  const metric = metricOf(s);
  const next: LocalContext = { ...ctx, lastCampaigns: camps.length ? camps : ctx.lastCampaigns, lastMetric: metric?.[1] ?? ctx.lastMetric };
  const done = (text: string, intent: string) => ({ text, tools, proposalIds, ctx: { ...next, lastIntent: intent } });

  // 0. Help
  if (/^(hi|hello|hey|help|what can you do)/.test(s)) {
    return done("I'm the Growth Analyst (offline mode — deterministic engine over your live data). Try:\n- *Are we on track for the visitor target?*\n- *Which campaigns should we scale or stop?*\n- *Where is the biggest funnel bottleneck?*\n- *Compare Paid Social and Student Referrals*\n- *What if we move ₹20,000 from Creator Partners to College Partnerships?*\n- *Create a task to fix Paid Social show-up*\n- *How did registrations change between 1 March and 1 April?*", "help");
  }

  // 1. Out-of-scope → honest refusal with the nearest answerable question
  for (const [re, what, alt] of OUT_OF_SCOPE) {
    if (re.test(s)) {
      call("get_data_dictionary");
      return done(`**The data can't answer that.** This dataset has no ${what}.\n\n${alt}\n\n_Checked: data dictionary (fields available vs. not available)._`, "oos");
    }
  }

  // 2. Calculation
  const expr = s.replace(/^(calculate|compute|what is|what's|whats)\s*/, "").replace(/[?=]/g, "").trim();
  if (/^[\d\s.,₹+\-*/^()%]+$/.test(expr) && /\d\s*[+\-*/^]\s*[\d(]/.test(expr)) {
    const r = call("calculate", { expression: expr });
    const d = r.data as { result?: number; error?: string };
    return done(r.ok ? `**${expr} = ${d.result?.toLocaleString("en-IN")}**` : `I couldn't evaluate that: ${d.error}`, "calc");
  }

  // 3. Execution: create task
  if (/\b(create|add|make|log|open|assign)\b.*\b(task|action item|todo|to-do|ticket)\b|\bremind\b/.test(s)) {
    const cid = camps[0] && camps[0] !== "UNATTRIBUTED" ? camps[0] : undefined;
    let title = q.replace(/^.*?\b(task|action item|todo|to-do|ticket)\b\s*(to|for|:)?\s*/i, "").trim();
    let rationale = "Requested by user in chat.";
    if (cid) {
      const rec = call("get_recommendations", { as_of: asOf });
      const dec = (rec.data as { decisions: { campaignId: string; verdict: string; suggestedTask: { title: string }; reasons: string[] }[] }).decisions.find((d) => d.campaignId === cid);
      if (dec) {
        if (title.length < 8) title = dec.suggestedTask.title;
        rationale = `Decision engine verdict for this campaign: ${dec.verdict}. ${dec.reasons.slice(0, 2).join(" ")}`;
      }
    }
    title = title.replace(/[,;]?\s*\b(p[012]|urgent|asap|critical|low priority|by tomorrow|next week|tomorrow)\b\.?/gi, "").replace(/^for\s+/i, "").trim();
    const cname = cid ? ds.campaigns.find((c) => c.id === cid)?.name : undefined;
    if (cname && title.toLowerCase().startsWith(cname.toLowerCase())) {
      const rest = title.slice(cname.length).replace(/^\s*(campaign)?\s*(to|:|-)?\s*/i, "");
      title = rest.length > 3 ? `${rest} (${cname})` : title;
    }
    if (title.length < 4) title = "Follow up on growth analysis";
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const due = /tomorrow/.test(s) ? 1 : /next week/.test(s) ? 7 : 5;
    const dueDate = new Date(Date.parse(`${asOf ?? "2025-04-20"}T12:00:00Z`) + due * 86400000).toISOString().slice(0, 10);
    const prio = /urgent|p0|asap|critical/.test(s) ? "P0" : /low|p2/.test(s) ? "P2" : "P1";
    call("propose_task", { title, campaign: cid, priority: prio, rationale, due_date: dates[1] ?? undefined });
    void dueDate;
    return done(`I've drafted this task — **review the card below and click Confirm** to add it to the board (nothing is created until you confirm).\n\n**Why:** ${rationale}`, "task");
  }

  // 4. Execution: change campaign status / budget
  const statusWord = /\b(pause|stop|kill|scale|resume|activate|test)\b/.exec(s)?.[1];
  const budgetMatch = /(?:budget|allocation).*?(?:to|=|of)\s*₹?\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|l)?/i.exec(q);
  if (camps[0] && camps[0] !== "UNATTRIBUTED" && (budgetMatch || (statusWord && /\b(campaign|it|this|now|please|should we)\b|^(pause|stop|scale|resume)/.test(s) && !/\bwhich\b|\bshould we\b/.test(s)))) {
    const status = statusWord ? ({ pause: "paused", stop: "stopped", kill: "stopped", scale: "scaling", resume: "active", activate: "active", test: "testing" } as Record<string, string>)[statusWord] : undefined;
    let budget: number | undefined;
    if (budgetMatch) {
      budget = parseFloat(budgetMatch[1].replace(/,/g, ""));
      if (budgetMatch[2]?.toLowerCase() === "k") budget *= 1000;
      if (budgetMatch[2] && /l/i.test(budgetMatch[2])) budget *= 100000;
    }
    const m = call("get_campaign_metrics", { campaign: camps[0], as_of: asOf });
    const row = (m.data as { campaigns: Record<string, unknown>[] }).campaigns[0];
    const rationale = `${row.name}: cost/visitor ${inr(row.effective_cost_per_visitor_inr)}, show-up ${row.show_up_rate_of_registered ?? "n/a"}, spend ${inr(row.spend_inr)}.`;
    call("propose_campaign_update", { campaign: camps[0], status, planned_budget: budget, rationale });
    return done(`Drafted a change for **${row.name}**${status ? ` → status **${status}**` : ""}${budget !== undefined ? ` → planned budget **${inr(budget)}**` : ""}. **Confirm the card below** to apply it; analytics and the decision board update immediately.\n\nEvidence: ${rationale}`, "campaign-change");
  }

  // 5. Reallocation what-if
  const amt = /₹?\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|l)?\b/i.exec(q.replace(/20\d{2}-\d{2}-\d{2}/g, ""));
  if (/\b(move|shift|reallocat|transfer|what if)\b/.test(s) && camps.length >= 2 && amt) {
    let amount = parseFloat(amt[1].replace(/,/g, ""));
    if (amt[2]?.toLowerCase() === "k") amount *= 1000;
    if (amt[2] && /l/i.test(amt[2])) amount *= 100000;
    const r = call("simulate_reallocation", { from_campaign: camps[0], to_campaign: camps[1], amount_inr: amount, as_of: asOf });
    const d = r.data as Record<string, unknown> & { assumptions?: string[]; error?: string };
    if (!r.ok) return done(`I can't simulate that: ${d.error}`, "realloc");
    return done(`**Moving ${inr(d.amountMoved)} from ${d.from} to ${d.to}: net ${Number(d.netVisitors) >= 0 ? "+" : ""}${d.netVisitors} visitors** (−${d.visitorsLost} from ${d.from}, +${d.visitorsGained} to ${d.to}).\n\n- ${d.from} average cost/visitor: ${inr(d.fromCostPerVisitor)}\n- ${d.to} marginal cost/visitor after scaling: ${inr(d.toMarginalCostPerVisitor)}\n\n**Assumptions (not evidence):**\n${(d.assumptions ?? []).map((a) => `- ${a}`).join("\n")}`, "realloc");
  }

  // 6. Change between two dates
  if (dates.length >= 2 && /\b(change|between|from|since|grew|drop|differ|moved)\b/.test(s)) {
    const r = call("compare_periods", { from_date: dates[0], to_date: dates[1], campaign: camps[0] });
    const d = r.data as { from: string; to: string; totals: Record<string, number>; target_changed: { from: string; to: string } | null; by_campaign: Record<string, number | string>[] };
    const top = d.by_campaign.slice(0, 3).map((c) => `- ${c.campaign}: +${c.registered_delta} registrations, +${c.cancelled_delta} cancellations, ${inr(c.spend_delta)} spend`).join("\n");
    return done(`**${d.from} → ${d.to}:** +${n(d.totals.registered_delta)} registrations, +${n(d.totals.confirmed_delta)} net confirmed, +${n(d.totals.cancelled_delta)} cancellations, +${n(d.totals.visitors_delta)} visitors, ${inr(d.totals.spend_delta)} spend.\n\n**Biggest contributors:**\n${top}${d.target_changed ? `\n\nNote: the target changed in this window (${d.target_changed.from} → ${d.target_changed.to}).` : ""}`, "compare-periods");
  }

  // 7. Recommendations / prioritisation
  if (/\b(recommend|should we|what should|prioriti|double down|scale|cut|stop|kill|reallocat|where to invest|allocate|next step|what to do)\b/.test(s) || (/why/.test(s) && ctx.lastIntent === "recs" && !camps.length)) {
    const r = call("get_recommendations", { as_of: asOf });
    const d = r.data as { as_of: string; basis: string; blended_cost_per_visitor_inr: number; remaining_budget_inr: number; decisions: { campaign: string; campaignId: string; verdict: string; score: number; costRatio: number | null; reasons: string[]; action: string; reallocation: number }[] };
    let list = d.decisions;
    if (camps.length) list = list.filter((x) => camps.includes(x.campaignId));
    const lines = list.map((x) => `- **${x.verdict}** · ${x.campaign} (score ${x.score}${x.costRatio !== null ? `, ${x.costRatio}× blended cost` : ""}) — ${x.action}${x.reallocation ? ` Suggested shift: ${x.reallocation > 0 ? "+" : ""}${inr(x.reallocation)}.` : ""}`);
    const detail = list.length === 1 ? `\n\n**Evidence:**\n${list[0].reasons.map((x) => `- ${x}`).join("\n")}` : "";
    next.lastCampaigns = list.map((x) => x.campaignId).slice(0, 3);
    return done(`**Decision engine @ ${d.as_of}** (basis: ${d.basis}; blended cost/visitor ${inr(d.blended_cost_per_visitor_inr)}; remaining budget ${inr(d.remaining_budget_inr)}):\n\n${lines.join("\n")}${detail}\n\nSay *"create a task for <campaign>"* to turn any of these into a tracked action.`, "recs");
  }

  // 8. Funnel / bottleneck
  if (/\b(funnel|bottleneck|drop[- ]?off|leak|losing|where.*lose|stuck|stage)\b/.test(s)) {
    const r = call("get_funnel", { as_of: asOf, campaign: camps[0] });
    const d = r.data as { stages: { stage: string; value: number; conversion_from_previous: string | null; kind?: string }[]; largest_identified_drop?: string; campaign?: string; note?: string };
    const m = call("get_campaign_metrics", { as_of: asOf, sort_by: "showRate" });
    const rows = (m.data as { campaigns: Record<string, unknown>[] }).campaigns.filter((c) => c.id !== "UNATTRIBUTED" && c.show_up_rate_of_registered);
    const worst = rows.slice(-2).map((c) => `${c.name} ${c.show_up_rate_of_registered}`).join(", ");
    return done(`**Funnel${d.campaign ? ` — ${d.campaign}` : ""}:**\n\n| Stage | People/events | From previous |\n|---|---:|---:|\n${d.stages.map((x) => `| ${x.stage} | ${n(x.value)} | ${x.conversion_from_previous ?? "—"} |`).join("\n")}\n\n${d.largest_identified_drop ? `**Biggest identified drop:** ${d.largest_identified_drop}. ` : ""}${worst ? `Lowest show-up campaigns: ${worst}.` : ""}\n\n_Impressions/clicks/sessions are anonymous events; conversion is not computed across the anonymous → identified boundary._`, "funnel");
  }

  // 9. Compare campaigns
  if ((/\b(compare|vs|versus|against|better than)\b/.test(s) && camps.length >= 2) || (camps.length >= 2 && !metric)) {
    const r = call("get_campaign_metrics", { as_of: asOf });
    const rows = (r.data as { campaigns: Record<string, unknown>[] }).campaigns.filter((c) => camps.includes(String(c.id)));
    const fields: [string, (c: Record<string, unknown>) => string][] = [
      ["Spend", (c) => inr(c.spend_inr)], ["Registered", (c) => n(c.registered)], ["Verified visitors", (c) => n(c.verified_visitors)],
      ["Registration rate", (c) => String(c.registration_rate ?? "n/a")], ["Show-up rate", (c) => String(c.show_up_rate_of_registered ?? "n/a")],
      ["Cost / registration", (c) => inr(c.cost_per_registration_inr)], ["Cost / visitor", (c) => inr(c.effective_cost_per_visitor_inr)], ["Opt-out rate", (c) => String(c.opt_out_rate ?? "n/a")],
    ];
    const table = `| Metric | ${rows.map((c) => c.name).join(" | ")} |\n|---|${rows.map(() => "---:").join("|")}|\n${fields.map(([l, f]) => `| ${l} | ${rows.map(f).join(" | ")} |`).join("\n")}`;
    const best = [...rows].sort((a, b) => Number(a.effective_cost_per_visitor_inr ?? 1e9) - Number(b.effective_cost_per_visitor_inr ?? 1e9))[0];
    return done(`${table}\n\n**${best.name}** is the more efficient channel on cost per visitor. Evidence is from recorded acquisition source (not causal lift).`, "compare");
  }

  // 10. Trend
  if (/\b(trend|over time|weekly|daily|per week|per day|week by week|pace|momentum|run[- ]?rate)\b/.test(s)) {
    const metricMap: [RegExp, string][] = [[/spend|cost|budget/, "spend"], [/cancel/, "cancellations"], [/visitor|attend|check/, "visitors"], [/identified|lead/, "identified_people"], [/click/, "clicks"], [/impression/, "impressions"], [/opt/, "opt_outs"], [/session/, "sessions"]];
    const mm = metricMap.find(([re]) => re.test(s))?.[1] ?? "registrations";
    const r = call("get_trend", { metric: mm, granularity: /daily|per day/.test(s) ? "day" : "week", campaign: camps[0], to: asOf });
    const d = r.data as { points: { date: string; value: number; cumulative: number }[] };
    const pts = d.points.filter((p) => p.value !== 0 || p.cumulative !== 0);
    const peak = [...pts].sort((a, b) => b.value - a.value)[0];
    const last = pts.slice(-3);
    return done(`**${mm.replace("_", " ")} by ${/daily|per day/.test(s) ? "day" : "week"}${camps[0] ? ` — ${resolveCampaign(ds, camps[0])?.name}` : ""}:**\n\n${pts.slice(-14).map((p) => `- ${p.date}: ${n(p.value)} (cum. ${n(p.cumulative)})`).join("\n")}\n\nPeak: **${peak?.date}** with ${n(peak?.value)}. Latest periods: ${last.map((p) => n(p.value)).join(" → ")}.`, "trend");
  }

  // 11. Tasks
  if (/\b(task|overdue|to-?do|action items?|board|who owns|assigned)\b/.test(s)) {
    const r = call("list_tasks", { campaign: camps[0], status: /done|completed/.test(s) ? "done" : undefined });
    const d = r.data as { tasks: { id: string; title: string; owner: string; due: string; status: string; priority: string; overdue: boolean }[] };
    const open = d.tasks.filter((t) => t.status !== "done" || /done|completed/.test(s));
    const overdue = open.filter((t) => t.overdue);
    return done(`**${open.length} ${/done|completed/.test(s) ? "completed" : "open"} task(s)**${overdue.length ? `, ${overdue.length} overdue` : ""}:\n\n${open.slice(0, 12).map((t) => `- [${t.priority}] ${t.title} — ${t.owner}, due ${t.due} (${t.status}${t.overdue ? ", **overdue**" : ""})`).join("\n")}`, "tasks");
  }

  // 12. Data quality
  if (/\b(duplicate|quality|reliab|trust|clean|dedup|manual|walk[- ]?in|internal|staff|test record|denied|pending)\b/.test(s)) {
    const r = call("get_data_quality", { as_of: asOf });
    const d = r.data as { importReport: { duplicatesRemoved: Record<string, number> }; personTypes: Record<string, number>; checkinResults: Record<string, number>; peopleWithMultipleAdmissions: number; nonExternalAdmissionsExcluded: number; manualCheckins: number; caveats: string[] };
    const dup = Object.entries(d.importReport.duplicatesRemoved).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(", ");
    return done(`**Data quality:**\n- Import duplicates removed: ${dup || "none"}\n- Person types: ${Object.entries(d.personTypes).map(([k, v]) => `${k} ${v}`).join(", ")} (only external count toward targets)\n- Check-in results: ${Object.entries(d.checkinResults).map(([k, v]) => `${k} ${v}`).join(", ")}\n- ${d.nonExternalAdmissionsExcluded} admitted internal/staff/test admissions excluded; ${d.peopleWithMultipleAdmissions} people admitted more than once (counted once); ${d.manualCheckins} manual check-ins\n\n**Caveats:**\n${d.caveats.map((c) => `- ${c}`).join("\n")}`, "quality");
  }

  // 13. Single-campaign deep dive or "why" follow-up
  if (camps.length === 1 || (/\bwhy\b/.test(s) && next.lastCampaigns.length)) {
    const id = camps[0] ?? next.lastCampaigns[0];
    const r = call("get_campaign_metrics", { campaign: id, as_of: asOf });
    if (!r.ok) return done(`I couldn't find that campaign. Available: ${ds.campaigns.map((c) => c.name).join(", ")}.`, "campaign");
    const c = (r.data as { campaigns: Record<string, unknown>[]; blended_cost_per_attributed_visitor_inr: number }).campaigns[0];
    const blended = (r.data as { blended_cost_per_attributed_visitor_inr: number }).blended_cost_per_attributed_visitor_inr;
    const rec = id !== "UNATTRIBUTED" ? call("get_recommendations", { as_of: asOf }) : null;
    const dec = rec ? (rec.data as { decisions: { campaignId: string; verdict: string; action: string; reasons: string[] }[] }).decisions.find((x) => x.campaignId === id) : null;
    const focus = metric ? `\n\n**${metric[2]}:** ${metric[1] === "effectiveCostPerVisitor" ? inr(c.effective_cost_per_visitor_inr) : metric[1] === "costPerRegistration" ? inr(c.cost_per_registration_inr) : metric[1] === "showRate" ? c.show_up_rate_of_registered : metric[1] === "optOutRate" ? c.opt_out_rate : metric[1] === "identifiedToRegistered" ? c.registration_rate : metric[1] === "visitors" ? n(c.verified_visitors) : metric[1] === "registered" ? n(c.registered) : inr(c.spend_inr)}` : "";
    return done(`**${c.name}** (${c.channel}, owner ${c.owner}, status ${c.status})${focus}\n\n- Spend ${inr(c.spend_inr)} of planned ${inr(c.planned_budget_inr)} (${c.budget_utilisation ?? "n/a"})\n- ${n(c.identified_people)} identified → ${n(c.registered)} registered (${c.registration_rate}) → ${n(c.confirmed)} confirmed → **${n(c.verified_visitors)} verified visitors** (show-up ${c.show_up_rate_of_registered ?? "n/a — event not yet held"})\n- Cost per registration ${inr(c.cost_per_registration_inr)}; cost per visitor ${inr(c.effective_cost_per_visitor_inr)} vs blended ${inr(blended)}\n- Cancellations ${n(c.cancelled)} (${c.cancellation_rate}); opt-outs ${n(c.opt_outs)} (${c.opt_out_rate})${dec ? `\n\n**Verdict: ${dec.verdict}** — ${dec.action}` : ""}`, "campaign");
  }

  // 14. Best / worst ranking by metric
  if (/\b(best|worst|top|bottom|highest|lowest|most|least|underperform|outperform|efficient|rank)\b/.test(s)) {
    const key = metric?.[1] ?? "effectiveCostPerVisitor";
    const label = metric?.[2] ?? "cost per visitor";
    const r = call("get_campaign_metrics", { as_of: asOf, sort_by: key });
    const rows = (r.data as { campaigns: Record<string, unknown>[] }).campaigns.filter((c) => c.id !== "UNATTRIBUTED");
    const field: Record<string, string> = { effectiveCostPerVisitor: "effective_cost_per_visitor_inr", costPerRegistration: "cost_per_registration_inr", showRate: "show_up_rate_of_registered", optOutRate: "opt_out_rate", identifiedToRegistered: "registration_rate", visitors: "verified_visitors", registered: "registered", spend: "spend_inr" };
    const lowerIsBetter = ["effectiveCostPerVisitor", "costPerRegistration", "optOutRate", "spend"].includes(key);
    const ordered = rows.filter((c) => c[field[key]] !== null); // descending by value
    const goodFirst = lowerIsBetter ? [...ordered].reverse() : ordered;
    let list: Record<string, unknown>[];
    let wantsWorst = false;
    if (/\b(lowest|least)\b/.test(s)) list = [...ordered].reverse();
    else if (/\b(highest|most)\b/.test(s)) list = ordered;
    else {
      wantsWorst = /worst|bottom|underperform/.test(s);
      list = wantsWorst ? [...goodFirst].reverse() : goodFirst;
    }
    next.lastCampaigns = list.slice(0, 2).map((c) => String(c.id));
    const fmt = (c: Record<string, unknown>) => (String(field[key]).endsWith("inr") ? inr(c[field[key]]) : typeof c[field[key]] === "number" ? n(c[field[key]]) : String(c[field[key]]));
    return done(`**Campaigns ranked by ${label}** (${/lowest|least/.test(s) ? "lowest first" : /highest|most/.test(s) ? "highest first" : wantsWorst ? "worst first" : "best first"}):\n\n${list.map((c, i) => `${i + 1}. ${c.name} — ${fmt(c)}${key !== "visitors" ? ` · ${n(c.verified_visitors)} visitors` : ""}`).join("\n")}\n\nAsk *"why?"* or *"what should we do about ${list[0].name}?"* to drill in.`, "rank");
  }

  // 15. Overview / targets / budget (default for "how are we doing")
  if (/\b(target|goal|on track|overview|summary|status|how are we|how did we|budget|spend|spent|projection|forecast|kpi|visitors?|registrations?|attend)\b/.test(s)) {
    const r = call("get_overview", { as_of: asOf });
    const d = r.data as { as_of: string; phase: string; days_to_event: number; active_target: { label: string; unique_visitors_goal: number; registration_goal: number; identified_people_goal: number; budget_inr: number } | null; actuals: { identified_external_people: number; registered_people: number; status_now: { confirmed: number; cancelled: number }; verified_unique_visitors: number; of_which_walk_in_unattributed: number; spend_inr: number }; attainment_vs_target: Record<string, string | null>; budget: { remaining_inr: number }; projection: { visitors: number; visitorsLow: number; visitorsHigh: number; isActual: boolean; method: string }; blended_cost_per_attributed_visitor_inr: number };
    const t = d.active_target;
    const visitorsLine = d.projection.isActual
      ? `**${n(d.actuals.verified_unique_visitors)} verified unique visitors** vs goal ${n(t?.unique_visitors_goal)} (${d.attainment_vs_target.visitors}) — ${d.actuals.verified_unique_visitors >= (t?.unique_visitors_goal ?? 0) ? "target met" : `short by ${n((t?.unique_visitors_goal ?? 0) - d.actuals.verified_unique_visitors)}`}.`
      : `**Projected ${n(d.projection.visitors)} visitors** (range ${n(d.projection.visitorsLow)}–${n(d.projection.visitorsHigh)}) vs goal ${n(t?.unique_visitors_goal)} (${d.attainment_vs_target.visitors}). ${d.days_to_event > 0 ? `${d.days_to_event} days to event.` : ""}`;
    return done(`**As of ${d.as_of}** (${d.phase}; target version: ${t?.label ?? "none"})\n\n${visitorsLine}\n\n- Identified people: ${n(d.actuals.identified_external_people)} / ${n(t?.identified_people_goal)} (${d.attainment_vs_target.identified})\n- Registered people: ${n(d.actuals.registered_people)} / ${n(t?.registration_goal)} (${d.attainment_vs_target.registrations}); confirmed now ${n(d.actuals.status_now.confirmed)}, cancelled ${n(d.actuals.status_now.cancelled)}\n- Spend: ${inr(d.actuals.spend_inr)} of ${inr(t?.budget_inr)} (${d.attainment_vs_target.budget_used}); remaining ${inr(d.budget.remaining_inr)}\n- Blended cost per attributed visitor: ${inr(d.blended_cost_per_attributed_visitor_inr)}${d.actuals.of_which_walk_in_unattributed ? `\n- ${n(d.actuals.of_which_walk_in_unattributed)} walk-in visitors have no campaign (cost unknown, not zero)` : ""}${d.projection.isActual ? "" : `\n\n_${d.projection.method}_`}`, "overview");
  }

  call("get_data_dictionary");
  return done(`I couldn't map that to the data I have. I can answer questions about targets, funnel stages, campaigns (spend, registrations, show-up, cost per visitor), trends, tasks, data quality, and what-if budget moves.\n\nIf you're asking about something outside the dataset (e.g. demographics, revenue, satisfaction), the data can't support it. Running in **offline mode** — add an \`ANTHROPIC_API_KEY\` to enable the Claude analyst for free-form questions.`, "unknown");
}
