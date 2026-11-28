"use client";
import { CheckCircle2, CircleDot } from "lucide-react";
import { useState } from "react";
import { CopilotChat } from "@/components/copilot/CopilotPanel";
import { Card, SectionTitle, Badge } from "@/components/ui/primitives";
import { useGrowthStore } from "@/lib/store/useGrowthStore";

const WORKFLOW = [
  { step: "Understand", q: "Are we on track for the visitor target?", why: "Reads live targets, actuals and projection for the selected snapshot date." },
  { step: "Diagnose", q: "Where is the biggest bottleneck, and which campaigns cause it?", why: "Funnel + per-campaign show-up and cost — separates evidence from assumptions." },
  { step: "Follow-up", q: "Why is Paid Social underperforming compared to Student Referrals?", why: "Keeps context; compares the two with numbers." },
  { step: "Recommend", q: "What should we scale, change or stop?", why: "Runs the decision engine (Slide 3 thresholds)." },
  { step: "What-if", q: "What if we move ₹20,000 from Creator Partners to College Partnerships?", why: "Simulation with stated diminishing-returns assumption." },
  { step: "Act", q: "Create a task for Paid Social to fix the show-up rate, P0", why: "Drafts a task → you confirm → it lands on the board." },
  { step: "Honesty", q: "Which college sent the most attendees, and what was their average age?", why: "Not in the data — the analyst should say so and offer the closest answer." },
];

export default function CopilotPage() {
  const chat = useGrowthStore((s) => s.chat);
  const [pending, setPending] = useState<string | null>(null);
  const asked = new Set(chat.filter((m) => m.role === "user").map((m) => m.text));
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle kicker="Embedded AI" title="AI Growth Analyst & Copilot" desc="Tool-using analyst over the app's live data: overview, campaign metrics, funnel, trends, period comparison, decision engine, reallocation simulator, data quality, data dictionary, tasks, change log, exact calculator — and two write tools that only act after you confirm." />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="h-[72vh] overflow-hidden" glow><CopilotChat pending={pending} onPendingSent={() => setPending(null)} /></Card>
        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-2 text-sm font-semibold text-white">Demo: one complete workflow</div>
            <ol className="space-y-2">
              {WORKFLOW.map((w, i) => (
                <li key={w.step}>
                  <button onClick={() => setPending(w.q)} className="w-full rounded-lg bg-ink-900/60 p-2.5 text-left ring-1 ring-ink-700 transition hover:ring-violet/50 cursor-pointer">
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-cyan-300">
                      {asked.has(w.q) ? <CheckCircle2 size={12} className="text-emerald-300" /> : <CircleDot size={12} />} {i + 1}. {w.step}
                    </div>
                    <div className="mt-0.5 text-xs text-white">{w.q}</div>
                    <div className="text-[11px] text-ink-400">{w.why}</div>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="space-y-1.5 p-4 text-xs text-ink-300">
            <div className="text-sm font-semibold text-white">How it stays grounded</div>
            <p>• Every metric comes from a tool call on the current data (source + your edits); click “Grounded in N data calls” under an answer to audit them.</p>
            <p>• Edit data (Campaigns / Data & Edits) or change the snapshot date, then ask again — answers change.</p>
            <p>• Write actions create a pending card; nothing changes until you click <b>Confirm</b>.</p>
            <p>• Runs on Claude when <code>ANTHROPIC_API_KEY</code> is set; otherwise the offline engine answers with the same tools. <Badge tone="cyan">no hard-coded answers</Badge></p>
          </Card>
        </div>
      </div>
    </div>
  );
}
