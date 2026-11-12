import { connection } from "next/server";
import { dispatch, validate } from "@/lib/live/server-store";

const hits = new Map<string, number[]>();

export async function POST(req: Request) {
  await connection();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10_000);
  if (recent.length >= 40) return Response.json({ ok: false, error: "Too many actions, slow down" }, { status: 429 });
  hits.set(ip, [...recent, now]);

  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 }); }
  const action = (body as { action?: unknown })?.action;
  if (!validate(action)) return Response.json({ ok: false, error: "Invalid action" }, { status: 400 });
  const res = await dispatch(action);
  return Response.json(res.ok ? { ok: true, state: res.state } : { ok: false, error: res.error }, { status: res.ok ? 200 : 422, headers: { "Cache-Control": "no-store" } });
}
