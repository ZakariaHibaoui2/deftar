import { CustomerLive } from "@/components/live/customer";
import { LaunchSplash } from "@/components/live/launch-splash";

export const metadata = { title: "Deftar · Customer app" };

export default function Page() {
  return <><CustomerLive /><LaunchSplash /></>;
}
