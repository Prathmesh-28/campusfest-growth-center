"use client";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { ReactNode, MouseEvent, ButtonHTMLAttributes } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const inr = (v: number | null | undefined, compact = false) => {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (compact && Math.abs(v) >= 100000) return `₹${(v / 100000).toFixed(2)}L`;
  if (compact && Math.abs(v) >= 1000) return `₹${(v / 1000).toFixed(1)}k`;
  return `₹${Math.round(v).toLocaleString("en-IN")}`;
};
export const num = (v: number | null | undefined) => (v === null || v === undefined ? "—" : Math.round(v).toLocaleString("en-IN"));
export const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);

export function Card({ children, className, glow }: { children: ReactNode; className?: string; glow?: boolean }) {
  return <div className={cx("glass rounded-2xl", glow && "glow-border", className)}>{children}</div>;
}

/** 3D tilt-on-hover card. */
export function TiltCard({ children, className, intensity = 8 }: { children: ReactNode; className?: string; intensity?: number }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [intensity, -intensity]), { stiffness: 200, damping: 18 });
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-intensity, intensity]), { stiffness: 200, damping: 18 });
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left) / r.width - 0.5);
    y.set((e.clientY - r.top) / r.height - 0.5);
  };
  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        onMouseMove={onMove}
        onMouseLeave={() => { x.set(0); y.set(0); }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        className={cx("glass glow-border rounded-2xl h-full", className)}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function Badge({ children, tone = "slate", className }: { children: ReactNode; tone?: "slate" | "violet" | "cyan" | "lime" | "amber" | "rose" | "emerald"; className?: string }) {
  const tones = {
    slate: "bg-ink-700/60 text-ink-200 ring-ink-600",
    violet: "bg-violet/15 text-violet-200 ring-violet/40",
    cyan: "bg-cyan/10 text-cyan-200 ring-cyan/40",
    lime: "bg-lime/10 text-lime-200 ring-lime/40",
    amber: "bg-amber/10 text-amber-200 ring-amber/40",
    rose: "bg-rose/10 text-rose-200 ring-rose/40",
    emerald: "bg-emerald/10 text-emerald-200 ring-emerald/40",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export const VERDICT_TONE = { SCALE: "emerald", HOLD: "slate", CHANGE: "amber", STOP: "rose", TEST: "cyan" } as const;
export const VERDICT_HEX = { SCALE: "#34d399", HOLD: "#8a91b4", CHANGE: "#fbbf24", STOP: "#fb7185", TEST: "#22d3ee" } as const;

export function Button({ children, variant = "primary", size = "md", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger"; size?: "sm" | "md" }) {
  const v = {
    primary: "bg-gradient-to-r from-violet to-cyan-500 text-white shadow-[0_0_24px_-6px_rgba(139,92,246,.8)] hover:brightness-110",
    ghost: "text-ink-200 hover:bg-ink-700/60",
    outline: "ring-1 ring-ink-600 text-ink-100 hover:bg-ink-700/50",
    danger: "ring-1 ring-rose/50 text-rose-200 hover:bg-rose/10",
  }[variant];
  const s = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm";
  return (
    <button {...rest} className={cx("inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer", v, s, className)}>
      {children}
    </button>
  );
}

export function Progress({ value, tone = "violet", className }: { value: number | null; tone?: "violet" | "cyan" | "lime" | "amber" | "rose" | "emerald"; className?: string }) {
  const w = Math.max(0, Math.min(1, value ?? 0)) * 100;
  const color = { violet: "from-violet to-fuchsia-400", cyan: "from-cyan-500 to-sky-300", lime: "from-lime-500 to-lime-300", amber: "from-amber-500 to-yellow-300", rose: "from-rose-500 to-pink-300", emerald: "from-emerald-500 to-teal-300" }[tone];
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-ink-700/70", className)}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${w}%` }} transition={{ duration: 0.9, ease: "easeOut" }} className={cx("h-full rounded-full bg-gradient-to-r", color)} />
    </div>
  );
}

export function SectionTitle({ kicker, title, desc, right }: { kicker?: string; title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {kicker && <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300/80">{kicker}</div>}
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {desc && <p className="mt-0.5 max-w-3xl text-sm text-ink-400">{desc}</p>}
      </div>
      {right}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-medium text-ink-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-400">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-lg bg-ink-900/80 px-2.5 py-1.5 text-sm text-ink-100 ring-1 ring-ink-600 outline-none focus:ring-violet/70 placeholder:text-ink-400";

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="glass glow-border w-full max-w-lg rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <button onClick={onClose} className="text-ink-400 hover:text-white cursor-pointer" aria-label="Close">✕</button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-ink-600 p-6 text-center text-sm text-ink-400">{children}</div>;
}

export function EvidenceTag({ kind }: { kind: "fact" | "assumption" | "simulated" }) {
  const m = { fact: ["Sourced data", "cyan"], assumption: ["Assumption", "amber"], simulated: ["Simulated", "violet"] } as const;
  return <Badge tone={m[kind][1]}>{m[kind][0]}</Badge>;
}
