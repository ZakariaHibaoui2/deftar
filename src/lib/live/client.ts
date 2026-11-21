"use client";

import { useSyncExternalStore } from "react";
import { type Action, type LiveState } from "./model";
import { applyWithRewards as applyAction } from "./rewards-agent";
import type { LiveEvent, Snapshot } from "./events";

type ClientState = {
  state: LiveState | null;
  events: LiveEvent[];
  connected: boolean;
  netOnline: boolean;
  forcedOffline: boolean;
  queue: Action[];
  /** the shop this screen shows (chosen by the server when the screen didn't pick one) */
  storeId: string | null;
};

const QKEY = "dafter-queue";
const OKEY = "dafter-offline";
/** the customer app remembers which of their shops is open */
const SKEY = "dafter-store";

let cs: ClientState = { state: null, events: [], connected: false, netOnline: true, forcedOffline: false, queue: [], storeId: null };
/** the shop asked for in requests: only customer screens choose one; shop screens always get the owner's own shop */
let wanted: string | null = null;
const q = () => (wanted ? `?store=${encodeURIComponent(wanted)}` : "");
type Snap = Snapshot & { storeId?: string | null };
const listeners = new Set<() => void>();
let started = false;
let es: EventSource | null = null;
let retry = 0;
let flushing = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastMsg = 0;

const emit = () => listeners.forEach((l) => l());
const set = (p: Partial<ClientState>) => { cs = { ...cs, ...p }; emit(); };
const isOffline = () => !cs.netOnline || cs.forcedOffline;

function persistQueue() {
  try { localStorage.setItem(QKEY, JSON.stringify(cs.queue)); } catch { /* private mode */ }
}

/** Server truth + any still-queued offline actions replayed on top. */
function withQueue(server: LiveState): LiveState {
  let s = server;
  for (const a of cs.queue) s = applyAction(s, a, Date.now()).state;
  return s;
}

function connect() {
  if (es || typeof EventSource === "undefined" || cs.forcedOffline) return;
  const src = new EventSource(`/api/live/stream${q()}`);
  es = src;
  src.addEventListener("state", (e) => {
    if (es !== src) return; // an old stream after a shop switch
    retry = 0;
    lastMsg = Date.now();
    const snap = JSON.parse((e as MessageEvent).data) as Snap;
    set({ state: withQueue(snap.state), events: snap.events, connected: true, storeId: snap.storeId ?? null });
  });
  src.onerror = () => {
    if (es !== src) return;
    es?.close();
    es = null;
    set({ connected: false });
    const wait = Math.min(15000, 800 * 2 ** retry++);
    setTimeout(connect, wait);
  };
}

function disconnect() {
  es?.close();
  es = null;
  set({ connected: false });
}

/** elderPreview: the counter SMS shown on screen, only on a test server where codes can't be delivered (never in production). */
export type SendResult = { ok: boolean; error?: string; pickupCode?: string; elderPreview?: { to: string; message: string; channel?: "sms" | "whatsapp"; imageUrl?: string } };

async function post(a: Action, retried = false): Promise<SendResult> {
  try {
    const r = await fetch(`/api/live/action${q()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: a }) });
    const j = (await r.json()) as { ok: boolean; error?: string; state?: LiveState; needPin?: boolean; pickupCode?: string; elderOtp?: { preview?: { to: string; message: string; channel?: "sms" | "whatsapp"; imageUrl?: string } } };
    // money-moving after a fingerprint or code sign-in: confirm the PIN, then carry on
    if (j.needPin && !retried) {
      const { confirmPin } = await import("@/components/live/pin-check");
      return (await confirmPin()) ? post(a, true) : { ok: false, error: "Cancelled" };
    }
    if (j.ok && j.state) set({ state: withQueue(j.state) });
    return { ok: j.ok, error: j.error, pickupCode: j.pickupCode, ...(j.elderOtp?.preview ? { elderPreview: { to: j.elderOtp.preview.to, message: j.elderOtp.preview.message, channel: j.elderOtp.preview.channel, imageUrl: j.elderOtp.preview.imageUrl } } : {}) };
  } catch {
    return { ok: false, error: "Can't reach the server" };
  }
}

async function flush() {
  if (flushing || isOffline() || !cs.queue.length) return;
  flushing = true;
  while (cs.queue.length && !isOffline()) {
    const [a, ...rest] = cs.queue;
    const res = await post({ ...a, offline: true } as Action);
    if (!res.ok && res.error === "Can't reach the server") break;
    cs = { ...cs, queue: rest };
    persistQueue();
    emit();
  }
  if (!cs.queue.length) await post({ type: "sync" });
  flushing = false;
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  let queue: Action[] = [];
  let forced = false;
  try {
    queue = JSON.parse(localStorage.getItem(QKEY) || "[]");
    forced = localStorage.getItem(OKEY) === "1";
  } catch { /* ignore */ }
  // customer screens open the shop chosen last time; shop screens never send one (the server uses the owner's shop)
  const path = window.location.pathname;
  if (path === "/c" || path.startsWith("/c/") || path.startsWith("/pay")) {
    try { wanted = localStorage.getItem(SKEY); } catch { /* ignore */ }
  }
  cs = { ...cs, queue, forcedOffline: forced, netOnline: navigator.onLine };
  refetch();
  connect();
  pollTimer = setInterval(() => {
    if (cs.forcedOffline || Date.now() - lastMsg < 5000) return;
    refetch(true);
  }, 2000);
  window.addEventListener("online", () => { set({ netOnline: true }); connect(); flush(); });
  window.addEventListener("offline", () => set({ netOnline: false }));
  if (!forced) flush();
}

function refetch(markConnected = false) {
  const asked = wanted;
  fetch(`/api/live/state${q()}`, { cache: "no-store" })
    .then((r) => r.json())
    .then((snap: Snap) => { if (asked === wanted) set({ state: withQueue(snap.state), events: snap.events, storeId: snap.storeId ?? null, ...(markConnected ? { connected: true } : {}) }); })
    .catch(() => {});
}

/** Customer app: switch to another of my shops (each shop has its own karné and balance). */
export function setStore(id: string) {
  if (id === wanted && cs.storeId === id) return;
  wanted = id;
  try { localStorage.setItem(SKEY, id); } catch { /* ignore */ }
  es?.close();
  es = null;
  set({ state: null, events: [], storeId: id, connected: false });
  refetch();
  connect();
}

export function setForcedOffline(v: boolean) {
  try { localStorage.setItem(OKEY, v ? "1" : "0"); } catch { /* ignore */ }
  set({ forcedOffline: v });
  if (v) disconnect();
  else { connect(); flush(); }
}

export async function send(a: Action): Promise<SendResult> {
  if (isOffline()) {
    if (a.type !== "pay" && a.type !== "addCredit") return { ok: false, error: "You're offline. This needs a connection." };
    if (!cs.state) return { ok: false, error: "Not loaded yet" };
    const queued = { ...a, offline: true } as Action;
    const res = applyAction(cs.state, queued, Date.now());
    if (res.error) return { ok: false, error: res.error };
    cs = { ...cs, state: res.state, queue: [...cs.queue, queued] };
    persistQueue();
    emit();
    return { ok: true };
  }
  return post(a);
}

export function newId(prefix: string): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && "randomUUID" in c && typeof c.randomUUID === "function") {
    try { return `${prefix}-${c.randomUUID()}`; } catch { /* not a secure context */ }
  }
  const rnd = c?.getRandomValues ? Array.from(c.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("") : Math.random().toString(16).slice(2);
  return `${prefix}-${Date.now().toString(36)}-${rnd}`;
}

const subscribe = (l: () => void) => { start(); listeners.add(l); return () => { listeners.delete(l); }; };
const getSnap = () => cs;
const server: ClientState = { state: null, events: [], connected: false, netOnline: true, forcedOffline: false, queue: [], storeId: null };
const getServerSnap = () => server;

export function useLive() {
  const c = useSyncExternalStore(subscribe, getSnap, getServerSnap);
  return {
    state: c.state,
    events: c.events,
    connected: c.connected,
    offline: !c.netOnline || c.forcedOffline,
    forcedOffline: c.forcedOffline,
    setForcedOffline,
    queued: c.queue.length,
    storeId: c.storeId,
    setStore,
    send,
  };
}
