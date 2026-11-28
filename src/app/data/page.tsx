"use client";
import { useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, Trash2, Upload, Undo2 } from "lucide-react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore, STORE_KEY } from "@/lib/store/useGrowthStore";
import { overlayIsEmpty } from "@/lib/store/overlay";
import { readWorkbook } from "@/lib/data/workbook";
import { parseSheets } from "@/lib/data/parse";
import { dataQuality } from "@/lib/analytics/engine";
import { Badge, Button, Card, Field, SectionTitle, inputCls, inr, num, EvidenceTag } from "@/components/ui/primitives";

export default function DataPage() {
  const { ds, base, loadUploaded, restoreOriginal } = useData();
  const st = useGrowthStore();
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [camp, setCamp] = useState("C02");
  const quality = useMemo(() => (ds ? dataQuality(ds, st.asOf) : null), [ds, st.asOf]);
  if (!ds || !base || !quality) return null;

  const onUpload = async (f: File) => {
    try {
      setMsg("Parsing workbook…");
      const parsed = parseSheets(readWorkbook(await f.arrayBuffer(), f.name), `Uploaded: ${f.name}`);
      if (!parsed.campaigns.length || !parsed.people.length) throw new Error("Workbook has no Campaigns or People rows — expected the same sheet structure as the original dataset.");
      await loadUploaded(parsed, f.name);
      setMsg(`Loaded “${f.name}”: ${Object.entries(parsed.report.rowsRead).map(([k, v]) => `${k} ${v}`).join(", ")}. Duplicates removed: ${Object.values(parsed.report.duplicatesRemoved).reduce((a, b) => a + b, 0)}.${parsed.report.warnings.length ? ` Warnings: ${parsed.report.warnings.join(" ")}` : ""}`);
    } catch (e) {
      setMsg(`Upload failed: ${(e as Error).message}`);
    }
  };

  const rows = ds.daily.filter((d) => d.campaignId === camp && d.date <= st.asOf).slice(-40).reverse();
  const edited = (id: string) => Boolean(st.overlay.dailyEdits[id]) || st.overlay.dailyAdds.some((a) => a.id === id);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle kicker="Data · Persistence" title="Data & edits" desc="Source data is never mutated. Your edits are an overlay (persisted in this browser) that every analytic, decision and copilot answer reads through. Swap the source workbook to test the app on changed data." />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><FileSpreadsheet size={16} className="text-cyan-300" /> Source dataset</div>
          <div className="mt-2 text-sm text-ink-200">{base.report.source}</div>
          <div className="mt-1 text-xs text-ink-400">{base.event.name} · {base.event.historyStart} → {base.event.historyEnd} · {base.event.timezone} · {base.event.currency}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            {Object.entries(base.report.rowsRead).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-ink-900/60 p-2 ring-1 ring-ink-700">
                <div className="text-ink-400">{k}</div>
                <div className="tabular font-semibold text-white">{num(v)}</div>
                {base.report.duplicatesRemoved[k] ? <div className="text-amber-300">−{base.report.duplicatesRemoved[k]} dup</div> : null}
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
            <Button onClick={() => fileRef.current?.click()}><Upload size={15} /> Upload changed workbook</Button>
            {st.datasetSource === "uploaded" && <Button variant="outline" onClick={async () => { await restoreOriginal(); setMsg("Restored the original dataset."); }}><Undo2 size={15} /> Restore original</Button>}
            <a href="/data/attendee-dataset.xlsx" download><Button variant="ghost"><Download size={15} /> Original .xlsx</Button></a>
          </div>
          {msg && <div className="mt-3 rounded-lg bg-ink-900/70 p-2.5 text-xs text-ink-200 ring-1 ring-ink-700">{msg}</div>}
          <p className="mt-3 text-[11px] text-ink-400">The upload is parsed by the same code as the build pipeline (dedupe by stable IDs, IST timestamps, latest status version, external + admitted + verified attendance).</p>
        </Card>

        <Card className="p-5">
          <div className="text-sm font-semibold text-white">Data quality @ {st.asOf}</div>
          <ul className="mt-2 space-y-1 text-xs text-ink-300">
            <li>Person types: {Object.entries(quality.personTypes).map(([k, v]) => `${k} ${v}`).join(" · ")}</li>
            <li>Check-ins: {Object.entries(quality.checkinResults).map(([k, v]) => `${k} ${v}`).join(" · ") || "none yet"}</li>
            <li>{num(quality.distinctAdmittedPeople)} distinct admitted people from {num(quality.admissionEvents)} admissions · {num(quality.peopleWithMultipleAdmissions)} admitted more than once</li>
            <li>{quality.nonExternalAdmissionsExcluded} internal/staff/test admissions excluded · {num(quality.manualCheckins)} manual check-ins</li>
            <li>Vendor credits: {quality.vendorCredits.map((c) => `${c.campaignId} ${inr(c.amount)} (${c.date})`).join(", ") || "none"}</li>
          </ul>
          <div className="mt-3 space-y-1 text-[11px] text-ink-400">{quality.caveats.map((c) => <div key={c}>• {c}</div>)}</div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">Daily marketing records (editable)</div>
            <div className="text-xs text-ink-400">Edit spend or clicks inline — the dashboard, decisions and copilot recompute instantly. Showing the 40 latest rows on or before the snapshot date.</div>
          </div>
          <Field label="Campaign"><select className={inputCls} value={camp} onChange={(e) => setCamp(e.target.value)}>{ds.campaigns.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select></Field>
        </div>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-ink-850 text-left text-[11px] uppercase tracking-wider text-ink-400">
              <tr>{["Date", "Activity ID", "Impr.", "Clicks", "Sessions", "Form starts", "Spend ₹", ""].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-ink-800">
                  <td className="tabular px-2 py-1.5 text-ink-200">{r.date}</td>
                  <td className="px-2 py-1.5 font-mono text-[11px] text-ink-400">{r.id} {edited(r.id) && <Badge tone="violet">edited</Badge>}</td>
                  <td className="tabular px-2 py-1.5 text-ink-300">{num(r.impressions)}</td>
                  {(["clicks", "sessions", "regStarts", "spend"] as const).map((k) => (
                    <td key={k} className="px-2 py-1">
                      <input type="number" defaultValue={r[k]} key={`${r.id}-${k}-${r[k]}`} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== r[k]) st.editDaily(r.id, { [k]: v }); }} className="tabular w-24 rounded bg-ink-900 px-1.5 py-0.5 text-sm text-white ring-1 ring-ink-700 focus:ring-violet/60 outline-none" />
                    </td>
                  ))}
                  <td className="px-2 py-1"><button onClick={() => st.deleteDaily(r.id)} className="text-ink-400 hover:text-rose-300 cursor-pointer" aria-label="Delete row"><Trash2 size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <TargetEditor />
        <AssumptionEditor />
      </div>

      <Card className="p-5">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-sm font-semibold text-white">Change log</div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => {
              const blob = new Blob([localStorage.getItem(STORE_KEY) ?? "{}"], { type: "application/json" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "campusfest-growth-center-state.json"; a.click();
            }}><Download size={13} /> Export state</Button>
            <Button size="sm" variant="danger" onClick={() => { if (confirm("Reset all edits, tasks, plans and chat to the original state?")) st.resetAll(); }}><RotateCcw size={13} /> Reset all edits</Button>
          </div>
        </div>
        <div className="mb-2 text-xs text-ink-400">Overlay: {overlayIsEmpty(st.overlay) ? "no data edits" : `${st.overlay.dailyAdds.length} added rows, ${Object.keys(st.overlay.dailyEdits).length} edited rows, ${st.overlay.dailyDeletes.length} deleted rows, ${st.overlay.extraCampaigns.length} new campaigns, ${st.overlay.extraTargets.length} new target versions`}</div>
        <ul className="max-h-64 space-y-1 overflow-auto text-xs text-ink-300">
          {st.log.length === 0 && <li className="text-ink-400">No changes yet.</li>}
          {st.log.map((l) => <li key={l.id}><span className="text-ink-400">{new Date(l.ts).toLocaleString("en-IN")}</span> · <Badge tone={l.actor === "copilot" ? "violet" : "slate"}>{l.actor}</Badge> <Badge>{l.kind}</Badge> {l.summary}</li>)}
        </ul>
      </Card>
    </div>
  );
}

function TargetEditor() {
  const { snapshot } = useData();
  const addTarget = useGrowthStore((s) => s.addTarget);
  const asOf = useGrowthStore((s) => s.asOf);
  const t = snapshot?.target;
  const [f, setF] = useState({ label: "Team revision", visitors: t?.visitorsGoal ?? 2200, registrations: t?.registrationGoal ?? 3200, identified: t?.identifiedPeopleGoal ?? 3600, budget: t?.budgetInr ?? 300000, date: asOf });
  return (
    <Card className="p-5">
      <div className="text-sm font-semibold text-white">Targets & budget</div>
      <div className="mb-3 text-xs text-ink-400">Active: <b className="text-ink-200">{t?.label}</b> — visitors {num(t?.visitorsGoal)}, registrations {num(t?.registrationGoal)}, identified {num(t?.identifiedPeopleGoal)}, budget {inr(t?.budgetInr)}. Adding a version keeps history (targets are dated).</div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Label"><input className={inputCls} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
        <Field label="Effective from"><input type="date" className={`${inputCls} [color-scheme:dark]`} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Unique visitors goal"><input type="number" className={inputCls} value={f.visitors} onChange={(e) => setF({ ...f, visitors: Number(e.target.value) })} /></Field>
        <Field label="Registration goal"><input type="number" className={inputCls} value={f.registrations} onChange={(e) => setF({ ...f, registrations: Number(e.target.value) })} /></Field>
        <Field label="Identified people goal"><input type="number" className={inputCls} value={f.identified} onChange={(e) => setF({ ...f, identified: Number(e.target.value) })} /></Field>
        <Field label="Approved budget ₹"><input type="number" className={inputCls} value={f.budget} onChange={(e) => setF({ ...f, budget: Number(e.target.value) })} /></Field>
      </div>
      <div className="mt-3 flex justify-end"><Button size="sm" onClick={() => addTarget({ label: f.label, effectiveAt: Date.parse(`${f.date}T00:00:00+05:30`), visitorsGoal: f.visitors, registrationGoal: f.registrations, identifiedPeopleGoal: f.identified, budgetInr: f.budget })}>Add target version</Button></div>
    </Card>
  );
}

function AssumptionEditor() {
  const a = useGrowthStore((s) => s.assumptions);
  const set = useGrowthStore((s) => s.setAssumptions);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">Projection assumptions <EvidenceTag kind="assumption" /></div>
      <div className="mb-3 text-xs text-ink-400">Used only before the event (pre-event projections and projected cost per visitor). After the event, actual verified attendance replaces them.</div>
      <div className="space-y-4">
        <Field label={`Show-up rate of confirmed registrants: ${(a.showRateOfConfirmed * 100).toFixed(0)}%`} hint="Free campus events typically see a large no-show share; 2025 actual turned out 77% — not used for pre-event replay to avoid leakage.">
          <input type="range" min={0.4} max={0.95} step={0.01} value={a.showRateOfConfirmed} onChange={(e) => set({ showRateOfConfirmed: Number(e.target.value) })} className="w-full accent-violet-500" />
        </Field>
        <Field label={`Walk-ins as share of registered visitors: ${(a.walkInShare * 100).toFixed(0)}%`}>
          <input type="range" min={0} max={0.2} step={0.01} value={a.walkInShare} onChange={(e) => set({ walkInShare: Number(e.target.value) })} className="w-full accent-violet-500" />
        </Field>
        <Field label={`Registration run-rate window: ${a.runRateWindowDays} days`}>
          <input type="range" min={7} max={28} step={1} value={a.runRateWindowDays} onChange={(e) => set({ runRateWindowDays: Number(e.target.value) })} className="w-full accent-violet-500" />
        </Field>
      </div>
    </Card>
  );
}
