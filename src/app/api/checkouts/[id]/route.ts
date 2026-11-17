import { connection } from "next/server";
import { checkoutById } from "@/lib/live/server-store";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{48}$/.test(id)) return Response.json({ ok: false, error: "Checkout not found" }, { status: 404 });
  const checkout = await checkoutById(id);
  if (!checkout) return Response.json({ ok: false, error: "Checkout not found" }, { status: 404 });
  // Possession of the random QR link permits viewing this basket, never account details.
  const { paidBy: _paidBy, customerId: _customerId, ...publicCheckout } = checkout;
  return Response.json({ ok: true, checkout: publicCheckout }, { headers: { "Cache-Control": "no-store" } });
}
