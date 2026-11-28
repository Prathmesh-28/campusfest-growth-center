"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "motion/react";
import { Bot, Check, ChevronDown, Cpu, Send, Sparkles, Trash2, Wrench, X } from "lucide-react";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { useCopilot } from "@/lib/copilot/useCopilot";
import type { ChatMessage, Proposal } from "@/lib/copilot/types";
import { Badge, Button, cx, inr } from "@/components/ui/primitives";

export const SUGGESTIONS = [
  "Are we on track for the visitor target?",
  "Which campaigns should we scale, change or stop?",
  "Where is the biggest bottleneck in the funnel?",
  "Compare Paid Social and Student Referrals",
  "What if we move ₹20,000 from Creator Partners to College Partnerships?",
  "Create a task to fix Paid Social show-up rate",
  "How did registrations change between 1 March and 1 April?",
  "What is the average age of our attendees?",
];

function ProposalCard({ p }: { p: Proposal }) {
  const resolve = useGrowthStore((s) => s.resolveProposal);
  const addTask = useGrowthStore((s) => s.addTask);
  const updatePlan = useGrowthStore((s) => s.updatePlan);
  const pushChat = useGrowthStore((s) => s.pushChat);
  const confirm = () => {
    if (p.kind === "task") {
      const t = addTask({ ...p.task, campaignId: p.task.campaignId ?? null, status: "todo", source: "copilot", description: [p.task.description, `Rationale: ${p.rationale}`].filter(Boolean).join("\n\n") }, "copilot");
      pushChat({ id: `M-${Date.now()}`, role: "assistant", ts: Date.now(), engine: "local", text: `✅ Task **${t.id}** created on the board: “${t.title}” → ${t.owner}, due ${t.dueDate}.` });
    } else {
      updatePlan(p.campaignId, { ...(p.change.status ? { status: p.change.status as never } : {}), ...(p.change.plannedBudget !== undefined ? { plannedBudget: p.change.plannedBudget } : {}) }, "copilot");
      pushChat({ id: `M-${Date.now()}`, role: "assistant", ts: Date.now(), engine: "local", text: `✅ **${p.campaignName}** updated${p.change.status ? ` → status ${p.change.status}` : ""}${p.change.plannedBudget !== undefined ? ` → planned budget ${inr(p.change.plannedBudget)}` : ""}. Dashboard and decision board are recalculated.` });
    }
    resolve(p.id, "confirmed");
  };
  return (
    <div className="mt-2 rounded-xl border border-violet/40 bg-violet/10 p-3 text-xs">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-semibold text-violet-200">{p.kind === "task" ? "Proposed task" : "Proposed campaign change"}</span>
        <Badge tone={p.status === "pending" ? "amber" : p.status === "confirmed" ? "emerald" : "slate"}>{p.status}</Badge>
      </div>
      {p.kind === "task" ? (
        <div className="space-y-0.5 text-ink-200">
          <div className="text-sm font-medium text-white">{p.task.title}</div>
          <div>Owner <b>{p.task.owner}</b> · due {p.task.dueDate} · {p.task.priority}{p.task.campaignId ? ` · ${p.task.campaignId}` : ""}</div>
        </div>
      ) : (
        <div className="space-y-0.5 text-ink-200">
          <div className="text-sm font-medium text-white">{p.campaignName}</div>
          {p.change.status && <div>Status: {p.before.status ?? "—"} → <b>{p.change.status}</b></div>}
          {p.change.plannedBudget !== undefined && <div>Planned budget: {inr(p.before.plannedBudget ?? null)} → <b>{inr(p.change.plannedBudget)}</b></div>}
        </div>
      )}
      {p.rationale && <div className="mt-1.5 text-ink-400">{p.rationale}</div>}
      {p.status === "pending" && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" onClick={confirm}><Check size={13} /> Confirm</Button>
          <Button size="sm" variant="ghost" onClick={() => resolve(p.id, "dismissed")}>Dismiss</Button>
        </div>
      )}
    </div>
  );
}

function Message({ m }: { m: ChatMessage }) {
  const proposals = useGrowthStore((s) => s.proposals);
  const [open, setOpen] = useState(false);
  if (m.role === "user") {
    return <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-violet/40 to-cyan-600/30 px-3 py-2 text-sm text-white ring-1 ring-violet/40">{m.text}</div>;
  }
  return (
    <div className="max-w-[96%]">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-400">
        {m.engine === "claude" ? <Sparkles size={11} className="text-violet-300" /> : <Cpu size={11} className="text-cyan-300" />}
        {m.engine === "claude" ? "Claude analyst" : "Offline analyst"}
      </div>
      <div className="md rounded-2xl rounded-tl-sm bg-ink-800/80 px-3 py-2 text-[13px] leading-relaxed text-ink-100 ring-1 ring-ink-700">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
      </div>
      {m.tools && m.tools.length > 0 && (
        <button onClick={() => setOpen((o) => !o)} className="mt-1 flex items-center gap-1 text-[11px] text-ink-400 hover:text-ink-200 cursor-pointer">
          <Wrench size={11} /> Grounded in {m.tools.length} data call{m.tools.length > 1 ? "s" : ""} <ChevronDown size={11} className={cx("transition", open && "rotate-180")} />
        </button>
      )}
      {open && (
        <ul className="mt-1 space-y-0.5 rounded-lg bg-ink-900/70 p-2 font-mono text-[10.5px] text-ink-300">
          {m.tools!.map((t, i) => (
            <li key={i}><span className="text-cyan-300">{t.name}</span>({Object.keys(t.input).length ? JSON.stringify(t.input) : ""}) → {t.summary}</li>
          ))}
        </ul>
      )}
      {m.proposalIds?.map((pid) => proposals[pid] && <ProposalCard key={pid} p={proposals[pid]} />)}
    </div>
  );
}

export function CopilotChat({ compact = false, pending, onPendingSent }: { compact?: boolean; pending?: string | null; onPendingSent?: () => void }) {
  const chat = useGrowthStore((s) => s.chat);
  const clear = useGrowthStore((s) => s.clearChat);
  const asOf = useGrowthStore((s) => s.asOf);
  const { send, busy, phase, engine } = useCopilot();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el && (chat.length || busy)) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [chat.length, busy]);
  useEffect(() => {
    if (pending && !busy) { send(pending); onPendingSent?.(); }
  }, [pending, busy, send, onPendingSent]);
  const submit = (q?: string) => {
    const v = (q ?? text).trim();
    if (!v) return;
    setText("");
    send(v);
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet to-cyan-500"><Bot size={15} /></div>
          <div>
            <div className="text-sm font-semibold text-white">AI Growth Analyst</div>
            <div className="text-[10.5px] text-ink-400">
              {engine === null ? "connecting…" : engine.enabled ? <>Claude · {engine.model} · tools on live data</> : <>Offline engine · same tools, no API key</>} · as of {asOf}
            </div>
          </div>
        </div>
        <button onClick={clear} title="Clear conversation" className="rounded-md p-1.5 text-ink-400 hover:bg-ink-700 hover:text-white cursor-pointer"><Trash2 size={14} /></button>
      </div>
      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {chat.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-ink-300">Ask about performance, diagnose problems, run what-ifs, and turn insights into tasks. Every answer is computed from the data currently in the app — edit data and ask again.</p>
            <div className={cx("grid gap-1.5", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => submit(s)} className="rounded-lg bg-ink-800/70 px-2.5 py-1.5 text-left text-xs text-ink-200 ring-1 ring-ink-700 transition hover:ring-violet/60 cursor-pointer">{s}</button>
              ))}
            </div>
          </div>
        )}
        {chat.map((m) => <Message key={m.id} m={m} />)}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-ink-400">
            <span className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-violet-300" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />)}</span>
            {phase}
          </div>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="border-t border-ink-700 p-3">
        <div className="flex items-end gap-2 rounded-xl bg-ink-900/80 p-1.5 ring-1 ring-ink-600 focus-within:ring-violet/60">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            rows={1}
            placeholder="Ask the analyst… (Enter to send)"
            className="max-h-32 flex-1 resize-none bg-transparent px-2 py-1 text-sm text-white outline-none placeholder:text-ink-400"
          />
          <Button type="submit" size="sm" disabled={busy || !text.trim()} aria-label="Send"><Send size={14} /></Button>
        </div>
      </form>
    </div>
  );
}

export function CopilotDrawer() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      setOpen(true);
      const q = (e as CustomEvent<string | undefined>).detail;
      if (q) setPending(q);
    };
    window.addEventListener("open-copilot", h);
    return () => window.removeEventListener("open-copilot", h);
  }, []);
  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
            onClick={() => setOpen(true)}
            className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-violet to-cyan-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_0_40px_-6px_rgba(139,92,246,.9)] cursor-pointer"
          >
            <Sparkles size={16} /> Ask the analyst
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ x: 460, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 460, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="no-print glass fixed bottom-0 right-0 top-0 z-50 w-full max-w-[440px] shadow-2xl"
          >
            <button onClick={() => setOpen(false)} className="absolute right-12 top-3 z-10 rounded-md p-1.5 text-ink-400 hover:bg-ink-700 hover:text-white cursor-pointer" aria-label="Close"><X size={15} /></button>
            <CopilotChat compact pending={pending} onPendingSent={() => setPending(null)} />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}

export function openCopilot(question?: string) {
  window.dispatchEvent(new CustomEvent("open-copilot", { detail: question }));
}
