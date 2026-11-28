"use client";
import dynamic from "next/dynamic";
import type { SceneOrb, SceneStage } from "./FunnelScene";

const FunnelScene = dynamic(() => import("./FunnelScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-xs text-ink-400">Rendering 3D funnel…</div>,
});

export function Scene3D(props: { stages: SceneStage[]; orbs?: SceneOrb[]; showLabels?: boolean; interactive?: boolean }) {
  return <FunnelScene {...props} />;
}
