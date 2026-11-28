"use client";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, HelpCircle, Sparkles, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { timeSeries, UNATTRIBUTED, type CampaignMetrics, type SeriesMetric, type Snapshot } from "@/lib/analytics/engine";
import { THRESHOLDS, type Decision } from "@/lib/analytics/decisions";
import { Badge, Card, Progress, TiltCard, VERDICT_HEX, VERDICT_TONE, cx, inr, num, pct } from "@/components/ui/primitives";
import { openCopilot } from "@/components/copilot/CopilotPanel";

const tooltipStyle = { background: "#0f1222", border: "1px solid #343b5c", borderRadius: 10, fontSize: 12, color: "#eceefa" };
const axis = { stroke: "#8a91b4", fontSize: 11 };

/* ---------------- KPI tiles ---------------- */
export function KpiGrid({ s }: { s: Snapshot }) {
  const t = s.target;
  const post = s.phase === "post-event";
  const tiles = [
    {
      label: post ? "Verified unique visitors" : "Projected visitors",
      value: num(post ? s.totals.visitors : s.projection.visitors),
      goal: t?.visitorsGoal, att: s.attainment.visitors, tone: "lime" as const,
      sub: post ? `${num(s.totals.walkInVisitors)} walk-ins · ${num(s.totals.registeredVisitors)} registered` : `range ${num(s.projection.visitorsLow)}–${num(s.projection.visitorsHigh)} · assumption-based`,
    },
    { label: "Registered people", value: num(s.totals.registered), goal: t?.registrationGoal, att: s.attainment.registered, tone: "violet" as const, sub: `${num(s.totals.confirmed)} confirmed · ${num(s.totals.cancelled)} cancelled · ${num(s.totals.waitlisted)} waitlisted` },
    { label: "Identified people", value: num(s.totals.identified), goal: t?.identifiedPeopleGoal, att: s.attainment.identified, tone: "cyan" as const, sub: `${num(s.totals.optOuts)} opted out` },
    { label: "Marketing spend", value: inr(s.totals.spend), goal: t?.budgetInr, att: s.attainment.budget, tone: "amber" as const, sub: `${inr(s.budget.remaining)} remaining · ${inr(s.blendedCostPerVisitor)} per ${post ? "" : "expected "}visitor`, money: true },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((k, i) => (
        <motion.div key={k.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
          <TiltCard className="p-4" intensity={6}>
            <div className="text-xs text-ink-400">{k.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <div className="tabular text-3xl font-semibold tracking-tight text-white">{k.value}</div>
              {k.goal !== undefined && <div className="tabular text-xs text-ink-400">/ {k.money ? inr(k.goal) : num(k.goal)}</div>}
            </div>
            <Progress value={k.att} tone={k.tone} className="mt-3" />
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="text-ink-400">{k.sub}</span>
              <span className={cx("tabular font-medium", (k.att ?? 0) >= 1 ? (k.money ? "text-amber-300" : "text-emerald-300") : "text-ink-200")}>{pct(k.att, 0)}</span>
            </div>
          </TiltCard>
        </motion.div>
      ))}
    </div>
  );
}

/* ---------------- Funnel ---------------- */
export function FunnelPanel({ s }: { s: Snapshot }) {
  const stages = s.funnel;
  const identified = stages.filter((f) => f.kind === "identified");
  const max = Math.max(...identified.map((f) => f.value), 1);
  const worst = identified.filter((f) => f.conversionFromPrev !== null).sort((a, b) => (a.conversionFromPrev ?? 1) - (b.conversionFromPrev ?? 1))[0];
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-white">Growth funnel</div>
          <div className="text-xs text-ink-400">Identified, distinct external people · anonymous platform events shown separately</div>
        </div>
        {worst && <Badge tone="rose"><AlertTriangle size={11} /> Biggest drop: {worst.label} ({pct(worst.conversionFromPrev, 0)})</Badge>}
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        {stages.filter((f) => f.kind === "anonymous").map((f) => (
          <div key={f.key} className="rounded-lg bg-ink-900/60 px-3 py-2 ring-1 ring-ink-700" title={f.note}>
            <div className="text-[10.5px] uppercase tracking-wider text-ink-400">{f.label}</div>
            <div className="tabular text-base font-semibold text-ink-100">{num(f.value)}</div>
            {f.conversionFromPrev !== null && <div className="text-[10.5px] text-ink-400">{pct(f.conversionFromPrev)} of prev.</div>}
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {identified.map((f, i) => (
          <div key={f.key} className="grid grid-cols-[130px_1fr_80px] items-center gap-3 text-sm">
            <div className="text-ink-300">{f.label}</div>
            <div className="relative h-7 overflow-hidden rounded-md bg-ink-900/70">
              <motion.div
                initial={{ width: 0 }} animate={{ width: `${(f.value / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.08 }}
                className="absolute inset-y-0 left-0 rounded-md"
                style={{ background: `linear-gradient(90deg, ${["#8b5cf6", "#6366f1", "#3b82f6", "#06b6d4", "#84cc16"][i]}, ${["#a78bfa", "#818cf8", "#60a5fa", "#22d3ee", "#a3e635"][i]})`, boxShadow: f === worst ? "0 0 0 1px #fb7185 inset" : undefined }}
              />
              <span className="tabular absolute inset-y-0 left-2 flex items-center text-xs font-semibold text-white drop-shadow">{num(f.value)}</span>
            </div>
            <div className={cx("tabular text-right text-xs", f === worst ? "text-rose-300" : "text-ink-400")}>{f.conversionFromPrev === null ? "—" : pct(f.conversionFromPrev)}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-ink-400">Conversion is not computed across the anonymous → identified boundary (sessions are not people). Confirmed = latest status at the snapshot date.</p>
    </Card>
  );
}

/* ---------------- Campaign table ---------------- */
const COLS: { key: keyof CampaignMetrics; label: string; fmt: (v: number | null) => string; good?: "low" | "high" }[] = [
  { key: "spend", label: "Spend", fmt: (v) => inr(v) },
  { key: "identified", label: "Identified", fmt: num },
  { key: "registered", label: "Registered", fmt: num },
  { key: "identifiedToRegistered", label: "Reg. rate", fmt: (v) => pct(v, 0), good: "high" },
  { key: "confirmed", label: "Confirmed", fmt: num },
  { key: "visitors", label: "Visitors", fmt: num },
  { key: "showRate", label: "Show-up", fmt: (v) => pct(v, 0), good: "high" },
  { key: "costPerRegistration", label: "₹ / reg", fmt: (v) => inr(v), good: "low" },
  { key: "effectiveCostPerVisitor", label: "₹ / visitor", fmt: (v) => inr(v), good: "low" },
  { key: "optOutRate", label: "Opt-out", fmt: (v) => pct(v), good: "low" },
];

export function CampaignTable({ s, decisions }: { s: Snapshot; decisions: Decision[] }) {
  const [sort, setSort] = useState<keyof CampaignMetrics>("effectiveCostPerVisitor");
  const [dir, setDir] = useState<1 | -1>(1);
  const rows = useMemo(() => {
    const r = s.campaigns.filter((c) => c.id !== UNATTRIBUTED);
    return [...r].sort((a, b) => dir * ((Number(a[sort] ?? Infinity) || 0) - (Number(b[sort] ?? Infinity) || 0)));
  }, [s, sort, dir]);
  const un = s.campaigns.find((c) => c.id === UNATTRIBUTED);
  const range = (k: keyof CampaignMetrics) => {
    const v = rows.map((r) => Number(r[k])).filter((x) => Number.isFinite(x));
    return [Math.min(...v), Math.max(...v)];
  };
  const heat = (c: CampaignMetrics, col: (typeof COLS)[number]) => {
    if (!col.good) return undefined;
    const v = Number(c[col.key]);
    if (!Number.isFinite(v)) return undefined;
    const [lo, hi] = range(col.key);
    if (hi === lo) return undefined;
    let t = (v - lo) / (hi - lo);
    if (col.good === "low") t = 1 - t;
    return t > 0.66 ? "text-emerald-300" : t < 0.33 ? "text-rose-300" : "text-ink-200";
  };
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4">
        <div>
          <div className="text-sm font-semibold text-white">Campaign scorecard</div>
          <div className="text-xs text-ink-400">Attribution = recorded acquisition source. Click a header to sort. Green/red = best/worst third.</div>
        </div>
      </div>
      <div className="overflow-x-auto px-2 pb-3 pt-2">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-ink-400">
              <th className="px-3 py-2">Campaign</th>
              <th className="px-3 py-2">Verdict</th>
              {COLS.map((c) => (
                <th key={c.key} className="cursor-pointer px-3 py-2 text-right hover:text-white" onClick={() => { if (sort === c.key) setDir((d) => (d === 1 ? -1 : 1)); else { setSort(c.key); setDir(c.good === "high" ? -1 : 1); } }}>
                  {c.label}{sort === c.key ? (dir === 1 ? " ↑" : " ↓") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const d = decisions.find((x) => x.campaignId === c.id);
              return (
                <tr key={c.id} className="border-t border-ink-800 hover:bg-ink-800/40">
                  <td className="px-3 py-2">
                    <div className="font-medium text-white">{c.name}</div>
                    <div className="text-[11px] text-ink-400">{c.channel} · {c.owner} · {c.status}</div>
                  </td>
                  <td className="px-3 py-2">{d ? <Badge tone={VERDICT_TONE[d.verdict]}>{d.verdict}</Badge> : <Badge>—</Badge>}</td>
                  {COLS.map((col) => (
                    <td key={col.key} className={cx("tabular px-3 py-2 text-right", heat(c, col) ?? "text-ink-200")}>{col.fmt(c[col.key] as number | null)}</td>
                  ))}
                </tr>
              );
            })}
            {un && un.visitors > 0 && (
              <tr className="border-t border-ink-800 text-ink-400">
                <td className="px-3 py-2"><div className="font-medium">Unattributed / walk-in</div><div className="text-[11px]">no campaign · cost unknown (not zero)</div></td>
                <td className="px-3 py-2"><Badge>n/a</Badge></td>
                {COLS.map((col) => <td key={col.key} className="tabular px-3 py-2 text-right">{col.key === "visitors" ? num(un.visitors) : "—"}</td>)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ---------------- Trend ---------------- */
const TREND_METRICS: { key: SeriesMetric; label: string; color: string }[] = [
  { key: "registrations", label: "Registrations", color: "#a78bfa" },
  { key: "identified_people", label: "Identified people", color: "#22d3ee" },
  { key: "spend", label: "Spend (₹)", color: "#fbbf24" },
  { key: "cancellations", label: "Cancellations", color: "#fb7185" },
  { key: "clicks", label: "Clicks", color: "#60a5fa" },
  { key: "opt_outs", label: "Opt-outs", color: "#f472b6" },
  { key: "visitors", label: "Visitors", color: "#a3e635" },
];

export function TrendPanel({ campaignId }: { campaignId?: string }) {
  const { ds, snapshot } = useData();
  const asOf = useGrowthStore((st) => st.asOf);
  const [metric, setMetric] = useState<SeriesMetric>("registrations");
  const [cumulative, setCumulative] = useState(false);
  const data = useMemo(() => (ds ? timeSeries(ds, metric, { campaignId, to: asOf, granularity: "week" }) : []), [ds, metric, campaignId, asOf]);
  const m = TREND_METRICS.find((x) => x.key === metric)!;
  const t = snapshot?.target;
  const goalLine = cumulative && t ? (metric === "registrations" ? t.registrationGoal : metric === "identified_people" ? t.identifiedPeopleGoal : metric === "visitors" ? t.visitorsGoal : metric === "spend" ? t.budgetInr : undefined) : undefined;
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-white">Weekly trend</div>
          <div className="text-xs text-ink-400">Weeks starting Monday · up to the snapshot date</div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {TREND_METRICS.map((x) => (
            <button key={x.key} onClick={() => setMetric(x.key)} className={cx("rounded-md px-2 py-0.5 text-[11px] ring-1 cursor-pointer", metric === x.key ? "bg-ink-700 text-white ring-ink-600" : "text-ink-400 ring-transparent hover:text-white")}>{x.label}</button>
          ))}
          <button onClick={() => setCumulative((c) => !c)} className={cx("ml-1 rounded-md px-2 py-0.5 text-[11px] ring-1 cursor-pointer", cumulative ? "bg-violet/25 text-white ring-violet/50" : "text-ink-400 ring-ink-700")}>Cumulative</button>
        </div>
      </div>
      <div className="h-64">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
            <defs>
              <linearGradient id={`g-${metric}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={m.color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={m.color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#222842" vertical={false} />
            <XAxis dataKey="date" {...axis} tickFormatter={(d: string) => d.slice(5)} />
            <YAxis {...axis} width={48} tickFormatter={(v: number) => (metric === "spend" ? `${Math.round(v / 1000)}k` : String(v))} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [metric === "spend" ? inr(Number(v)) : num(Number(v)), m.label]} labelFormatter={(l) => `Week of ${l}`} />
            {goalLine && <ReferenceLine y={goalLine} stroke="#34d399" strokeDasharray="4 4" label={{ value: `Goal ${num(goalLine)}`, fill: "#34d399", fontSize: 11, position: "insideTopLeft" }} />}
            <Area type="monotone" dataKey={cumulative ? "cumulative" : "value"} stroke={m.color} strokeWidth={2} fill={`url(#g-${metric})`} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/* ---------------- Spend vs outcome share ---------------- */
export function ShareChart({ s }: { s: Snapshot }) {
  const post = s.phase !== "acquisition" && s.phase !== "pre-launch";
  const totalReg = s.campaigns.reduce((a, c) => a + (c.id === UNATTRIBUTED ? 0 : c.registered), 0);
  const data = s.campaigns.filter((c) => c.id !== UNATTRIBUTED).map((c) => ({
    name: c.name.replace(" Partnerships", " Partn.").replace("Campus ", ""),
    spend: +(c.spendShare * 100).toFixed(1),
    outcome: +((post ? c.visitors / Math.max(1, s.totals.registeredVisitors) : c.registered / Math.max(1, totalReg)) * 100).toFixed(1),
  }));
  return (
    <Card className="p-5">
      <div className="text-sm font-semibold text-white">Spend share vs {post ? "visitor" : "registration"} share</div>
      <div className="mb-2 text-xs text-ink-400">Bars where spend (amber) exceeds outcome (green) are buying results above the average price.</div>
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
            <CartesianGrid stroke="#222842" vertical={false} />
            <XAxis dataKey="name" {...axis} interval={0} angle={-20} textAnchor="end" height={50} />
            <YAxis {...axis} unit="%" />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="spend" name="Spend share" fill="#fbbf24" radius={[4, 4, 0, 0]} />
            <Bar dataKey="outcome" name={post ? "Visitor share" : "Registration share"} fill="#34d399" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/* ---------------- Status mix / cancellations by campaign ---------------- */
export function StatusChart({ s }: { s: Snapshot }) {
  const data = s.campaigns.filter((c) => c.id !== UNATTRIBUTED).map((c) => ({ name: c.name.split(" ")[0], confirmed: c.confirmed, cancelled: c.cancelled, waitlisted: c.waitlisted, interested: c.interested, show: c.showRate !== null ? +(c.showRate * 100).toFixed(1) : null }));
  return (
    <Card className="p-5">
      <div className="text-sm font-semibold text-white">Registration status mix{s.phase === "post-event" ? " & show-up rate" : ""}</div>
      <div className="mb-2 text-xs text-ink-400">Latest status at snapshot date. Show-up line = verified visitors ÷ registrations.</div>
      <div className="h-64">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
            <CartesianGrid stroke="#222842" vertical={false} />
            <XAxis dataKey="name" {...axis} />
            <YAxis yAxisId="l" {...axis} />
            <YAxis yAxisId="r" orientation="right" {...axis} unit="%" domain={[0, 100]} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar yAxisId="l" dataKey="confirmed" stackId="a" fill="#8b5cf6" />
            <Bar yAxisId="l" dataKey="interested" stackId="a" fill="#60a5fa" />
            <Bar yAxisId="l" dataKey="waitlisted" stackId="a" fill="#fbbf24" />
            <Bar yAxisId="l" dataKey="cancelled" stackId="a" fill="#fb7185" radius={[4, 4, 0, 0]} />
            {s.phase === "post-event" && <Line yAxisId="r" dataKey="show" name="show-up %" stroke="#a3e635" strokeWidth={2} dot={{ r: 3 }} />}
            {s.phase === "post-event" && <ReferenceLine yAxisId="r" y={THRESHOLDS.minShowRate * 100} stroke="#fb7185" strokeDasharray="4 4" />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/* ---------------- Auto-diagnosis ---------------- */
export function Diagnosis({ s, decisions }: { s: Snapshot; decisions: Decision[] }) {
  const items = useMemo(() => {
    const out: { tone: "rose" | "amber" | "emerald" | "cyan"; title: string; body: string; ask: string }[] = [];
    const t = s.target;
    if (t) {
      const v = s.phase === "post-event" ? s.totals.visitors : s.projection.visitors;
      const gap = t.visitorsGoal - v;
      out.push(gap > 0
        ? { tone: "rose", title: `${s.phase === "post-event" ? "Missed" : "Tracking below"} visitor goal by ${num(gap)}`, body: `${num(v)} ${s.phase === "post-event" ? "verified" : "projected"} vs ${num(t.visitorsGoal)} (${t.label}).`, ask: "Are we on track for the visitor target, and what is driving the gap?" }
        : { tone: "emerald", title: `Visitor goal ${s.phase === "post-event" ? "met" : "on track"} (+${num(-gap)})`, body: `${num(v)} vs ${num(t.visitorsGoal)}.`, ask: "Are we on track for the visitor target?" });
    }
    const losers = decisions.filter((d) => d.verdict === "STOP" || d.verdict === "CHANGE");
    if (losers.length) {
      const spend = losers.reduce((a, d) => a + (s.campaigns.find((c) => c.id === d.campaignId)?.spend ?? 0), 0);
      out.push({ tone: "amber", title: `${losers.map((d) => d.campaign).join(" & ")} need${losers.length === 1 ? "s" : ""} change`, body: `${pct(spend / Math.max(1, s.totals.spend), 0)} of spend sits in campaigns above ${THRESHOLDS.changeCostRatio}× blended cost per visitor or below ${pct(THRESHOLDS.minShowRate, 0)} show-up.`, ask: `Why are ${losers.map((d) => d.campaign).join(" and ")} underperforming and what should we change?` });
    }
    const winners = decisions.filter((d) => d.verdict === "SCALE");
    if (winners.length) out.push({ tone: "emerald", title: `Scale candidates: ${winners.slice(0, 3).map((d) => d.campaign).join(", ")}`, body: `Cost per visitor ≤ ${THRESHOLDS.scaleCostRatio}× blended with strong show-up.`, ask: "Which campaigns should we scale and by how much?" });
    const cancelRate = s.totals.registered ? s.totals.cancelled / s.totals.registered : 0;
    if (cancelRate > 0.05) out.push({ tone: "amber", title: `Cancellations at ${pct(cancelRate)} of registrations`, body: `${num(s.totals.cancelled)} people currently cancelled; ${num(s.totals.waitlisted)} waitlisted.`, ask: "Which campaigns drive cancellations and how have they trended?" });
    if (s.totals.walkInVisitors) out.push({ tone: "cyan", title: `${num(s.totals.walkInVisitors)} walk-ins are unattributed`, body: "Their acquisition cost is unknown, not zero — excluded from campaign cost per visitor.", ask: "How reliable is the attendance data?" });
    return out;
  }, [s, decisions]);
  const icon = { rose: ArrowDownRight, amber: AlertTriangle, emerald: ArrowUpRight, cyan: HelpCircle };
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white"><TrendingUp size={15} className="text-cyan-300" /> What is driving performance</div>
      <div className="space-y-2">
        {items.map((it) => {
          const Icon = icon[it.tone];
          return (
            <div key={it.title} className="group flex gap-3 rounded-xl bg-ink-900/60 p-3 ring-1 ring-ink-700">
              <Icon size={16} className={cx("mt-0.5 shrink-0", { rose: "text-rose-300", amber: "text-amber-300", emerald: "text-emerald-300", cyan: "text-cyan-300" }[it.tone])} />
              <div className="flex-1">
                <div className="text-sm font-medium text-white">{it.title}</div>
                <div className="text-xs text-ink-400">{it.body}</div>
              </div>
              <button onClick={() => openCopilot(it.ask)} className="flex h-fit items-center gap-1 rounded-md px-2 py-1 text-[11px] text-violet-200 opacity-70 ring-1 ring-violet/40 transition hover:opacity-100 cursor-pointer"><Sparkles size={11} /> Ask why</button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function EfficiencyBars({ decisions }: { decisions: Decision[] }) {
  return (
    <div className="h-56">
      <ResponsiveContainer>
        <BarChart data={decisions.map((d) => ({ name: d.campaign, score: d.score, verdict: d.verdict }))} layout="vertical" margin={{ left: 20, right: 16 }}>
          <XAxis type="number" domain={[0, 100]} {...axis} />
          <YAxis type="category" dataKey="name" {...axis} width={130} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="score" radius={[0, 6, 6, 0]} isAnimationActive={false}>
            {decisions.map((d) => <Cell key={d.campaignId} fill={VERDICT_HEX[d.verdict]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
