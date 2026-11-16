import { DafterProvider } from "@/lib/dafter/store";
import { Stage } from "@/components/dafter/stage";

export default function Page() {
  return (
    <DafterProvider>
      <div dir="ltr" className="font-sans"><Stage /></div>
    </DafterProvider>
  );
}
