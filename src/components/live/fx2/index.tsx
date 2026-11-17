"use client";
/**
 * FX2 — the Dafter visual language (CONTRACT FILE).
 * Signatures here are the shared contract between the app screens and the effects.
 * Implementations live in sibling files; WebGL ones load lazily (ssr:false) behind a CSS fallback.
 *
 *  <DotMatrix text="1,240.50 DH" />        LED dot-matrix numerals/text (SVG). No `dot` -> 1em tall (follows font-size)
 *  <DotMatrixField />                      full-bleed dot grid background (canvas 2D) that ripples under the pointer
 *  <Mercury className="size-72" />         liquid-chrome metaball orb (WebGL) with CSS fallback
 *  <SnowGlobe className="w-64" items={["🪙","🧾"]} label="…" onShake={…} />   3D glass globe; drag/shake stirs
 *  <Symbiote />                            organic tendril shader background (absolute inset-0)
 *  <Mascot mood="happy" size={72} />       "Dafti", the living notebook character (SVG + motion)
 *  <MascotDock />                          floating mascot that reacts to fx.react() events
 *  <ClickFxLayer />                        global ripple + particle feedback on every button press (mount once)
 *  fx.react(mood, text?)                   make the mascot react from anywhere (text is translated via t())
 *  fx.burst(kind, x?, y?)                  fire a success/coins/error/card burst (client px; centre if omitted)
 */
export { fx } from "./bus";
export type { MascotMood, BurstKind, DotMatrixProps, FieldProps, SnowGlobeProps, MascotProps } from "./bus";

export { DotMatrix } from "./dot-matrix";
export { DotMatrixField } from "./dot-field";
export { Mercury } from "./mercury";
export { SnowGlobe } from "./snow-globe";
export { Symbiote } from "./symbiote";
export { Mascot, MascotSvg } from "./mascot";
export { Character, type CharacterId } from "./character";
export { Companion, COMPANIONS, type CompanionId } from "./companions";
export { MascotDock, DAFTI_TIPS } from "./mascot-dock";
export { ClickFxLayer } from "./click-fx";
