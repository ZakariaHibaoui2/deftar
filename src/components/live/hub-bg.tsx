"use client";

import { ShaderGradient, ShaderGradientCanvas } from "@shadergradient/react";
import { Component, useEffect, useState, type ReactNode } from "react";

class GradientBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Slow brand-coloured 3D gradient behind the hub. Static when the visitor prefers reduced motion. */
export default function HubBackground() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setStill(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 opacity-70"
      style={{ background: "radial-gradient(ellipse at 70% 15%, #4b3fd8 0%, transparent 65%), radial-gradient(ellipse at 15% 75%, #f0b44a55 0%, transparent 55%), #121327" }}
      aria-hidden
    >
      <GradientBoundary>
        <ShaderGradientCanvas style={{ position: "absolute", inset: 0 }} pixelDensity={1} fov={45} pointerEvents="none">
          <ShaderGradient
            type="waterPlane"
            animate={still ? "off" : "on"}
            uTime={0.2}
            uSpeed={0.12}
            uStrength={1.6}
            uDensity={1.1}
            uFrequency={5.5}
            uAmplitude={0}
            positionX={0}
            positionY={0}
            positionZ={0}
            rotationX={50}
            rotationY={0}
            rotationZ={-40}
            color1="#121327"
            color2="#4b3fd8"
            color3="#f0b44a"
            reflection={0.1}
            brightness={0.9}
            cAzimuthAngle={180}
            cPolarAngle={80}
            cDistance={2.8}
            cameraZoom={16}
            lightType="3d"
            envPreset="city"
            grain="on"
          />
        </ShaderGradientCanvas>
      </GradientBoundary>
      <div className="absolute inset-0 bg-gradient-to-b from-ink-950/30 via-ink-950/60 to-ink-950" />
    </div>
  );
}
