import { body, json } from "@/lib/auth/http";
import { clearCookie, getSession, sessionCookie } from "@/lib/auth/session";
import { mutate } from "@/lib/auth/store";

/** POST {scope: "all"|"customer"|"staff"} (default all). */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const scope = b.data.scope === "customer" || b.data.scope === "staff" ? b.data.scope : "all";
  const s = await getSession(req);
  const forget = async () => { if (s?.uid && s.sid) await mutate((d) => { const u = d.users.find((x) => x.id === s.uid); if (u) u.sessions = (u.sessions ?? []).filter((x) => x.sid !== s.sid); }); };
  if (!s || scope === "all") { await forget(); return json({ ok: true }, 200, clearCookie(req)); }
  // the shop is tied to the owner's own account: leaving the shop signs that account out
  const next = scope === "customer" ? { admin: s.admin, ...(s.shop ? { uid: s.uid } : {}) } : s.shop ? { customerId: undefined } : { uid: s.uid, customerId: s.customerId };
  if (!next.uid) await forget();
  return json({ ok: true }, 200, await sessionCookie(req, next, { keep: s }));
}
