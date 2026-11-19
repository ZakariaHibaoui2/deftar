import { NetworkLive } from "@/components/live/network";

export const metadata = { title: "Deftar · Network console" };

/** The live network console: every transaction and event from every device, as it happens. */
export default function Page() {
  return <NetworkLive />;
}
