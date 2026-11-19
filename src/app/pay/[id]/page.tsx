import { CheckoutPayment } from "@/components/live/checkout";
import { Suspense } from "react";
type Props = { params: Promise<{ id: string }> };
export default function Page(props: Props) {
  return <Suspense fallback={<div className="app-modern grid min-h-dvh place-items-center" aria-label="Deftar"><span className="size-8 animate-spin rounded-full border-2 border-majorelle border-t-transparent" /></div>}><Payment {...props} /></Suspense>;
}
async function Payment({ params }: Props) {
  const { id } = await params;
  return <CheckoutPayment id={id} />;
}
