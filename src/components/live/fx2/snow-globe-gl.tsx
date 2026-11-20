"use client";
/** SnowGlobe R3F scene (lazy). Glass sphere + tiny hanout stall, snow, gold coins and emoji sprites. */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useReducedMotionPref } from "./shared";

type Ctl = { rotY: number; rotX: number; tY: number; tX: number; energy: number; jig: number; lastStir: number; drop?: number };

const R_IN = 0.86;          // particle container radius
const CENTER_Y = 0.15;      // globe centre
const FLOOR = -0.5;         // snow ground top
const ROOF = { x: 0.36, y: 0.0, z: 0.24 }; // stall collider half-size / roof height

function makeSnowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.45, "rgba(255,255,255,.85)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeEmojiTexture(e: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.fillText(e, 48, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Tiny Moroccan hanout: cream walls, violet roof, mint/cream striped awning, saffron sign, jars, a crate of oranges. */
function Hanout() {
  const stripes = useMemo(() => Array.from({ length: 7 }, (_, i) => i), []);
  return (
    <group position={[0, FLOOR, 0]}>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.7, 0.72, 0.06, 40]} />
        <meshStandardMaterial color="#eef0ff" roughness={0.9} />
      </mesh>
      {/* walls */}
      <RoundedBox args={[0.6, 0.4, 0.36]} radius={0.025} smoothness={2} position={[0, 0.25, -0.02]}>
        <meshStandardMaterial color="#f2e3c4" roughness={0.85} />
      </RoundedBox>
      {/* shop opening */}
      <mesh position={[0, 0.22, 0.165]}>
        <boxGeometry args={[0.42, 0.24, 0.02]} />
        <meshStandardMaterial color="#2a1d14" roughness={1} />
      </mesh>
      {/* shelves with goods inside the opening */}
      {[0.16, 0.26].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0.17]}><boxGeometry args={[0.38, 0.012, 0.02]} /><meshStandardMaterial color="#8a5a2b" /></mesh>
          {[-0.14, -0.07, 0, 0.07, 0.14].map((x, i) => (
            <mesh key={x} position={[x, y + 0.03, 0.175]}>
              <boxGeometry args={[0.04, 0.05, 0.02]} />
              <meshStandardMaterial color={["#f04438", "#14cc9e", "#ffb020", "#7a6aff", "#f2e3c4"][(i + (y > 0.2 ? 2 : 0)) % 5]} roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}
      {/* counter */}
      <RoundedBox args={[0.5, 0.09, 0.08]} radius={0.015} smoothness={2} position={[0, 0.095, 0.2]}>
        <meshStandardMaterial color="#ffb020" roughness={0.5} />
      </RoundedBox>
      {/* jars on the counter */}
      {[[-0.15, "#14cc9e"], [-0.05, "#f04438"], [0.06, "#7a6aff"]].map(([x, c]) => (
        <mesh key={x as number} position={[x as number, 0.17, 0.2]}>
          <cylinderGeometry args={[0.022, 0.022, 0.06, 12]} />
          <meshStandardMaterial color={c as string} roughness={0.25} metalness={0.1} emissive={c as string} emissiveIntensity={0.25} />
        </mesh>
      ))}
      {/* roof */}
      <RoundedBox args={[0.68, 0.05, 0.44]} radius={0.02} smoothness={2} position={[0, 0.47, -0.02]}>
        <meshStandardMaterial color="#7a6aff" roughness={0.5} />
      </RoundedBox>
      {/* striped awning */}
      <group position={[0, 0.41, 0.2]} rotation={[0.55, 0, 0]}>
        {stripes.map((i) => (
          <mesh key={i} position={[-0.27 + i * 0.09, 0, 0.06]}>
            <boxGeometry args={[0.09, 0.012, 0.14]} />
            <meshStandardMaterial color={i % 2 ? "#fbf4e4" : "#14cc9e"} roughness={0.7} />
          </mesh>
        ))}
      </group>
      {/* sign */}
      <mesh position={[0, 0.535, 0.12]}>
        <boxGeometry args={[0.3, 0.08, 0.02]} />
        <meshStandardMaterial color="#ffb020" emissive="#ffb020" emissiveIntensity={0.35} roughness={0.4} />
      </mesh>
      {/* crate of oranges */}
      <group position={[0.43, 0.08, 0.16]} rotation={[0, -0.4, 0]}>
        <mesh><boxGeometry args={[0.16, 0.08, 0.12]} /><meshStandardMaterial color="#9c6b3a" roughness={0.9} /></mesh>
        {[[-0.045, -0.03], [0.0, 0.025], [0.045, -0.02], [-0.02, 0.03], [0.04, 0.03]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.06, z]}><sphereGeometry args={[0.03, 12, 10]} /><meshStandardMaterial color="#ff8a1f" roughness={0.6} /></mesh>
        ))}
      </group>
      {/* sack of flour */}
      <mesh position={[-0.43, 0.08, 0.14]} scale={[1, 1.15, 1]}>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshStandardMaterial color="#e9dcc0" roughness={1} />
      </mesh>
    </group>
  );
}

type P = { p: THREE.Vector3; v: THREE.Vector3; kind: 0 | 1 | 2; spin: number; seed: number; rest: boolean };

function Particles({ ctl, items, reduced }: { ctl: React.MutableRefObject<Ctl>; items: string[]; reduced: boolean }) {
  const SNOW = 220, COINS = 10;
  const key = items.join("|");
  const emojis = useMemo(() => [...new Set(key ? key.split("|") : [])].slice(0, 4), [key]);
  const SPR = emojis.length * 3;
  const snowTex = useMemo(makeSnowTexture, []);
  const emojiTex = useMemo(() => emojis.map(makeEmojiTexture), [emojis]);
  const parts = useMemo<P[]>(() => {
    const out: P[] = [];
    const rnd = () => {
      const v = new THREE.Vector3();
      do v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); while (v.lengthSq() > 1);
      return v.multiplyScalar(R_IN * 0.9).add(new THREE.Vector3(0, CENTER_Y, 0));
    };
    for (let i = 0; i < SNOW + COINS + SPR; i++) {
      const kind = i < SNOW ? 0 : i < SNOW + COINS ? 1 : 2;
      out.push({ p: rnd(), v: new THREE.Vector3(), kind, spin: Math.random() * 6, seed: Math.random() * 100, rest: false });
    }
    return out;
  }, [SPR]);
  const snowGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SNOW * 3), 3));
    return g;
  }, []);
  const coinRef = useRef<THREE.InstancedMesh>(null);
  const sprRefs = useRef<(THREE.Sprite | null)[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => () => { snowTex.dispose(); emojiTex.forEach((t) => t.dispose()); snowGeo.dispose(); }, [snowTex, emojiTex, snowGeo]);

  const write = () => {
    const pos = snowGeo.attributes.position.array as Float32Array;
    let c = 0;
    parts.forEach((q, i) => {
      if (q.kind === 0) { pos[i * 3] = q.p.x; pos[i * 3 + 1] = q.p.y; pos[i * 3 + 2] = q.p.z; }
      else if (q.kind === 1 && coinRef.current) {
        dummy.position.copy(q.p);
        if (q.rest) dummy.rotation.set(0, q.spin * 0.7, 0); else dummy.rotation.set(q.spin, q.spin * 0.7, 0.3);
        dummy.updateMatrix();
        coinRef.current.setMatrixAt(c++, dummy.matrix);
      } else if (q.kind === 2) {
        const s = sprRefs.current[i - SNOW - COINS];
        s?.position.copy(q.p);
      }
    });
    snowGeo.attributes.position.needsUpdate = true;
    if (coinRef.current) coinRef.current.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => { write(); }); // initial placement (also covers frameloop="demand")

  useFrame((state, dtRaw) => {
    if (reduced) return;
    const dt = Math.min(dtRaw, 1 / 30);
    const E = ctl.current.energy;
    const t = state.clock.elapsedTime;
    // coins dropped in (a top-up): they appear high in the dome and fall onto the floor under gravity
    if (ctl.current.drop) {
      let k = 0;
      for (const q of parts) {
        if (q.kind !== 1) continue;
        const a = (k / COINS) * Math.PI * 2, r = 0.12 + (k % 3) * 0.1;
        q.p.set(Math.cos(a) * r, CENTER_Y + R_IN * 0.72 + (k % 4) * 0.06, Math.sin(a) * r);
        q.v.set((Math.random() - 0.5) * 0.3, -0.25 - Math.random() * 0.4, (Math.random() - 0.5) * 0.3);
        q.spin = Math.random() * 6; q.rest = false; k++;
      }
      ctl.current.drop = 0;
    }
    for (const q of parts) {
      const grav = q.kind === 0 ? 0.16 : q.kind === 1 ? 1.1 : 0.55;
      const drag = q.kind === 0 ? 2.2 : 1.2;
      const rx = q.p.x, rz = q.p.z, rr = Math.hypot(rx, rz) + 0.05;
      // swirl + lift while stirred, gentle flutter always for snow
      const sw = E * (q.kind === 0 ? 3.2 : 2.2);
      q.v.x += (-rz / rr * sw + Math.sin(t * 1.7 + q.seed) * (q.kind === 0 ? 0.25 : 0.05) - rx * E * 0.6) * dt;
      q.v.z += (rx / rr * sw + Math.cos(t * 1.3 + q.seed) * (q.kind === 0 ? 0.25 : 0.05) - rz * E * 0.6) * dt;
      q.v.y += (-grav + E * (q.kind === 0 ? 1.0 : 1.9) * (0.6 + 0.8 * Math.sin(q.seed + t * 2.3) ** 2)) * dt;
      q.v.multiplyScalar(Math.exp(-drag * dt));
      q.p.addScaledVector(q.v, dt);
      q.rest = false;
      if (q.kind !== 0) q.spin += dt * q.v.length() * 9;
      // collide: sphere wall
      tmp.set(q.p.x, q.p.y - CENTER_Y, q.p.z);
      const l = tmp.length();
      if (l > R_IN) { tmp.multiplyScalar(R_IN / l); q.p.set(tmp.x, tmp.y + CENTER_Y, tmp.z); q.v.multiplyScalar(0.3); }
      // ground + stall roof
      const onRoof = Math.abs(q.p.x) < ROOF.x && Math.abs(q.p.z + 0.02) < ROOF.z;
      const floor = (onRoof ? ROOF.y : FLOOR + 0.06) + (q.kind === 1 ? 0.012 : 0.01);
      if (q.p.y < floor) {
        if (onRoof && q.p.y < floor - 0.08) { q.p.x += Math.sign(q.p.x || 1) * 0.02; } // inside the walls: nudge out
        else { q.p.y = floor; if (q.v.y < 0) q.v.y = 0; q.v.x *= 0.6; q.v.z *= 0.6; q.rest = q.v.lengthSq() < 0.02; }
      }
    }
    write();
  });

  return (
    <>
      <points geometry={snowGeo} frustumCulled={false}>
        <pointsMaterial map={snowTex} size={0.065} sizeAttenuation transparent depthWrite={false} color="#ffffff" opacity={0.95} />
      </points>
      <instancedMesh ref={coinRef} args={[undefined, undefined, COINS]} frustumCulled={false}>
        <cylinderGeometry args={[0.065, 0.065, 0.016, 20]} />
        <meshStandardMaterial color="#ffc23a" metalness={0.75} roughness={0.28} emissive="#b87400" emissiveIntensity={0.45} />
      </instancedMesh>
      {emojiTex.map((tex, k) => [0, 1, 2].map((j) => (
        <sprite key={`${k}-${j}`} ref={(el) => { sprRefs.current[k * 3 + j] = el; }} scale={[0.17, 0.17, 0.17]}>
          <spriteMaterial map={tex} transparent depthWrite={false} />
        </sprite>
      )))}
    </>
  );
}

function Globe({ ctl, items, reduced }: { ctl: React.MutableRefObject<Ctl>; items: string[]; reduced: boolean }) {
  const g = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  useFrame((state, dt) => {
    const c = ctl.current;
    if (!reduced) {
      c.tY += dt * 0.12; // slow idle turn
      c.energy *= Math.exp(-dt * 0.55);
      c.jig *= Math.exp(-dt * 4);
      if (c.lastStir < 0) c.lastStir = state.clock.elapsedTime;
      if (state.clock.elapsedTime - c.lastStir > 11) { c.energy = Math.max(c.energy, 0.35); c.lastStir = state.clock.elapsedTime; }
    }
    c.tX *= Math.exp(-dt * 1.5);
    c.rotY += (c.tY - c.rotY) * Math.min(1, dt * 6);
    c.rotX += (c.tX - c.rotX) * Math.min(1, dt * 6);
    if (g.current) {
      g.current.rotation.set(c.rotX, c.rotY, Math.sin(state.clock.elapsedTime * 22) * c.jig * 0.12);
      g.current.position.x = Math.sin(state.clock.elapsedTime * 26) * c.jig * 0.04;
    }
    if (reduced && Math.abs(c.tY - c.rotY) + Math.abs(c.tX - c.rotX) > 0.001) invalidate();
  });
  return (
    <group ref={g}>
      {/* glass */}
      <mesh position={[0, CENTER_Y, 0]} renderOrder={2}>
        <sphereGeometry args={[1, 64, 48]} />
        <meshPhysicalMaterial transmission={1} thickness={0.12} roughness={0.03} ior={1.22} clearcoat={1} clearcoatRoughness={0.05}
          color="#ffffff" attenuationColor="#d9d4ff" attenuationDistance={3} envMapIntensity={0.9} specularIntensity={1} depthWrite={false} />
      </mesh>
      <Hanout />
      <Particles ctl={ctl} items={items} reduced={reduced} />
      {/* base */}
      <mesh position={[0, -0.93, 0]}>
        <cylinderGeometry args={[0.8, 0.98, 0.36, 64]} />
        <meshStandardMaterial color="#17182a" roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh position={[0, -0.745, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.8, 0.028, 12, 72]} />
        <meshStandardMaterial color="#ffb020" metalness={1} roughness={0.22} />
      </mesh>
      <mesh position={[0, -1.105, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.975, 0.02, 10, 72]} />
        <meshStandardMaterial color="#7a6aff" metalness={0.8} roughness={0.3} emissive="#7a6aff" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

export default function SnowGlobeGL({ items = [], label, onShake, onReady, active, drop }: { items?: string[]; label: string; onShake?: () => void; onReady?: () => void; active: boolean; drop?: number }) {
  const reduced = useReducedMotionPref();
  const ctl = useRef<Ctl>({ rotY: -0.4, rotX: 0, tY: -0.4, tX: 0, energy: 1.1, jig: 0, lastStir: 0 });
  const shakeRef = useRef(onShake);
  shakeRef.current = onShake;
  const [inval, setInval] = useState<(() => void) | null>(null);
  const firstDrop = useRef(drop);
  useEffect(() => {
    if (!drop || drop === firstDrop.current) return;
    const c = ctl.current;
    c.drop = 1; c.energy = Math.max(c.energy, 0.05); c.lastStir = -1;
    inval?.();
  }, [drop, inval]);
  const drag = useRef({ on: false, x: 0, y: 0, t: 0, moved: 0, t0: 0, lastDir: 0, flips: 0, flipT: 0, lastShake: 0 });

  const stir = (amt: number) => {
    const c = ctl.current;
    c.energy = Math.max(c.energy, amt);
    c.jig = Math.max(c.jig, amt * 0.8);
    c.lastStir = -1;
    const d = drag.current, now = performance.now();
    if (now - d.lastShake > 900) { d.lastShake = now; shakeRef.current?.(); }
    inval?.();
  };

  const onDown = (e: React.PointerEvent) => {
    const d = drag.current;
    d.on = true; d.x = e.clientX; d.y = e.clientY; d.t = d.t0 = performance.now(); d.moved = 0; d.flips = 0;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    const now = performance.now(), dx = e.clientX - d.x, dy = e.clientY - d.y, dtm = Math.max(1, now - d.t);
    d.x = e.clientX; d.y = e.clientY; d.t = now; d.moved += Math.abs(dx) + Math.abs(dy);
    const c = ctl.current;
    c.tY += dx * 0.012;
    c.tX = Math.max(-0.45, Math.min(0.45, c.tX + dy * 0.006));
    const speed = Math.hypot(dx, dy) / dtm; // px per ms
    c.energy = Math.min(1.6, c.energy + speed * 0.03);
    const dir = Math.sign(dx);
    if (dir && d.lastDir && dir !== d.lastDir && speed > 0.6) {
      d.flips = now - d.flipT < 500 ? d.flips + 1 : 1; d.flipT = now;
      if (d.flips >= 2) stir(1.4);
    }
    if (dir) d.lastDir = dir;
    if (speed > 2.2) stir(1.2);
    inval?.();
  };
  const onUp = () => {
    const d = drag.current;
    if (d.on && d.moved < 8 && performance.now() - d.t0 < 400) stir(1.25);
    d.on = false;
  };

  return (
    <div role="button" tabIndex={0} aria-label={label} className="absolute inset-0 cursor-grab rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:cursor-grabbing" style={{ touchAction: "pan-y" }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stir(1.25); } }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current.on = false; }}>
      <Canvas
        frameloop={!active ? "never" : reduced ? "demand" : "always"}
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.15, 4.6], fov: 32 }}
        gl={{ antialias: true, alpha: true, powerPreference: "default" }}
        onCreated={({ gl, invalidate, camera }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          (gl as THREE.WebGLRenderer & { transmissionResolutionScale?: number }).transmissionResolutionScale = 0.6;
          camera.lookAt(0, -0.05, 0);
          setInval(() => invalidate);
          onReady?.();
        }}
        style={{ background: "transparent" }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[2.5, 3, 2]} intensity={1.6} color="#fff6e6" />
        <pointLight position={[0, -0.1, 0.4]} intensity={1.2} distance={1.6} color="#ffcf7a" />
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={3} color="#ffffff" position={[2, 2.5, 3]} scale={[2.5, 1.2, 1]} />
          <Lightformer form="rect" intensity={2.2} color="#7a6aff" position={[-3, 1, 1]} scale={[3, 2, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#14cc9e" position={[3, -0.5, -1]} scale={[2, 2, 1]} />
          <Lightformer form="ring" intensity={1.4} color="#ffb020" position={[0, -3, 2]} scale={2} />
          <Lightformer form="rect" intensity={0.25} color="#1a1a30" position={[0, 0, -4]} scale={[8, 6, 1]} />
        </Environment>
        <Globe ctl={ctl} items={items} reduced={reduced} />
      </Canvas>
    </div>
  );
}
