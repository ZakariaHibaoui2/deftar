import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { snapshot } from "@/lib/live/server-store";
import { scopedStore } from "@/lib/live/store-context";
import { repairFromSnapshot, tamperForDemo, verifyChain } from "@/lib/live/database";

/** GET → verify the SHA-256 audit chain. POST {action:"tamper"|"repair"} → admin-only demo of tamper detection. */
export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s?.admin && !s?.shop && !s?.customerId) return Response.json({ ok: false, error: "Please sign in" }, { status: 401 });
  await snapshot(await scopedStore(req, s));
  return Response.json({ ok: true, report: verifyChain() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s?.admin) return Response.json({ ok: false, error: "Not allowed for this account" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const snap = await snapshot(await scopedStore(req, s));
  if (body.action === "tamper") return Response.json({ ok: true, tampered: tamperForDemo(), report: verifyChain() });
  if (body.action === "repair") { repairFromSnapshot(snap.state); return Response.json({ ok: true, report: verifyChain() }); }
  return Response.json({ ok: false, error: "Invalid action" }, { status: 400 });
}
