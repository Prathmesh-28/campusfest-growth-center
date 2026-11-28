"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Bot, Boxes, CalendarClock, Database, Gauge, KanbanSquare, Presentation, Rocket, Scale } from "lucide-react";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { useData } from "./DataProvider";
import { CopilotDrawer } from "@/components/copilot/CopilotPanel";
import { Badge, cx } from "@/components/ui/primitives";

const NAV = [
  { href: "/", label: "Command Center", icon: Rocket },
  { href: "/dashboard", label: "Performance", icon: Gauge },
  { href: "/campaigns", label: "Campaigns", icon: Boxes },
  { href: "/decisions", label: "Decisions", icon: Scale },
  { href: "/tasks", label: "Execution", icon: KanbanSquare },
  { href: "/copilot", label: "AI Analyst", icon: Bot },
  { href: "/data", label: "Data & Edits", icon: Database },
  { href: "/strategy", label: "Strategy (3 slides)", icon: Presentation },
];

const MARKS = [
  { d: "2025-01-25", l: "Launch" },
  { d: "2025-03-01", l: "Mid-campaign" },
  { d: "2025-03-15", l: "Target revised" },
  { d: "2025-04-11", l: "Eve of event" },
  { d: "2025-04-20", l: "Post-event" },
];

function AsOfControl() {
  const asOf = useGrowthStore((s) => s.asOf);
  const setAsOf = useGrowthStore((s) => s.setAsOf);
  const { snapshot, ds } = useData();
  const start = ds?.event.historyStart ?? "2025-01-15";
  const end = ds?.event.historyEnd ?? "2025-04-20";
  const dayIdx = (d: string) => Math.round((Date.parse(d) - Date.parse(start)) / 86400000);
  const total = dayIdx(end);
  const fromIdx = (i: number) => new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      <div className="flex items-center gap-2 text-xs text-ink-300">
        <CalendarClock size={15} className="text-cyan-300" />
        <span className="hidden sm:inline">Snapshot as of</span>
        <input type="date" value={asOf} min={start} max={end} onChange={(e) => e.target.value && setAsOf(e.target.value)} className="rounded-md bg-ink-900 px-2 py-1 text-xs text-white ring-1 ring-ink-600 [color-scheme:dark]" />
      </div>
      <input type="range" min={0} max={total} value={Math.min(total, Math.max(0, dayIdx(asOf)))} onChange={(e) => setAsOf(fromIdx(Number(e.target.value)))} className="w-40 accent-violet-500 lg:w-64" aria-label="Snapshot date" />
      <div className="hidden gap-1 xl:flex">
        {MARKS.map((m) => (
          <button key={m.d} onClick={() => setAsOf(m.d)} className={cx("rounded-md px-2 py-0.5 text-[11px] ring-1 cursor-pointer", asOf === m.d ? "bg-violet/25 text-white ring-violet/60" : "text-ink-400 ring-ink-700 hover:text-white")}>{m.l}</button>
        ))}
      </div>
      {snapshot && (
        <Badge tone={snapshot.phase === "post-event" ? "emerald" : snapshot.phase === "event-live" ? "lime" : "amber"}>
          {snapshot.phase === "post-event" ? "Post-event · actuals" : snapshot.phase === "event-live" ? "Event live" : `${snapshot.daysToEvent} days to event · projections`}
        </Badge>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ready, error } = useData();
  const source = useGrowthStore((s) => s.datasetSource);
  const uploadedName = useGrowthStore((s) => s.uploadedName);
  return (
    <div className="flex min-h-screen print:block print:min-h-0">
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-ink-800 bg-ink-950/60 px-3 py-4 backdrop-blur md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-violet via-indigo-500 to-cyan-400 shadow-[0_0_20px_-4px_rgba(139,92,246,.9)]"><BarChart3 size={16} /></div>
          <div className="leading-tight">
            <div className="text-sm font-bold text-white">CampusFest</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-ink-400">Growth Center</div>
          </div>
        </Link>
        <nav className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition", active ? "bg-gradient-to-r from-violet/25 to-transparent text-white ring-1 ring-violet/30" : "text-ink-300 hover:bg-ink-800/70 hover:text-white")}>
                <Icon size={16} className={active ? "text-violet-300" : ""} /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2 rounded-xl bg-ink-900/70 p-3 text-[11px] text-ink-400 ring-1 ring-ink-800">
          <div className="font-medium text-ink-200">Challenge A · Attendee growth</div>
          <div>Source: {source === "uploaded" ? <span className="text-amber-200">uploaded “{uploadedName}”</span> : "original dataset"}</div>
          <div>Edits persist in this browser.</div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-ink-800 bg-ink-950/70 px-4 py-2.5 backdrop-blur-xl md:px-6">
          <nav className="flex gap-1 overflow-x-auto md:hidden">
            {NAV.map(({ href, icon: Icon }) => <Link key={href} href={href} className="rounded-md p-1.5 text-ink-300"><Icon size={16} /></Link>)}
          </nav>
          <AsOfControl />
        </header>
        <main className="flex-1 px-4 py-6 md:px-6 print:p-0">
          {error ? <div className="text-rose-300">Failed to load data: {error}</div> : ready ? children : <Loading />}
        </main>
      </div>
      <CopilotDrawer />
    </div>
  );
}

function Loading() {
  return (
    <div className="grid h-[60vh] place-items-center">
      <div className="text-center">
        <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-violet/30 border-t-violet" />
        <div className="text-sm text-ink-400">Loading 25,000+ source records and computing snapshot…</div>
      </div>
    </div>
  );
}
