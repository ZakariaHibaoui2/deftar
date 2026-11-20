import { hashSecret, isConsoleCode, verifySecret } from "@/lib/auth/core";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { currentUser } from "@/lib/auth/flows";
import { mutate } from "@/lib/auth/store";
import { storeOfOwner } from "@/lib/live/server-store";
import { mail } from "@/lib/notify/hooks";
import { needPin, pinFresh } from "@/lib/auth/devices";

/** GET → whether this shop owner has set a console code. POST {code, current?} → sets or changes it (6 to 32 characters). */
export async function GET(req: Request) {
  const { user } = await currentUser(req);
  if (!user || !(await storeOfOwner(user.id))) return fail("Shop owners only", 403);
  return json({ ok: true, hasCode: !!user.consoleCodeHash });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!user || !(await storeOfOwner(user.id))) return fail("Shop owners only", 403);
  if (!pinFresh(session)) return needPin();
  if (!isConsoleCode(b.data.code)) return fail("Choose a code of 6 to 32 characters");
  // changing an existing code needs the current one
  if (user.consoleCodeHash && !verifySecret(b.data.current, user.consoleCodeHash, user.consoleCodeSalt ?? "")) return fail("Your current console code is wrong", 401);
  const { hash, salt } = hashSecret(String(b.data.code));
  await mutate((d) => { const u = d.users.find((x) => x.id === user.id); if (u) { u.consoleCodeHash = hash; u.consoleCodeSalt = salt; } });
  mail({ uid: user.id }, "security", { what: "signin", detail: "admin console code set", at: Date.now() }, `console-code:${user.id}:${Date.now()}`);
  return json({ ok: true });
}
