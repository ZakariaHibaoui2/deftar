"use client";

import { useSyncExternalStore } from "react";
import { applyAction, type Action, type LiveState } from "./model";
import type { LiveEvent, Snapshot } from "./events";

type ClientState = {
  state: LiveState | null;
  events: LiveEvent[];
  connected: boolean;
  netOnline: boolean;
  forcedOffline: boolean;
  queue: Action[];
};

const QKEY = "dafter-queue";
const OKEY = "dafter-offline";

let cs: ClientState = { state: null, events: [], connected: false, netOnline: true, forcedOffline: false, queue: [] };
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
  es = new EventSource("/api/live/stream");
  es.addEventListener("state", (e) => {
    retry = 0;
    lastMsg = Date.now();
    const snap = JSON.parse((e as MessageEvent).data) as Snapshot;
    set({ state: withQueue(snap.state), events: snap.events, connected: true });
  });
  es.onerror = () => {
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

async function post(a: Action): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch("/api/live/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: a }) });
    const j = (await r.json()) as { ok: boolean; error?: string; state?: LiveState };
    if (j.ok && j.state) set({ state: withQueue(j.state) });
    return { ok: j.ok, error: j.error };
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
  cs = { ...cs, queue, forcedOffline: forced, netOnline: navigator.onLine };
  fetch("/api/live/state", { cache: "no-store" })
    .then((r) => r.json())
    .then((snap: Snapshot) => set({ state: withQueue(snap.state), events: snap.events }))
    .catch(() => {});
  connect();
  pollTimer = setInterval(() => {
    if (cs.forcedOffline || Date.now() - lastMsg < 5000) return;
    fetch("/api/live/state", { cache: "no-store" }).then((r) => r.json()).then((snap: Snapshot) => set({ state: withQueue(snap.state), events: snap.events, connected: true })).catch(() => {});
  }, 2000);
  window.addEventListener("online", () => { set({ netOnline: true }); connect(); flush(); });
  window.addEventListener("offline", () => set({ netOnline: false }));
  if (!forced) flush();
}

export function setForcedOffline(v: boolean) {
  try { localStorage.setItem(OKEY, v ? "1" : "0"); } catch { /* ignore */ }
  set({ forcedOffline: v });
  if (v) disconnect();
  else { connect(); flush(); }
}

export async function send(a: Action): Promise<{ ok: boolean; error?: string }> {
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
const server: ClientState = { state: null, events: [], connected: false, netOnline: true, forcedOffline: false, queue: [] };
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
    send,
  };
}
