"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell, LabelList } from "recharts";
import { Check, ListPlus, Sparkles } from "lucide-react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { THRESHOLDS, simulateReallocation } from "@/lib/analytics/decisions";
import { UNATTRIBUTED } from "@/lib/analytics/engine";
import { addDays } from "@/lib/copilot/executor";
import { Badge, Button, Card, Field, SectionTitle, VERDICT_HEX, VERDICT_TONE, inputCls, inr, pct, EvidenceTag } from "@/components/ui/primitives";
import { EfficiencyBars } from "@/components/dashboard/Widgets";
import { openCopilot } from "@/components/copilot/CopilotPanel";

const tooltipStyle = { background: "#0f1222", border: "1px solid #343b5c", borderRadius: 10, fontSize: 12, color: "#eceefa" };

export default function DecisionsPage() {
  const { snapshot: s, decisions, ds } = useData();
  const addTask = useGrowthStore((st) => st.addTask);
  const updatePlan = useGrowthStore((st) => st.updatePlan);
  const plans = useGrowthStore((st) => st.plans);
  const asOf = useGrowthStore((st) => st.asOf);
  const [created, setCreated] = useState<Record<string, boolean>>({});
  const post = s?.phase === "post-event" || s?.phase === "event-live";
  const scatter = useMemo(() => (s ? decisions.map((d) => {
    const c = s.campaigns.find((x) => x.id === d.campaignId)!;
    return { name: d.campaign, x: +(d.costRatio ?? 0).toFixed(2), y: +(((post ? c.showRate : c.registeredToConfirmed) ?? 0) * 100).toFixed(1), z: c.spend, verdict: d.verdict };
  }) : []), [s, decisions, post]);
  if (!s || !ds) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle
        kicker="Support decisions"
        title="Scale · Change · Stop"
        desc={<>Rules-based engine using the thresholds from Slide 3. Basis: {post ? "actual verified visitors" : <>projected visitors (confirmed × assumed show-rate) <EvidenceTag kind="assumption" /></>}. Blended cost per visitor: <b className="text-white">{inr(s.blendedCostPerVisitor)}</b>; remaining budget <b className="text-white">{inr(s.budget.remaining)}</b>.</>}
        right={<Button variant="outline" onClick={() => openCopilot("Walk me through the decision board: what should we scale, change or stop, and why?")}><Sparkles size={15} /> Explain with AI</Button>}
      />

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card className="p-5">
          <div className="text-sm font-semibold text-white">Efficiency map</div>
          <div className="mb-2 text-xs text-ink-400">x = cost per visitor ÷ blended · y = {post ? "show-up rate (visitors ÷ registrations)" : "confirmation rate"} · bubble = spend. Top-left = scale; bottom-right = stop.</div>
          <div className="h-80">
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 10, right: 20, bottom: 20, left: 0 }}>
                <CartesianGrid stroke="#222842" />
                <XAxis type="number" dataKey="x" name="cost ratio" domain={[0, "auto"]} stroke="#8a91b4" fontSize={11} label={{ value: "cost / visitor ÷ blended", position: "insideBottom", offset: -10, fill: "#8a91b4", fontSize: 11 }} />
                <YAxis type="number" dataKey="y" name="rate" unit="%" domain={[30, 100]} stroke="#8a91b4" fontSize={11} />
                <ZAxis type="number" dataKey="z" range={[120, 900]} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => (n === "z" ? inr(Number(v)) : v)} />
                <ReferenceLine x={THRESHOLDS.scaleCostRatio} stroke="#34d399" strokeDasharray="4 4" />
                <ReferenceLine x={THRESHOLDS.changeCostRatio} stroke="#fbbf24" strokeDasharray="4 4" />
                <ReferenceLine x={THRESHOLDS.stopCostRatio} stroke="#fb7185" strokeDasharray="4 4" />
                {post && <ReferenceLine y={THRESHOLDS.minShowRate * 100} stroke="#fb7185" strokeDasharray="2 6" />}
                {post && <ReferenceLine y={THRESHOLDS.goodShowRate * 100} stroke="#34d399" strokeDasharray="2 6" />}
                <Scatter data={scatter} isAnimationActive={false}>
                  {scatter.map((p) => <Cell key={p.name} fill={VERDICT_HEX[p.verdict]} fillOpacity={0.75} stroke={VERDICT_HEX[p.verdict]} />)}
                  <LabelList dataKey="name" position="top" fill="#cfd3ea" fontSize={10} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-sm font-semibold text-white">Efficiency score (0–100)</div>
          <div className="mb-2 text-xs text-ink-400">50 pts cost vs blended · 30 pts show-up · 20 pts registration rate</div>
          <EfficiencyBars decisions={decisions} />
          <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] text-ink-300">
            <div>Scale: ≤{THRESHOLDS.scaleCostRatio}× cost & ≥{pct(THRESHOLDS.goodShowRate, 0)} show-up</div>
            <div>Change: ≥{THRESHOLDS.changeCostRatio}× cost, &lt;{pct(THRESHOLDS.minShowRate, 0)} show-up, &gt;{pct(THRESHOLDS.maxOptOutRate, 0)} opt-out or &lt;{pct(THRESHOLDS.minRegistrationRate, 0)} reg. rate</div>
            <div>Stop: ≥{THRESHOLDS.stopCostRatio}× cost & weak show-up</div>
            <div>Test: &lt;{THRESHOLDS.minRegistrationsForEvidence} registrations</div>
          </div>
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {decisions.map((d) => {
          const key = `${d.campaignId}-${d.verdict}`;
          const plan = plans[d.campaignId];
          const statusFor = { SCALE: "scaling", STOP: "paused", CHANGE: "testing", HOLD: "active", TEST: "testing" } as const;
          const newBudget = plan ? Math.max(0, (plan.plannedBudget || 0) + d.reallocation) : undefined;
          return (
            <Card key={d.campaignId} className="p-5">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-white">{d.campaign}</div>
                <div className="flex items-center gap-2"><span className="tabular text-xs text-ink-400">score {d.score}</span><Badge tone={VERDICT_TONE[d.verdict]}>{d.verdict}</Badge></div>
              </div>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-ink-300">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <div className="mt-2 rounded-lg bg-ink-900/60 p-2.5 text-xs text-ink-100 ring-1 ring-ink-700">→ {d.action}{d.reallocation ? <> Suggested plan shift: <b className={d.reallocation > 0 ? "text-emerald-300" : "text-rose-300"}>{d.reallocation > 0 ? "+" : ""}{inr(d.reallocation)}</b>.</> : null}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={created[key]} onClick={() => {
                  addTask({ title: d.suggestedTask.title, description: `${d.action}\n\nEvidence:\n- ${d.reasons.join("\n- ")}`, campaignId: d.campaignId, owner: plan?.ownerName ?? ds.campaigns.find((c) => c.id === d.campaignId)?.ownerName ?? "Growth Lead", dueDate: addDays(asOf, d.verdict === "STOP" || d.verdict === "CHANGE" ? 3 : 7), status: "todo", priority: d.suggestedTask.priority, source: "decision-engine" });
                  setCreated((c) => ({ ...c, [key]: true }));
                }}>{created[key] ? <><Check size={13} /> Task created</> : <><ListPlus size={13} /> Create task</>}</Button>
                {plan && plan.status !== statusFor[d.verdict] && (
                  <Button size="sm" variant="outline" onClick={() => updatePlan(d.campaignId, { status: statusFor[d.verdict], ...(d.reallocation && newBudget !== undefined ? { plannedBudget: newBudget } : {}) })}>
                    Apply: status → {statusFor[d.verdict]}{d.reallocation ? `, budget → ${inr(newBudget)}` : ""}
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Reallocator />
    </div>
  );
}

function Reallocator() {
  const { snapshot: s } = useData();
  const camps = s!.campaigns.filter((c) => c.id !== UNATTRIBUTED && c.effectiveCostPerVisitor);
  const [from, setFrom] = useState(camps.find((c) => c.name.includes("Creator"))?.id ?? camps[0]?.id);
  const [to, setTo] = useState(camps.find((c) => c.name.includes("College"))?.id ?? camps[1]?.id);
  const [amount, setAmount] = useState(20000);
  const res = from && to && from !== to ? simulateReallocation(s!, from, to, amount) : null;
  return (
    <Card className="p-5" glow>
      <div className="text-sm font-semibold text-white">Budget reallocation what-if</div>
      <div className="mb-3 text-xs text-ink-400">Uses observed cost per visitor; destination gets diminishing returns. <EvidenceTag kind="assumption" /></div>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.4fr]">
        <Field label="Move budget from"><select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}>{camps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="To"><select className={inputCls} value={to} onChange={(e) => setTo(e.target.value)}>{camps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label={`Amount: ${inr(amount)}`}><input type="range" min={1000} max={60000} step={1000} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full accent-violet-500" /></Field>
      </div>
      {res && !("error" in res) ? (
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {[["Visitors lost", `−${res.visitorsLost}`, "text-rose-300"], ["Visitors gained", `+${res.visitorsGained}`, "text-emerald-300"], ["Net visitors", `${res.netVisitors >= 0 ? "+" : ""}${res.netVisitors}`, res.netVisitors >= 0 ? "text-emerald-300" : "text-rose-300"], ["Marginal ₹/visitor (to)", inr(res.toMarginalCostPerVisitor), "text-white"]].map(([l, v, c]) => (
            <div key={l} className="rounded-xl bg-ink-900/60 p-3 ring-1 ring-ink-700"><div className="text-[11px] text-ink-400">{l}</div><div className={`tabular text-2xl font-semibold ${c}`}>{v}</div></div>
          ))}
          <ul className="md:col-span-4 list-disc space-y-0.5 pl-5 text-[11px] text-ink-400">{res.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      ) : <div className="mt-3 text-xs text-ink-400">{res && "error" in res ? res.error : "Pick two different campaigns."}</div>}
    </Card>
  );
}
