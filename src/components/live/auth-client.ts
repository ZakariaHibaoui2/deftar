"use client";

import { useCallback, useEffect, useState } from "react";

export type Card = { id: string; brand: "visa" | "mastercard" | "cmi" | "other"; last4: string; exp: string; holder: string; addedAt?: number };
export type PublicUser = { id: string; name: string; email?: string; phone?: string; emailVerified: boolean; phoneVerified: boolean; customerId: string; cards: Card[]; hasPin: boolean };
export type Preview = { channel: "sms" | "email"; to: string; message: string; code: string };
export type Me = { user: PublicUser | null; customerId: string | null; shop: boolean; admin: boolean };

/** POST JSON to our API; always resolves to { ok, error?, ...data }. */
export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ ok: boolean; error?: string } & T> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}), credentials: "same-origin" });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok && j.ok !== false, ...j } as { ok: boolean; error?: string } & T;
  } catch {
    return { ok: false, error: "Can't reach the server" } as { ok: boolean; error?: string } & T;
  }
}

export async function fetchMe(): Promise<Me> {
  try {
    const r = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
    const j = await r.json();
    return { user: j.user ?? null, customerId: j.customerId ?? j.user?.customerId ?? null, shop: !!j.shop, admin: !!j.admin };
  } catch {
    return { user: null, customerId: null, shop: false, admin: false };
  }
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const refresh = useCallback(async () => { const m = await fetchMe(); setMe(m); return m; }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { me, refresh };
}

/** Projector/demo frames (?demo=1 or ?as=) get a demo session for every role. */
export async function ensureDemoSession() {
  await api("/api/auth/demo-wall");
}

export async function logout(scope: "all" | "customer" | "staff" = "all") {
  await api("/api/auth/logout", { scope });
  try { localStorage.removeItem("dafter-me"); localStorage.removeItem("dafter-shop"); localStorage.removeItem("dafter-admin"); } catch { /* ignore */ }
  window.location.assign("/login");
}

export const brandLabel = (b: Card["brand"]) => ({ visa: "Visa", mastercard: "Mastercard", cmi: "CMI", other: "Card" })[b];
