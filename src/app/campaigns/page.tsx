"use client";
import { useState } from "react";
import { Plus, NotebookPen, Sparkles, ChevronRight } from "lucide-react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { UNATTRIBUTED } from "@/lib/analytics/engine";
import type { CampaignStatus } from "@/lib/data/types";
import { Badge, Button, Card, Field, Modal, Progress, SectionTitle, TiltCard, VERDICT_TONE, inputCls, inr, num, pct, EvidenceTag } from "@/components/ui/primitives";
import { TrendPanel, FunnelPanel } from "@/components/dashboard/Widgets";
import { openCopilot } from "@/components/copilot/CopilotPanel";

const STATUSES: CampaignStatus[] = ["active", "scaling", "testing", "paused", "stopped"];

export default function CampaignsPage() {
  const { snapshot: s, decisions, ds } = useData();
  const plans = useGrowthStore((st) => st.plans);
  const updatePlan = useGrowthStore((st) => st.updatePlan);
  const [newOpen, setNewOpen] = useState(false);
  const [logOpen, setLogOpen] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  if (!s || !ds) return null;
  const rows = s.campaigns.filter((c) => c.id !== UNATTRIBUTED);
  const focused = rows.find((r) => r.id === focus);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle
        kicker="Manage execution"
        title="Campaigns"
        desc={<>Set status, owner and planned budget; log daily activity. Changes persist and immediately recompute the dashboard, decision engine and copilot answers. <EvidenceTag kind="simulated" /> plan budgets are simulated seed values.</>}
        right={<div className="flex gap-2"><Button variant="outline" onClick={() => setLogOpen(rows[0]?.id ?? null)}><NotebookPen size={15} /> Log activity</Button><Button onClick={() => setNewOpen(true)}><Plus size={15} /> New campaign</Button></div>}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((c) => {
          const d = decisions.find((x) => x.campaignId === c.id);
          const plan = plans[c.id];
          const meta = ds.campaigns.find((x) => x.id === c.id);
          return (
            <TiltCard key={c.id} className="flex flex-col p-5" intensity={4}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-ink-400">{c.id} · {c.channel}</div>
                  <div className="text-base font-semibold text-white">{c.name}</div>
                </div>
                {d && <Badge tone={VERDICT_TONE[d.verdict]}>{d.verdict}</Badge>}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-ink-400">{meta?.objective}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[["Registered", num(c.registered)], ["Visitors", s.phase === "post-event" ? num(c.visitors) : `~${num(c.expectedVisitors)}`], ["₹/visitor", inr(c.effectiveCostPerVisitor)]].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-ink-900/60 py-1.5 ring-1 ring-ink-700"><div className="text-[10px] text-ink-400">{l}</div><div className="tabular text-sm font-semibold text-white">{v}</div></div>
                ))}
              </div>
              <div className="mt-3 text-xs">
                <div className="mb-1 flex justify-between text-ink-400"><span>Spend {inr(c.spend)} of plan {inr(plan?.plannedBudget)}</span><span>{pct(c.budgetUtilisation, 0)}</span></div>
                <Progress value={c.budgetUtilisation} tone={(c.budgetUtilisation ?? 0) > 1 ? "rose" : "cyan"} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Field label="Status">
                  <select value={plan?.status ?? "active"} onChange={(e) => updatePlan(c.id, { status: e.target.value as CampaignStatus })} className={inputCls}>
                    {STATUSES.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </Field>
                <Field label="Planned budget (₹)">
                  <input type="number" min={0} step={1000} defaultValue={plan?.plannedBudget ?? 0} key={`${c.id}-${plan?.plannedBudget}`} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== plan?.plannedBudget) updatePlan(c.id, { plannedBudget: v }); }} className={inputCls} />
                </Field>
                <Field label="Owner">
                  <input defaultValue={c.owner} key={`${c.id}-${c.owner}`} onBlur={(e) => e.target.value && e.target.value !== c.owner && updatePlan(c.id, { ownerName: e.target.value })} className={inputCls} />
                </Field>
                <div className="flex items-end gap-1">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => setLogOpen(c.id)}>Log day</Button>
                  <Button size="sm" variant="ghost" onClick={() => openCopilot(`Diagnose ${c.name}: what is working, what isn't, and what should we do?`)} title="Ask the analyst"><Sparkles size={13} /></Button>
                </div>
              </div>
              <button onClick={() => setFocus(c.id)} className="mt-3 flex items-center justify-end gap-1 text-xs text-violet-200 hover:text-white cursor-pointer">Funnel & trend <ChevronRight size={13} /></button>
            </TiltCard>
          );
        })}
      </div>

      {focused && (
        <Card className="space-y-4 p-5" glow>
          <div className="flex items-center justify-between">
            <div className="text-base font-semibold text-white">{focused.name} — drill-down</div>
            <Button variant="ghost" size="sm" onClick={() => setFocus(null)}>Close</Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <FunnelPanel s={{ ...s, funnel: [
              { key: "impressions", label: "Impressions", value: focused.impressions, kind: "anonymous", conversionFromPrev: null },
              { key: "clicks", label: "Clicks", value: focused.clicks, kind: "anonymous", conversionFromPrev: focused.ctr },
              { key: "sessions", label: "Landing sessions", value: focused.sessions, kind: "anonymous", conversionFromPrev: focused.clickToSession },
              { key: "identified", label: "Identified", value: focused.identified, kind: "identified", conversionFromPrev: null },
              { key: "engaged", label: "Engaged", value: focused.engaged, kind: "identified", conversionFromPrev: focused.identified ? focused.engaged / focused.identified : null },
              { key: "registered", label: "Registered", value: focused.registered, kind: "identified", conversionFromPrev: focused.engaged ? focused.registered / focused.engaged : null },
              { key: "confirmed", label: "Confirmed", value: focused.confirmed, kind: "identified", conversionFromPrev: focused.registeredToConfirmed },
              { key: "visitors", label: "Verified visitors", value: focused.visitors, kind: "identified", conversionFromPrev: focused.confirmed ? focused.visitors / focused.confirmed : null },
            ] }} />
            <TrendPanel campaignId={focused.id} />
          </div>
          {decisions.find((d) => d.campaignId === focused.id) && (
            <div className="rounded-xl bg-ink-900/60 p-4 text-sm ring-1 ring-ink-700">
              <div className="mb-1 font-medium text-white">Decision engine: {decisions.find((d) => d.campaignId === focused.id)!.verdict}</div>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-300">{decisions.find((d) => d.campaignId === focused.id)!.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <div className="mt-2 text-xs text-ink-200">→ {decisions.find((d) => d.campaignId === focused.id)!.action}</div>
            </div>
          )}
        </Card>
      )}

      <NewCampaignModal open={newOpen} onClose={() => setNewOpen(false)} />
      <LogActivityModal campaignId={logOpen} onClose={() => setLogOpen(null)} />
    </div>
  );
}

function NewCampaignModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { ds } = useData();
  const addCampaign = useGrowthStore((s) => s.addCampaign);
  const asOf = useGrowthStore((s) => s.asOf);
  const [f, setF] = useState({ name: "", channel: "squad_pass", audience: "", objective: "", owner: "", budget: 20000, status: "testing" as CampaignStatus });
  if (!ds) return null;
  const nextId = `C${String(ds.campaigns.length + 1).padStart(2, "0")}`;
  const save = () => {
    if (!f.name.trim()) return;
    const now = Date.parse(`${asOf}T09:00:00+05:30`);
    addCampaign({ id: nextId, name: f.name.trim(), channel: f.channel, audience: f.audience, objective: f.objective, ownerId: "T99", ownerName: f.owner || "Growth Lead", createdAt: now, plannedStart: now, plannedEnd: ds.event.endsAt }, { status: f.status, plannedBudget: f.budget, ownerName: f.owner || "Growth Lead" });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={`New campaign (${nextId})`}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Squad Pass" /></Field>
        <Field label="Channel"><input className={inputCls} value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} /></Field>
        <Field label="Owner"><input className={inputCls} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} placeholder="Dev Malhotra" /></Field>
        <Field label="Planned budget (₹)"><input type="number" className={inputCls} value={f.budget} onChange={(e) => setF({ ...f, budget: Number(e.target.value) })} /></Field>
        <div className="col-span-2"><Field label="Target audience"><input className={inputCls} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} /></Field></div>
        <div className="col-span-2"><Field label="Objective"><input className={inputCls} value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })} /></Field></div>
        <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as CampaignStatus })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></Field>
      </div>
      <p className="mt-3 text-[11px] text-ink-400">New campaigns start with no people records. Log daily activity to track spend and clicks; registrations arrive through the source data.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.name.trim()}>Create</Button></div>
    </Modal>
  );
}

function LogActivityModal({ campaignId, onClose }: { campaignId: string | null; onClose: () => void }) {
  const { ds } = useData();
  const addDaily = useGrowthStore((s) => s.addDaily);
  const asOf = useGrowthStore((s) => s.asOf);
  const [f, setF] = useState({ campaignId: "", date: "", impressions: 0, clicks: 0, reach: 0, sessions: 0, regStarts: 0, spend: 0 });
  if (!ds || !campaignId) return null;
  const cur = { ...f, campaignId: f.campaignId || campaignId, date: f.date || asOf };
  const save = () => {
    addDaily({ campaignId: cur.campaignId, date: cur.date, impressions: cur.impressions, clicks: cur.clicks, reach: cur.reach, sessions: cur.sessions, regStarts: cur.regStarts, spend: Math.round(cur.spend), platform: "manual entry (app)" });
    setF({ campaignId: "", date: "", impressions: 0, clicks: 0, reach: 0, sessions: 0, regStarts: 0, spend: 0 });
    onClose();
  };
  const numField = (k: keyof typeof f, label: string) => (
    <Field label={label}><input type="number" className={inputCls} value={cur[k] as number} onChange={(e) => setF({ ...cur, [k]: Number(e.target.value) })} /></Field>
  );
  return (
    <Modal open onClose={onClose} title="Log daily campaign activity">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Campaign"><select className={inputCls} value={cur.campaignId} onChange={(e) => setF({ ...cur, campaignId: e.target.value })}>{ds.campaigns.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select></Field>
        <Field label="Date (IST)"><input type="date" className={`${inputCls} [color-scheme:dark]`} value={cur.date} onChange={(e) => setF({ ...cur, date: e.target.value })} /></Field>
        {numField("spend", "Net spend ₹ (negative = credit)")}
        {numField("impressions", "Impressions")}
        {numField("clicks", "Clicks")}
        {numField("sessions", "Landing sessions")}
        {numField("regStarts", "Form starts")}
        {numField("reach", "Reported reach")}
      </div>
      <p className="mt-3 text-[11px] text-ink-400">Counts only toward snapshots on/after this date. Visible and reversible in Data & Edits.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>Save activity</Button></div>
    </Modal>
  );
}
