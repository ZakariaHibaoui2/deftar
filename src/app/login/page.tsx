import { LoginPage } from "@/components/live/login";
import { LaunchSplash } from "@/components/live/launch-splash";

export const metadata = { title: "Deftar · Sign in" };

export default function Page() {
  return <><LoginPage /><LaunchSplash /></>;
}
