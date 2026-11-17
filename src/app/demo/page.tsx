import { DemoStage } from "@/components/live/demo-autopilot";

export const metadata = { title: "Dafter · Live demo" };

/** Judges' stage: the three real apps side by side + a one-click autopilot that plays the whole story live. */
export default function Page() {
  return <DemoStage />;
}
