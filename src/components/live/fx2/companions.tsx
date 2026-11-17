"use client";
import { Character } from "./character";
import type { MascotMood } from "./bus";

export type CompanionId = "dafti" | "flous" | "aman";
export const COMPANIONS = [
  { id: "dafti" as const, name: "Dafti · your notebook", tip: "I help you keep every receipt clear and signed." },
  { id: "flous" as const, name: "Flous · your wallet", tip: "I watch your wallet. Generate a QR to get paid instantly." },
  { id: "aman" as const, name: "Aman · your guardian", tip: "Never share your PIN or bank code. I keep an eye on suspicious activity." },
];

/** The companions as rendered 3D characters with tilt, float and mood motion. */
export function Companion({ id, size = 68, mood = "idle" }: { id: CompanionId; size?: number; mood?: MascotMood }) {
  return <Character id={id} size={size} mood={mood} />;
}
