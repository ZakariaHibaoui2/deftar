import { DafterProvider } from "@/lib/dafter/store";
import { Stage } from "@/components/dafter/stage";

export const metadata = { title: "Dafter · Presenter stage" };

/** The old guided projector presentation. Not linked from the app. */
export default function Page() {
  return (
    <DafterProvider>
      <div dir="ltr" className="font-sans"><Stage /></div>
    </DafterProvider>
  );
}
