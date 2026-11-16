"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";
import { FxBoundary, hasWebGL, useActive, usePrefersReducedMotion } from "./shared";

type Props = { open?: boolean; interactive?: boolean; className?: string };

function Book({ open, interactive, active, reduced }: Props & { active: boolean; reduced: boolean }) {
  const root = useRef<THREE.Group>(null);
  const cover = useRef<THREE.Group>(null);
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
    if (!active || reduced) return;
    let id = 0;
    const tick = () => { invalidate(); id = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(id);
  }, [active, reduced, invalidate, open]);
  useFrame(({ clock, pointer }, delta) => {
    if (!root.current || !cover.current) return;
    const time = reduced ? 0 : clock.elapsedTime;
    root.current.position.y = Math.sin(time * 0.7) * 0.07;
    root.current.rotation.x = THREE.MathUtils.damp(root.current.rotation.x, 0.1 + (interactive && !reduced ? pointer.y * 0.12 : 0), 5, delta);
    root.current.rotation.y = THREE.MathUtils.damp(root.current.rotation.y, -0.32 + (interactive && !reduced ? pointer.x * 0.2 : 0) + Math.sin(time * 0.3) * 0.05, 5, delta);
    cover.current.rotation.y = reduced ? (open ? -2 : 0) : THREE.MathUtils.damp(cover.current.rotation.y, open ? -2 : 0, 4, delta);
  });
  return (
    <group ref={root} rotation={[0.1, -0.32, -0.13]}>
      <RoundedBox args={[2.25, 2.95, 0.12]} radius={0.1} position={[0, 0, -0.19]} smoothness={4}>
        <meshStandardMaterial color="#32236f" roughness={0.7} />
      </RoundedBox>
      <RoundedBox args={[2.13, 2.8, 0.23]} radius={0.055} smoothness={4}>
        <meshStandardMaterial color="#f1e7cf" roughness={0.9} />
      </RoundedBox>
      {Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[0.06, 1.12 - i * 0.18, 0.121]}><boxGeometry args={[1.7, 0.008, 0.002]} /><meshBasicMaterial color="#a4b5cd" /></mesh>)}
      <group ref={cover} position={[-1.1, 0, 0.17]}>
        <RoundedBox args={[2.25, 2.95, 0.1]} radius={0.09} position={[1.1, 0, 0]} smoothness={4}>
          <meshStandardMaterial color="#6450d8" roughness={0.55} metalness={0.12} />
        </RoundedBox>
        {[0.62, 0.25, -0.12].map((y, i) => <mesh key={y} position={[1.13, y, 0.058]}><boxGeometry args={[i === 2 ? 0.8 : 1.18, 0.018, 0.012]} /><meshStandardMaterial color="#c9bfff" emissive="#9c88ef" emissiveIntensity={0.2} /></mesh>)}
        <group position={[1.25, -0.68, 0.065]} rotation={[0, 0, 0.04]}>
          <mesh position={[-0.16, -0.02, 0]} rotation={[0, 0, 0.7]}><capsuleGeometry args={[0.045, 0.33, 4, 8]} /><meshStandardMaterial color="#ffcc63" emissive="#ffb020" emissiveIntensity={0.5} metalness={0.5} roughness={0.3} /></mesh>
          <mesh position={[0.16, 0.13, 0]} rotation={[0, 0, -0.7]}><capsuleGeometry args={[0.045, 0.68, 4, 8]} /><meshStandardMaterial color="#ffcc63" emissive="#ffb020" emissiveIntensity={0.5} metalness={0.5} roughness={0.3} /></mesh>
        </group>
        <mesh position={[0.25, 0, 0.057]}><boxGeometry args={[0.018, 2.55, 0.008]} /><meshStandardMaterial color="#9c87ec" /></mesh>
      </group>
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[-1.12, 1.18 - i * 0.295, 0.1]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.105, 0.025, 6, 16]} /><meshStandardMaterial color="#cbb89a" metalness={0.85} roughness={0.24} /></mesh>)}
    </group>
  );
}

function Fallback() {
  return <div data-fx-fallback="notebook" className="mx-auto h-[76%] max-h-80 w-[57%] rotate-[-9deg] rounded-xl border-s-8 border-[#b6a281] bg-[#6450d8] p-7 shadow-[20px_30px_60px_#0007]" style={{ transform: "perspective(700px) rotateY(-18deg) rotateZ(-9deg)" }}><div className="mt-12 space-y-6">{[1,2,3].map(i=><div key={i} className="h-px bg-white/40" />)}</div><div className="mt-10 text-end text-6xl text-[#ffcc63]">✓</div></div>;
}

export default function Notebook3D({ open = false, interactive = true, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useActive(ref);
  const reduced = usePrefersReducedMotion();
  const [webgl, setWebgl] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setWebgl(hasWebGL()));
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={ref} aria-hidden="true" className={cn("relative h-[360px] w-full", className)}>
    <div className="pointer-events-none absolute inset-x-[14%] bottom-3 h-8 rounded-[50%] bg-[#7a6aff]/25 blur-2xl" />
    <FxBoundary fallback={<Fallback />}>
      {webgl ? <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 0, 6.2], fov: 38 }} gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}>
        <ambientLight intensity={1.4} />
        <directionalLight position={[-3, 4, 5]} intensity={3} color="#ede8ff" />
        <pointLight position={[3, -1, 2]} intensity={12} color="#14cc9e" />
        <Book open={open} interactive={interactive} active={active} reduced={reduced} />
      </Canvas> : <Fallback />}
    </FxBoundary>
  </div>;
}
