import { DafterProvider } from "@/lib/dafter/store";
import { Stage } from "@/components/dafter/stage";

export default function Page() {
  return (
    <DafterProvider>
      <Stage />
    </DafterProvider>
  );
}
