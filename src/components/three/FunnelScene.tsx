"use client";
/**
 * Data-driven 3D scene: funnel rings sized by live stage counts, particles flowing through the
 * funnel, and campaign orbs (size = verified visitors, colour = decision-engine verdict).
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Html, OrbitControls, Sparkles } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";

export interface SceneStage { label: string; value: number }
export interface SceneOrb { name: string; size: number; color: string }

const RING_COLORS = ["#a78bfa", "#8b5cf6", "#6366f1", "#22d3ee", "#2dd4bf", "#a3e635"];

function Rings({ stages, showLabels }: { stages: SceneStage[]; showLabels: boolean }) {
  const group = useRef<THREE.Group>(null);
  const max = Math.max(...stages.map((s) => s.value), 1);
  useFrame((_, dt) => { if (group.current) group.current.rotation.y += dt * 0.15; });
  const gap = 0.62;
  const top = ((stages.length - 1) * gap) / 2;
  return (
    <group ref={group}>
      {stages.map((s, i) => {
        const r = 0.45 + 1.75 * Math.sqrt(s.value / max);
        const y = top - i * gap;
        const color = RING_COLORS[Math.min(i, RING_COLORS.length - 1)];
        return (
          <group key={s.label} position={[0, y, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[r, 0.035, 16, 128]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[r, 64]} />
              <meshBasicMaterial color={color} transparent opacity={0.06} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            {showLabels && (
              <Html position={[r + 0.15, 0, 0]} center={false} style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
                <div className="whitespace-nowrap rounded-md bg-ink-950/70 px-1.5 py-0.5 text-[10px] text-ink-200 ring-1 ring-white/10 backdrop-blur">
                  <span className="text-ink-400">{s.label}</span> <b className="tabular text-white">{Math.round(s.value).toLocaleString("en-IN")}</b>
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function FlowParticles({ count = 900, height = 3.6 }: { count?: number; height?: number }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 2);
    const rand = (k: number) => { const x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x); }; // deterministic
    for (let i = 0; i < count; i++) {
      seeds[i * 2] = rand(i + 1); // phase along funnel
      seeds[i * 2 + 1] = rand(i + 7919) * Math.PI * 2; // angle
    }
    return { positions, seeds };
  }, [count]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pos = ref.current?.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    for (let i = 0; i < count; i++) {
      const p = (seeds[i * 2] + t * 0.07) % 1; // 0 top → 1 bottom
      const a = seeds[i * 2 + 1] + t * 0.6 + p * 4;
      const r = (2.2 - p * 1.7) * (0.6 + 0.4 * Math.sin(i));
      pos.setXYZ(i, Math.cos(a) * r, height / 2 - p * height, Math.sin(a) * r);
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.028} color="#c4b5fd" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function Orbs({ orbs }: { orbs: SceneOrb[] }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (group.current) group.current.rotation.y -= dt * 0.08; });
  const max = Math.max(...orbs.map((o) => o.size), 1);
  return (
    <group ref={group}>
      {orbs.map((o, i) => {
        const a = (i / orbs.length) * Math.PI * 2;
        const R = 2.75;
        const s = 0.1 + 0.22 * Math.sqrt(o.size / max);
        return (
          <Float key={o.name} speed={1.4} rotationIntensity={0.4} floatIntensity={1.2}>
            <mesh position={[Math.cos(a) * R, Math.sin(i * 1.7) * 0.9, Math.sin(a) * R]}>
              <icosahedronGeometry args={[s, 2]} />
              <meshStandardMaterial color={o.color} emissive={o.color} emissiveIntensity={1.6} toneMapped={false} roughness={0.3} />
            </mesh>
          </Float>
        );
      })}
    </group>
  );
}

export default function FunnelScene({ stages, orbs = [], showLabels = true, interactive = true }: { stages: SceneStage[]; orbs?: SceneOrb[]; showLabels?: boolean; interactive?: boolean }) {
  return (
    <Canvas camera={{ position: [0, 1.4, 7.8], fov: 45 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.4} />
      <pointLight position={[4, 5, 4]} intensity={40} color="#a78bfa" />
      <pointLight position={[-4, -3, 2]} intensity={25} color="#22d3ee" />
      <group rotation={[0.18, 0, 0]}>
        <Rings stages={stages} showLabels={showLabels} />
        <FlowParticles />
        <Orbs orbs={orbs} />
      </group>
      <Sparkles count={70} scale={[10, 6, 6]} size={2} speed={0.3} color="#67e8f9" opacity={0.5} />
      {interactive && <OrbitControls enableZoom={false} enablePan={false} autoRotate={false} minPolarAngle={Math.PI / 3} maxPolarAngle={Math.PI / 1.7} />}
    </Canvas>
  );
}
