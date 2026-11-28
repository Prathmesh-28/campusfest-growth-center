"use client";
import { useData } from "@/components/layout/DataProvider";
import { KpiGrid, FunnelPanel, CampaignTable, TrendPanel, ShareChart, StatusChart, Diagnosis } from "@/components/dashboard/Widgets";
import { Badge, Card, SectionTitle, inr, num, pct } from "@/components/ui/primitives";
import { Scene3D } from "@/components/three/SceneLoader";

export default function DashboardPage() {
  const { snapshot: s, decisions } = useData();
  if (!s) return null;
  const stages = s.funnel.filter((f) => f.kind === "identified").map((f) => ({ label: f.label, value: f.value }));
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle
        kicker="Measure · Diagnose"
        title="Performance dashboard"
        desc={<>Every number is a snapshot at the end of <b className="text-ink-200">{s.asOf}</b> (IST) — move the date in the header to replay the campaign without future data leaking in. Active target: <b className="text-ink-200">{s.target?.label ?? "none"}</b>.</>}
        right={<Badge tone="cyan">Deduplicated · external people only</Badge>}
      />
      <KpiGrid s={s} />
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <FunnelPanel s={s} />
        <Card className="relative overflow-hidden">
          <div className="absolute left-4 top-3 z-10 text-sm font-semibold text-white">Funnel in 3D</div>
          <div className="h-[360px]"><Scene3D stages={stages} /></div>
          <div className="grid grid-cols-3 border-t border-ink-700 text-center text-xs">
            <div className="p-2"><div className="text-ink-400">Projection</div><div className="tabular font-semibold text-white">{num(s.projection.visitors)}</div></div>
            <div className="p-2"><div className="text-ink-400">Reg. run-rate</div><div className="tabular font-semibold text-white">{s.projection.registrationRunRatePerDay.toFixed(1)}/day</div></div>
            <div className="p-2"><div className="text-ink-400">Budget used</div><div className="tabular font-semibold text-white">{pct(s.budget.utilisation, 0)}</div></div>
          </div>
        </Card>
      </div>
      <Card className="p-4 text-xs text-ink-300">
        <b className="text-white">Projection method.</b> {s.projection.method}
      </Card>
      <CampaignTable s={s} decisions={decisions} />
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendPanel />
        <Diagnosis s={s} decisions={decisions} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ShareChart s={s} />
        <StatusChart s={s} />
      </div>
      <Card className="p-5 text-xs text-ink-400">
        <div className="mb-1 text-sm font-semibold text-white">Budget</div>
        Approved {inr(s.budget.approved)} · spent {inr(s.budget.spent)} · remaining {inr(s.budget.remaining)} · sum of campaign plans {inr(s.budget.planned)}
        {s.budget.planned > s.budget.approved && <span className="text-amber-300"> — plans exceed the approved budget by {inr(s.budget.planned - s.budget.approved)}.</span>}
      </Card>
    </div>
  );
}
