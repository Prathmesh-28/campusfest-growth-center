"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Bot, Boxes, KanbanSquare, Presentation, Scale, Sparkles } from "lucide-react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { Scene3D } from "@/components/three/SceneLoader";
import { KpiGrid, Diagnosis } from "@/components/dashboard/Widgets";
import { Badge, Button, Card, TiltCard, VERDICT_HEX, VERDICT_TONE, inr, num } from "@/components/ui/primitives";
import { openCopilot } from "@/components/copilot/CopilotPanel";
import { runScenario, SCENARIOS } from "@/lib/strategy/model";

const MODULES = [
  { href: "/dashboard", icon: Sparkles, title: "Measure & diagnose", desc: "Funnel, targets vs actuals, campaign scorecard, trends, bottlenecks." },
  { href: "/campaigns", icon: Boxes, title: "Manage campaigns", desc: "Budgets, status, owners, log daily activity — analytics update instantly." },
  { href: "/decisions", icon: Scale, title: "Decide", desc: "Scale / change / stop engine, budget reallocation what-ifs." },
  { href: "/tasks", icon: KanbanSquare, title: "Execute", desc: "Task board with owners, deadlines, priorities and AI-created actions." },
  { href: "/copilot", icon: Bot, title: "AI Growth Analyst", desc: "Grounded answers, diagnosis, recommendations → confirmed tasks." },
  { href: "/strategy", icon: Presentation, title: "Strategy (Part 1)", desc: "3-slide Mumbai 2026 growth plan built from this data." },
];

export default function Home() {
  const { snapshot: s, decisions } = useData();
  const log = useGrowthStore((st) => st.log);
  if (!s) return null;
  const stages = s.funnel.filter((f) => f.kind === "identified").map((f) => ({ label: f.label, value: f.value }));
  const orbs = decisions.map((d) => ({ name: d.campaign, size: s.campaigns.find((c) => c.id === d.campaignId)?.visitors || s.campaigns.find((c) => c.id === d.campaignId)?.registered || 1, color: VERDICT_HEX[d.verdict] }));
  const [base, stretch] = SCENARIOS.map((sc) => runScenario(sc));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="relative overflow-hidden rounded-3xl glass glow-border grid-bg">
        <div className="grid items-center lg:grid-cols-[1.05fr_1fr]">
          <div className="relative z-10 p-6 md:p-10">
            <Badge tone="violet">RISA Growth APM · Challenge A · Attendee growth</Badge>
            <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight text-white md:text-5xl">
              The command center for <span className="text-gradient">getting students through the gate.</span>
            </motion.h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-300">
              CampusFest 2025 reached <b className="text-white">{num(s.totals.visitors)}</b> verified visitors{s.target ? <> against a goal of <b className="text-white">{num(s.target.visitorsGoal)}</b></> : null} on <b className="text-white">{inr(s.totals.spend)}</b>. The data says peer and partner channels deliver visitors at half the cost of paid reach. This product turns that into a plan for <b className="text-white">Mumbai 2026</b>: {num(base.visitors)} base and {num(stretch.visitors)} stretch, at the same budget.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/dashboard"><Button>Open dashboard <ArrowRight size={15} /></Button></Link>
              <Button variant="outline" onClick={() => openCopilot("Which campaigns should we scale, change or stop?")}><Sparkles size={15} /> Ask the analyst</Button>
              <Link href="/strategy"><Button variant="ghost"><Presentation size={15} /> 3-slide strategy</Button></Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 text-[11px] text-ink-400">
              {decisions.slice(0, 7).map((d) => (
                <span key={d.campaignId} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: VERDICT_HEX[d.verdict] }} />{d.campaign}</span>
              ))}
            </div>
          </div>
          <div className="relative h-[380px] md:h-[460px]">
            <Scene3D stages={stages} orbs={orbs} />
            <div className="pointer-events-none absolute bottom-3 right-4 text-[10px] text-ink-400">3D funnel = live stage counts · orbs = campaigns (size = visitors, colour = verdict) · drag to rotate</div>
          </div>
        </div>
      </section>

      <KpiGrid s={s} />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Diagnosis s={s} decisions={decisions} />
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold text-white">Decision board</div>
          <div className="space-y-1.5">
            {decisions.map((d) => (
              <Link key={d.campaignId} href="/decisions" className="flex items-center justify-between rounded-lg bg-ink-900/60 px-3 py-2 text-sm ring-1 ring-ink-700 hover:ring-violet/50">
                <span className="text-ink-100">{d.campaign}</span>
                <span className="flex items-center gap-2"><span className="tabular text-xs text-ink-400">score {d.score}</span><Badge tone={VERDICT_TONE[d.verdict]}>{d.verdict}</Badge></span>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <section>
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300/80">Modules</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m, i) => (
            <motion.div key={m.href} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}>
              <Link href={m.href} className="block h-full">
                <TiltCard className="p-5">
                  <m.icon size={20} className="text-violet-300" />
                  <div className="mt-3 font-semibold text-white">{m.title}</div>
                  <div className="mt-1 text-xs text-ink-400">{m.desc}</div>
                </TiltCard>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <Card className="p-5">
        <div className="mb-2 text-sm font-semibold text-white">Recent changes</div>
        {log.length === 0 ? <div className="text-xs text-ink-400">No edits yet. Change a budget, log activity or confirm an AI-proposed task — every change is logged here and flows into the analytics.</div> : (
          <ul className="space-y-1 text-xs text-ink-300">
            {log.slice(0, 6).map((l) => <li key={l.id}><span className="text-ink-400">{new Date(l.ts).toLocaleString("en-IN")}</span> · <Badge tone={l.actor === "copilot" ? "violet" : "slate"}>{l.actor}</Badge> {l.summary}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
