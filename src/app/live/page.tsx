import { redirect } from "next/navigation";

/** The old website hub is gone: /live opens the app. */
export default function Page() {
  redirect("/");
}
