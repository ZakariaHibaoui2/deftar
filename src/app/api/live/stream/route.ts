import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { snapshot, subscribe } from "@/lib/live/server-store";
import { storeForRequest } from "@/lib/live/store-context";

export async function GET(req: Request) {
  await connection();
  const storeId = await storeForRequest(req, await getSession(req));
  const enc = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (data: unknown) => {
        try { ctrl.enqueue(enc.encode(`event: state\ndata: ${JSON.stringify(data)}\n\n`)); } catch { cleanup(); }
      };
      try { ctrl.enqueue(enc.encode(`: ${" ".repeat(2048)}

`)); } catch {}
      send({ ...(await snapshot(storeId)), storeId: storeId ?? null });
      const off = storeId ? await subscribe(storeId, (snap) => send({ ...snap, storeId })) : () => {};
      const beat = setInterval(() => {
        try { ctrl.enqueue(enc.encode(`: ping\n\n`)); } catch { cleanup(); }
      }, 15_000);
      cleanup = () => { off(); clearInterval(beat); try { ctrl.close(); } catch {} };
      req.signal.addEventListener("abort", () => cleanup());
    },
    cancel() { cleanup(); },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no", "Content-Encoding": "none" },
  });
}
