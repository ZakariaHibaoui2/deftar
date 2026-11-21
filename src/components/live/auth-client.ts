"use client";

import { confirmLogout } from "./confirm-logout";

import { useCallback, useEffect, useState } from "react";

export type Card = { id: string; brand: "visa" | "mastercard" | "cmi" | "other"; last4: string; exp: string; holder: string; addedAt?: number };
export type PublicUser = { id: string; name: string; email?: string; phone?: string; emailVerified: boolean; phoneVerified: boolean; customerId: string; cards: Card[]; hasPin: boolean; accountType?: "PERSONAL" | "CLOSE_ELDER"; elderName?: string };
export type Preview = { channel: "sms" | "email"; to: string; message: string; code: string };
/** One of the customer's shops: their karné there and the balance they owe that shop. */
export type MyStore = { id: string; name: string; city: string; balance: number; limit: number; wallet: number; pending: number; fresh?: boolean };
export type Me = { user: PublicUser | null; customerId: string | null; shop: boolean; admin: boolean; storeOpen: boolean; ownStore?: string | null; stores?: MyStore[] };

/** POST JSON to our API; always resolves to { ok, error?, ...data }. */
export async function api<T = Record<string, unknown>>(path: string, body?: unknown, retried = false): Promise<{ ok: boolean; error?: string } & T> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}), credentials: "same-origin" });
    const j = await r.json().catch(() => ({}));
    // money-moving / account-changing after a fingerprint or code sign-in: confirm the PIN, then carry on
    if (j.needPin && !retried) {
      const { confirmPin } = await import("./pin-check");
      if (await confirmPin()) return api<T>(path, body, true);
      return { ok: false, error: "Cancelled" } as { ok: boolean; error?: string } & T;
    }
    return { ok: r.ok && j.ok !== false, ...j } as { ok: boolean; error?: string } & T;
  } catch {
    return { ok: false, error: "Can't reach the server" } as { ok: boolean; error?: string } & T;
  }
}

export async function fetchMe(): Promise<Me> {
  try {
    const r = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
    const j = await r.json();
    return { user: j.user ?? null, customerId: j.customerId || j.user?.customerId || null, shop: !!j.shop, admin: !!j.admin, storeOpen: !!j.storeOpen };
  } catch {
    return { user: null, customerId: null, shop: false, admin: false, storeOpen: false };
  }
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const refresh = useCallback(async () => { const m = await fetchMe(); setMe(m); return m; }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { me, refresh };
}

/** Signs out after a confirmation ("Log out of Deftar?"), so a mistaken tap never signs anyone out. */
export async function logout(scope: "all" | "customer" | "staff" = "all", opts: { confirm?: boolean } = {}) {
  if (opts.confirm !== false && !(await confirmLogout())) return;
  await api("/api/auth/logout", { scope });
  try { localStorage.removeItem("dafter-me"); localStorage.removeItem("dafter-shop"); localStorage.removeItem("dafter-admin"); } catch { /* ignore */ }
  window.location.assign("/login");
}

export const brandLabel = (b: Card["brand"]) => ({ visa: "Visa", mastercard: "Mastercard", cmi: "CMI", other: "Card" })[b];

/**
 * The phone's back button inside the app used to leave it (to the sign-in screen), which felt like being logged out.
 * Now "back" from the app's main screen asks "Are you sure you want to log out?": Yes logs out, No stays.
 */
export function useBackButtonLogout(scope: "customer" | "staff") {
  useEffect(() => {
    const guard = () => window.history.pushState({ dafterGuard: true }, "", window.location.href);
    guard();
    let asking = false;
    const onPop = async () => {
      if (asking) return;
      asking = true;
      const yes = await confirmLogout();
      asking = false;
      if (yes) void logout(scope, { confirm: false });
      else guard();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [scope]);
}
