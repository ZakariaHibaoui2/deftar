import "server-only";

type Extra = Record<string, unknown>;

export function json(body: { ok: boolean; error?: string } & Extra, status = 200, setCookie?: string | string[]) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const c of [setCookie ?? []].flat()) headers.append("Set-Cookie", c);
  return Response.json(body, { status, headers });
}

export const fail = (error: string, status = 400, extra: Extra = {}) => json({ ok: false, error, ...extra }, status);

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

const g = globalThis as unknown as { __dafterHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__dafterHits ??= new Map<string, number[]>());

/** Sliding-window limiter, per IP and bucket. Returns a 429 Response when over the limit. */
export function rateLimit(req: Request, bucket = "auth", max = 30, windowMs = 60_000): Response | null {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    const retry = Math.ceil((windowMs - (now - recent[0])) / 1000);
    return json({ ok: false, error: "Too many requests, slow down", retryAfter: retry }, 429);
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return null;
}

/** Blocks cross-site POSTs (defence in depth on top of SameSite=Lax). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients / same-origin navigations
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Common POST preamble: origin check, rate limit, JSON object body. */
export async function body(req: Request, bucket = "auth"): Promise<{ data: Record<string, unknown> } | { res: Response }> {
  if (!sameOrigin(req)) return { res: fail("Cross-site request refused", 403) };
  const limited = rateLimit(req, bucket);
  if (limited) return { res: limited };
  const text = await req.text().catch(() => "");
  if (text.length > 8192) return { res: fail("Request too large", 413) };
  if (!text.trim()) return { data: {} };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { res: fail("Invalid JSON") };
    return { data: parsed as Record<string, unknown> };
  } catch {
    return { res: fail("Invalid JSON") };
  }
}

export const str = (v: unknown, max = 200) => (typeof v === "string" && v.length <= max ? v : undefined);
