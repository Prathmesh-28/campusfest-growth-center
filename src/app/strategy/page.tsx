"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Printer } from "lucide-react";
import { BASELINE_2025, CAPACITY, FACTS_2025, MUMBAI_SEGMENTS, SCENARIOS, runScenario } from "@/lib/strategy/model";
import { BETS, DEPRIORITISED, MONITORING } from "@/lib/strategy/bets";
import { THRESHOLDS } from "@/lib/analytics/decisions";
import { Button } from "@/components/ui/primitives";

const AUTHOR = "Prathmesh Walimbe";
const W = 1280, H = 720;
const n = (v: number) => Math.round(v).toLocaleString("en-IN");
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const SESSION_TO_IDENTIFIED = 3500 / 24645; // 2025: campaign-sourced identified people ÷ landing sessions

function Fact() { return <span className="rounded bg-cyan-400/15 px-1 text-[9px] font-semibold text-cyan-300">DATA</span>; }
function Asm() { return <span className="rounded bg-amber-400/15 px-1 text-[9px] font-semibold text-amber-300">ASSUMPTION</span>; }

function Slide({ n: idx, kicker, title, children }: { n: number; kicker: string; title: ReactNode; children: ReactNode }) {
  return (
    <section className="slide relative flex flex-col overflow-hidden rounded-xl text-[11px] leading-snug text-slate-200 shadow-2xl" style={{ width: W, height: H, padding: "26px 34px", background: "radial-gradient(900px 400px at 100% 0%, rgba(139,92,246,.22), transparent 60%), radial-gradient(700px 400px at 0% 100%, rgba(34,211,238,.12), transparent 60%), #0a0c18", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <div className="flex items-start justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">Slide {idx} · {kicker}</div>
        <div className="text-[10px] text-slate-400">{AUTHOR} · RISA Growth APM · Challenge A — Attendee growth · CampusFest Mumbai 2026</div>
      </div>
      <h1 className="mt-1.5 text-[23px] font-bold leading-tight tracking-tight text-white">{title}</h1>
      <div className="mt-3 flex-1 min-h-0">{children}</div>
      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 text-[9px] text-slate-500">
        <span><Fact /> computed from the supplied CampusFest 2025 dataset (deduplicated, external people, verified admissions) · <Asm /> explicit planning assumption</span>
        <span>Live model & product: CampusFest Growth Center</span>
      </div>
    </section>
  );
}

function Box({ title, children, className = "" }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-white/10 bg-white/[0.03] p-2.5 ${className}`}>
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300">{title}</div>
      {children}
    </div>
  );
}

function Slide1() {
  const [b, s] = SCENARIOS.map((sc) => runScenario(sc));
  const funnel = (r: ReturnType<typeof runScenario>) => [
    ["Landing sessions needed", r.identified / SESSION_TO_IDENTIFIED, `${(SESSION_TO_IDENTIFIED * 100).toFixed(1)}% → identified (2025)`],
    ["Identified people (campaign-sourced)", r.identified, "80% register (2025)"],
    ["Registrations", r.registrations, "89.3% stay confirmed (2025)"],
    ["Confirmed", r.confirmed, "channel show-up + program lift"],
    ["Verified visitors (incl. walk-ins)", r.visitors, `${inr(r.costPerVisitor)} per visitor`],
  ] as const;
  const fb = funnel(b), fs = funnel(s);
  return (
    <Slide n={1} kicker="How high can you aim?" title={<>Mumbai 2026 target: <span className="text-lime-300">{n(b.visitors)}</span> verified visitors (realistic) and <span className="text-violet-300">{n(s.visitors)}</span> (stretch). That is +{Math.round(b.upliftVs2025 * 100)}% / +{Math.round(s.upliftVs2025 * 100)}% vs 2025, on the same ₹3L budget.</>}>
      <div className="grid h-full grid-cols-[1fr_1.05fr_1.25fr] gap-3">
        <div className="flex flex-col gap-3">
          <Box title="Why Mumbai">
            <ul className="space-y-1">
              <li>• <b className="text-white">Largest student pool among metros.</b> University of Mumbai colleges enrol roughly 7 lakh students <Asm />.</li>
              <li>• <b className="text-white">Suburban rail moves 70 lakh+ riders a day</b>, so college groups can travel cheaply. Squad and college passes depend on this <Asm />.</li>
              <li>• <b className="text-white">Fest-going is already a habit</b> on Mumbai campuses, and brand HQs nearby make co-marketing easier.</li>
            </ul>
          </Box>
          <Box title="Who we target, and why in this order" className="flex-1">
            <table className="w-full">
              <tbody>
                {MUMBAI_SEGMENTS.map((m) => (
                  <tr key={m.segment} className="border-t border-white/5 align-top">
                    <td className="py-1 pr-1"><span className={`mr-1 rounded px-1 text-[9px] font-bold ${m.priority === 1 ? "bg-lime-400/20 text-lime-300" : m.priority === 2 ? "bg-cyan-400/15 text-cyan-300" : "bg-slate-500/20 text-slate-400"}`}>P{m.priority}</span><b className="text-white">{m.segment.split(" (")[0]}</b><div className="text-[9.5px] text-slate-400">{m.why}</div></td>
                    <td className="py-1 text-right tabular text-white">~{n(m.size)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-1 text-[9px] text-slate-500">Segment sizes are order-of-magnitude <Asm />. The ranking comes from 2025 channel economics <Fact />.</div>
          </Box>
        </div>

        <div className="flex flex-col gap-3">
          <Box title={<>Funnel model: base vs stretch</>} className="flex-1">
            <table className="w-full tabular">
              <thead><tr className="text-[9.5px] text-slate-400"><th className="text-left font-normal">Stage</th><th className="text-right font-normal">2025</th><th className="text-right font-normal">Base</th><th className="text-right font-normal">Stretch</th></tr></thead>
              <tbody>
                {fb.map(([label, v, note], i) => (
                  <tr key={label} className="border-t border-white/5">
                    <td className="py-1"><div className="text-white">{label}</div><div className="text-[9px] text-slate-400">{note}</div></td>
                    <td className="text-right text-slate-300">{["24,645", "3,500", "2,800", "2,500", "2,050"][i]}</td>
                    <td className="text-right font-semibold text-lime-300">{n(v)}</td>
                    <td className="text-right font-semibold text-violet-300">{n(fs[i][1])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded bg-lime-400/10 p-1.5"><b className="text-lime-300">Base</b>: cost per registration rises with scale (budget ratio^0.35), +4 pp show-up, +6% squad uplift, 150 walk-ins <Asm /></div>
              <div className="rounded bg-violet-400/10 p-1.5"><b className="text-violet-300">Stretch</b>: scaling penalty ^0.2, +8 pp show-up, +15% squads, 300 competition entrants, 220 walk-ins <Asm /></div>
            </div>
          </Box>
          <Box title="Capacity and constraints">
            <div>Venue capacity of 2,500 per day <Asm />. In 2025 each visitor came on 1.35 of the 2 days on average (1,430 + 1,345 day-uniques ÷ 2,050) <Fact />. That caps unique visitors at <b className="text-white">{n(CAPACITY.maxUniqueVisitors)}</b>, so the stretch case uses {Math.round((s.visitors / CAPACITY.maxUniqueVisitors) * 100)}% of capacity. Budget is held flat at ₹3,00,000 <Asm />.</div>
          </Box>
        </div>

        <div className="flex flex-col gap-3">
          <Box title={<>Channel economics: 2025 evidence → 2026 plan</>} className="flex-1">
            <table className="w-full tabular">
              <thead><tr className="text-[9.5px] text-slate-400">
                <th className="text-left font-normal">Channel</th><th className="text-right font-normal">2025 ₹/visitor</th><th className="text-right font-normal">Show-up</th><th className="text-right font-normal">2026 ₹</th><th className="text-right font-normal">Base</th><th className="text-right font-normal">Stretch</th>
              </tr></thead>
              <tbody>
                {BASELINE_2025.map((c) => {
                  const cb = b.channels.find((x) => x.key === c.key)!, cs = s.channels.find((x) => x.key === c.key)!;
                  const cpv = c.spend2025 / c.visitors2025;
                  return (
                    <tr key={c.key} className="border-t border-white/5">
                      <td className="py-[3px] text-white">{c.name}</td>
                      <td className={`text-right ${cpv > 200 ? "text-rose-300" : cpv < 90 ? "text-lime-300" : "text-slate-200"}`}>{inr(cpv)}</td>
                      <td className={`text-right ${c.visitors2025 / c.registrations2025 < 0.6 ? "text-rose-300" : "text-slate-200"}`}>{Math.round((c.visitors2025 / c.registrations2025) * 100)}%</td>
                      <td className="text-right text-slate-200">{n(cb.budget / 1000)}k <span className="text-[9px] text-slate-500">({cb.budget > c.spend2025 ? "+" : ""}{Math.round((cb.budget / c.spend2025 - 1) * 100)}%)</span></td>
                      <td className="text-right text-lime-300">{n(cb.visitors)}</td>
                      <td className="text-right text-violet-300">{n(cs.visitors)}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-white/10"><td className="py-[3px] text-white">Show-up program</td><td /><td /><td className="text-right">30k</td><td className="text-right text-slate-400">in rates</td><td className="text-right text-slate-400">in rates</td></tr>
                <tr className="border-t border-white/10 font-semibold"><td className="py-[3px] text-white">Total (+ walk-ins, competitions)</td><td className="text-right">{inr(FACTS_2025.spend / 1925)}</td><td className="text-right">69%</td><td className="text-right">300k</td><td className="text-right text-lime-300">{n(b.visitors)}</td><td className="text-right text-violet-300">{n(s.visitors)}</td></tr>
              </tbody>
            </table>
            <div className="mt-1 text-[9px] text-slate-500">2025 cost per visitor = spend ÷ verified visitors attributed by registration source <Fact />. In 2025, paid social and creators took 55% of spend but delivered only 27% of attributed visitors.</div>
          </Box>
          <Box title="Why you should believe the number">
            <ul className="space-y-0.5">
              <li>• Every rate is observed 2025 behaviour. 33 automated checks match an independent recomputation of the data <Fact />.</li>
              <li>• The gain comes from <b className="text-white">moving money between channels</b>, not from extra budget. Each scaled channel is penalised for diminishing returns.</li>
              <li>• The base case needs show-up of only +4 pp. The confirmed→attended gap in 2025 was 23 pp <Fact />.</li>
            </ul>
          </Box>
        </div>
      </div>
    </Slide>
  );
}

function Slide2() {
  const b = runScenario(SCENARIOS[0]);
  const gains = BETS.reduce((a, x) => a + x.gainBase, 0);
  const cuts = ["paid", "cre"].reduce((a, k) => {
    const c = b.channels.find((x) => x.key === k)!;
    const base = BASELINE_2025.find((x) => x.key === k)!;
    return a + c.registrations * c.showRate2025 - base.visitors2025;
  }, 0);
  const walk = SCENARIOS[0].walkIns - FACTS_2025.walkIns;
  return (
    <Slide n={2} kicker="Where will you place your bets?" title={<>Double down on peers, partner colleges and show-up. Cut paid reach and creators. The five bets add <span className="text-lime-300">+{n(gains)}</span> visitors, funded by the ₹102k that the cuts free.</>}>
      <div className="flex h-full flex-col gap-2.5">
        <table className="w-full tabular text-[10px] leading-tight">
          <thead>
            <tr className="text-left text-[9.5px] uppercase tracking-wider text-slate-400">
              <th className="w-6 font-normal">#</th><th className="w-[310px] font-normal">Bet: concept and why it works</th><th className="w-[190px] font-normal">Evidence</th>
              <th className="text-right font-normal">+Visitors<br />base / stretch</th><th className="pl-3 font-normal">Budget · resources · timeline</th><th className="font-normal">How we test · KPIs</th><th className="text-right font-normal">Score</th>
            </tr>
          </thead>
          <tbody>
            {BETS.map((x) => (
              <tr key={x.name} className="border-t border-white/10 align-top">
                <td className="py-1 text-lg font-bold text-violet-300">{x.rank}</td>
                <td className="py-1 pr-2"><div className="font-semibold text-white">{x.name}</div><div className="text-[9.5px] text-slate-300">{x.concept}</div></td>
                <td className="py-1 pr-2 text-[9.5px] text-cyan-200">{x.why}</td>
                <td className="py-1 text-right"><span className="font-semibold text-lime-300">+{n(x.gainBase)}</span> / <span className="text-violet-300">+{n(x.gainStretch)}</span></td>
                <td className="py-1 pl-3 pr-2 text-[9.5px]"><b className="text-white">{inr(x.budget)}</b> · {x.resources}<div className="text-slate-400">{x.timeline}</div></td>
                <td className="py-1 pr-2 text-[9.5px]">{x.test}<div className="text-slate-400">KPIs: {x.kpis}</div></td>
                <td className="py-1 text-right font-semibold text-white">{x.score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid flex-1 grid-cols-[1.1fr_1.3fr_1fr] gap-2.5 text-[10px] leading-snug">
          <Box title="Prioritisation framework">
            <div><b className="text-white">Score = incremental visitors × confidence ÷ budget (₹k)</b>: confidence-weighted visitors per ₹1,000. Gains come from the Slide 1 model with show-up held at 2025 levels. The show-up lift is credited only to the show-up bet, so nothing is counted twice. Confidence 0.6–0.8 <Asm />.</div>
            <div className="mt-1 text-slate-400"><b className="text-slate-200">Dependencies:</b> competitions need MoUs first. Squad Pass and ambassadors share one referral link (first source gets credit). Show-up needs WhatsApp opt-in at registration.</div>
          </Box>
          <Box title="Deprioritised or rejected, and why">
            <ul className="space-y-0.5">
              {DEPRIORITISED.map((d) => (
                <li key={d.name}><b className="text-rose-300">{d.name}</b> → <span className="text-white">{d.verdict}</span><div className="text-[9.5px] text-slate-400">{d.why}</div></li>
              ))}
            </ul>
          </Box>
          <Box title="Bridge to the base target">
            <div className="space-y-0.5 tabular">
              {[["2025 verified visitors", FACTS_2025.visitors, "text-white"], ["+ five bets", gains, "text-lime-300"], ["− paid + creator cuts", cuts, "text-rose-300"], ["+ more walk-ins", walk, "text-cyan-300"], ["= 2026 base", b.visitors, "text-lime-300 font-bold"]].map(([l, v, c]) => (
                <div key={l as string} className="flex items-center gap-2">
                  <span className="w-32">{l}</span>
                  <div className="h-3 flex-1 rounded bg-white/5"><div className={`h-3 rounded ${String(c).includes("rose") ? "bg-rose-400/70" : String(c).includes("lime") ? "bg-lime-400/70" : String(c).includes("cyan") ? "bg-cyan-400/70" : "bg-violet-400/70"}`} style={{ width: `${Math.min(100, (Math.abs(v as number) / b.visitors) * 100)}%` }} /></div>
                  <span className={`w-12 text-right ${c}`}>{(v as number) > 0 && l !== "2025 verified visitors" && !String(l).startsWith("=") ? "+" : ""}{n(v as number)}</span>
                </div>
              ))}
            </div>
            <div className="mt-1.5 text-[10px] text-slate-400">The cuts lose about {n(-cuts)} low-intent visitors but free ₹1,02,000, which buys {n(gains)} at under ₹100 each.</div>
          </Box>
        </div>
      </div>
    </Slide>
  );
}

function Slide3() {
  return (
    <Slide n={3} kicker="How will you know what's working?" title={<>Leading indicators in weeks 1–3, hard scale/change/stop thresholds, and a weekly loop in which the dashboard decides and the AI analyst drafts the follow-up tasks.</>}>
      <div className="flex h-full flex-col gap-2.5">
        <table className="w-full">
          <thead>
            <tr className="text-left text-[9.5px] uppercase tracking-wider text-slate-400">
              <th className="font-normal">Bet</th><th className="font-normal">Critical variable · biggest risk</th><th className="font-normal">Early signal (leading)</th>
              <th className="font-normal text-lime-300">Scale if</th><th className="font-normal text-amber-300">Change if</th><th className="font-normal text-rose-300">Stop if</th><th className="font-normal">Dashboard / AI action</th>
            </tr>
          </thead>
          <tbody>
            {MONITORING.map((m) => (
              <tr key={m.bet} className="border-t border-white/10 align-top text-[10px]">
                <td className="py-1.5 pr-2 text-[11px] font-semibold text-white">{m.bet}</td>
                <td className="py-1.5 pr-2">{m.variable}<div className="text-rose-200/80">Risk: {m.risk}</div></td>
                <td className="py-1.5 pr-2 text-cyan-200">{m.early}</td>
                <td className="py-1.5 pr-2 text-lime-200">{m.scale}</td>
                <td className="py-1.5 pr-2 text-amber-200">{m.change}</td>
                <td className="py-1.5 pr-2 text-rose-200">{m.stop}</td>
                <td className="py-1.5 text-slate-300">{m.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid flex-1 grid-cols-[1.5fr_1fr] gap-2.5">
          <Box title="Weekly operating loop in the Growth Center">
            <div className="flex items-stretch gap-1.5 text-[10px]">
              {[
                ["1 · Snapshot", "Monday as-of snapshot: funnel, targets vs actuals, projection. No future data leaks into it."],
                ["2 · Decide", `Decision engine verdicts per campaign: scale ≤${THRESHOLDS.scaleCostRatio}× blended ₹/visitor, change ≥${THRESHOLDS.changeCostRatio}×, stop ≥${THRESHOLDS.stopCostRatio}× with show-up <${THRESHOLDS.minShowRate * 100}%.`],
                ["3 · Diagnose", "AI analyst explains drivers (compare_periods, funnel), separates evidence from assumptions, and says when data is missing."],
                ["4 · Act", "AI drafts tasks or budget moves. Owner confirms. They land on the board with a deadline and are logged."],
                ["5 · Re-measure", "Next Monday: compare periods. Did the change move the leading indicator?"],
              ].map(([h, d], i) => (
                <div key={h} className="flex flex-1 items-center gap-1.5">
                  <div className="h-full flex-1 rounded-lg border border-violet-400/30 bg-violet-500/10 p-2"><div className="font-semibold text-white">{h}</div><div className="mt-0.5 text-slate-300">{d}</div></div>
                  {i < 4 && <span className="text-violet-300">→</span>}
                </div>
              ))}
            </div>
          </Box>
          <Box title="Portfolio guardrails (stop before it's too late)">
            <ul className="space-y-1 text-[10.5px]">
              <li>• <b className="text-white">T-21 days:</b> if projected visitors are below 90% of target, move 20% of the remaining budget from the lowest-score to the highest-score campaign. The reallocation what-if sizes the move.</li>
              <li>• <b className="text-white">Kill switch:</b> any campaign above 2× blended ₹/visitor for 2 consecutive weeks is paused automatically. Bets with fewer than {THRESHOLDS.minRegistrationsForEvidence} registrations stay in TEST.</li>
              <li>• <b className="text-white">Fatigue:</b> if opt-outs exceed {THRESHOLDS.maxOptOutRate * 100}% of identified people, pause nurture for that campaign.</li>
              <li>• <b className="text-white">Honesty rule:</b> attribution is a source relationship. Real lift is proven only with holdouts (show-up program, squad perk A/B).</li>
            </ul>
          </Box>
        </div>
      </div>
    </Slide>
  );
}

export default function StrategyPage() {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="print-root mx-auto max-w-[1300px]">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300/80">Part 1</div>
          <h2 className="text-lg font-semibold text-white">Growth strategy: exactly 3 slides</h2>
          <p className="text-sm text-ink-400">Rendered live from the same model code as the README (<code>src/lib/strategy</code>). Print → Save as PDF (landscape) to export.</p>
        </div>
        <div className="flex gap-2">
          <a href="/RISA-Growth-Strategy-Prathmesh-Walimbe.pdf" target="_blank"><Button variant="outline">Open PDF</Button></a>
          <Button onClick={() => window.print()}><Printer size={15} /> Print / PDF</Button>
        </div>
      </div>
      <div ref={wrap} className="space-y-6 print:space-y-0">
        {[Slide1, Slide2, Slide3].map((S, i) => (
          <div key={i} className="slide-wrap print:!h-auto" style={{ height: H * scale }}>
            <div className="print:!transform-none" style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: W }}>
              <S />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
