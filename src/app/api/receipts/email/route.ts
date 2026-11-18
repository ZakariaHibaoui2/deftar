import { escapeHtml, maskEmail, receiptCode } from "@/lib/auth/core";
import { emailShell, sendEmail } from "@/lib/auth/delivery";
import { currentUser } from "@/lib/auth/flows";
import { body, fail, json, rateLimit } from "@/lib/auth/http";
import { snapshot } from "@/lib/live/server-store";
import { scopedStore } from "@/lib/live/store-context";

const dh = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;

/** POST {entryId} → emails an itemised receipt to the signed-in user's verified email. */
export async function POST(req: Request) {
  const b = await body(req, "receipts");
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  if (!user.email || !user.emailVerified) return fail("Sign in with your email to receive receipts", 403);
  const limited = rateLimit(req, `receipt-mail:${user.id}`, 10, 3600_000);
  if (limited) return limited;

  const { state } = await snapshot(await scopedStore(req, session));
  const e = state.entries.find((x) => x.id === b.data.entryId);
  const customerId = session?.customerId ?? user.customerId;
  if (!e || e.customerId !== customerId) return fail("Receipt not found", 404);

  const lines = e.lines?.length ? e.lines : [{ name: e.items || (e.kind === "credit" ? "On credit" : e.kind === "topup" ? "Wallet top-up" : "Payment"), qty: 1, price: e.amount }];
  const code = receiptCode(e);
  const when = new Date(e.createdAt);
  const date = `${when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" })} · ${when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" })}`;
  const shop = state.merchant.name;
  const status = e.status === "signed" ? "Signed" : e.status === "settled" ? "Paid" : e.status === "pending" ? "Waiting for your signature" : e.status === "queued" ? "Queued (offline)" : "Refused";

  const rows = lines.map((l) => `<tr><td style="padding:8px 0;border-bottom:1px dashed #e6e0d4;font-size:14px">${escapeHtml(l.name)}${l.qty > 1 ? ` <span style="color:#7a7568">×${l.qty}</span>` : ""}</td><td align="right" style="padding:8px 0;border-bottom:1px dashed #e6e0d4;font-size:14px;font-variant-numeric:tabular-nums">${dh(l.qty * l.price)}</td></tr>`).join("");
  const html = emailShell(
    `Receipt from ${shop}`,
    `<p style="margin:0;font-size:17px;font-weight:600">${escapeHtml(shop)}</p>
<p style="margin:2px 0 0;font-size:13px;color:#7a7568">${escapeHtml(state.merchant.city)}</p>
<p style="margin:14px 0 0;font-size:12px;color:#7a7568;font-family:ui-monospace,Menlo,Consolas,monospace">No. ${code} · ${escapeHtml(date)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border-top:1px dashed #e6e0d4">${rows}
<tr><td style="padding:12px 0 0;font-size:16px;font-weight:700">Total</td><td align="right" style="padding:12px 0 0;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums">${dh(e.amount)}</td></tr></table>
<p style="margin:16px 0 0;font-size:13px;color:#4a4740">${escapeHtml(status)}${e.signedWith ? ` by ${escapeHtml(e.signedWith)}` : ""}. Receipt code <b>${code}</b>.</p>`,
  );
  const text = `${shop}, receipt ${code}, ${date}\n${lines.map((l) => `${l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}: ${dh(l.qty * l.price)}`).join("\n")}\nTotal: ${dh(e.amount)} (${status})`;

  const sent = await sendEmail(user.email, `Your receipt from ${shop}: ${dh(e.amount)}`, html, text);
  const sentTo = maskEmail(user.email);
  return json({ ok: true, sentTo, ...(sent ? {} : { preview: { channel: "email", to: sentTo, message: text, code: "" } }) });
}
