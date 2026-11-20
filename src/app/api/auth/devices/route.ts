import { currentUser } from "@/lib/auth/flows";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { mutate } from "@/lib/auth/store";
import { sessionCookie } from "@/lib/auth/session";
import { logEvent } from "@/lib/auth/devices";

/** GET -> this account's signed-in devices and recent sign-in history. */
export async function GET(req: Request) {
  const { session, user } = await currentUser(req);
  if (!session?.uid || !user) return fail("Please sign in", 401);
  const devices = (user.sessions ?? []).map((d) => ({ sid: d.sid, device: d.device, method: d.method, createdAt: d.createdAt, current: d.sid === session.sid }));
  // sign-ins from before this list existed aren't in it until "sign out other devices" is used once
  return json({ ok: true, devices, events: (user.events ?? []).slice(0, 12), olderUnlisted: !user.sessionsResetAt });
}

/** POST {action: "signout-others"} or {action: "signout", sid} -> those devices are signed out right away. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!session?.uid || !user) return fail("Please sign in", 401);
  const action = b.data.action;
  if (action !== "signout-others" && action !== "signout") return fail("Unknown action");
  const sid = typeof b.data.sid === "string" ? b.data.sid : "";
  if (action === "signout" && (!sid || sid === session.sid)) return fail("Use Log out to leave this device");
  let removed = 0;
  await mutate((d, now) => {
    const u = d.users.find((x) => x.id === user.id);
    if (!u) return;
    const before = (u.sessions ?? []).length;
    if (action === "signout-others") {
      u.sessions = (u.sessions ?? []).filter((x) => x.sid === session.sid);
      u.sessionsResetAt = now; // older cookies without a device id stop working too
      logEvent(u, { at: now, kind: "signout_others" });
    } else {
      const gone = (u.sessions ?? []).find((x) => x.sid === sid);
      u.sessions = (u.sessions ?? []).filter((x) => x.sid !== sid);
      if (gone) logEvent(u, { at: now, kind: "signout_device", device: gone.device });
    }
    removed = before - (u.sessions ?? []).length;
  });
  // this device keeps working (one signed in before device ids existed gets its id now)
  const cookie = !session.sid ? await sessionCookie(req, { uid: session.uid, customerId: session.customerId, admin: session.admin }, { keep: session }) : undefined;
  return json({ ok: true, removed }, 200, cookie);
}
