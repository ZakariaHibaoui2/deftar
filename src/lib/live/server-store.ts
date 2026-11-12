import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { applyAction, seedState, type Action, type LiveState } from "./model";
import { summarize, type LiveEvent, type Snapshot } from "./events";

type Listener = (snap: Snapshot) => void;
type Store = { state: LiveState; events: LiveEvent[]; seq: number; listeners: Set<Listener>; saveTimer?: NodeJS.Timeout; loaded: Promise<void> };

const FILE = path.join(process.cwd(), ".data", "live.json");
const TYPES = new Set<Action["type"]>(["addCredit", "topUp", "sign", "reject", "pay", "sync", "addCustomer", "setLimit", "simulateFraud", "resolveFraud", "acceptOffer", "reset"]);

const g = globalThis as unknown as { __dafterLive?: Store };

function store(): Store {
  if (!g.__dafterLive) {
    const s: Store = { state: seedState(Date.now()), events: [], seq: 0, listeners: new Set(), loaded: Promise.resolve() };
    s.loaded = fs
      .readFile(FILE, "utf8")
      .then((raw) => {
        const data = JSON.parse(raw) as { state?: LiveState; events?: LiveEvent[] };
        // data saved before wallets existed is replaced by fresh demo data
        if (data.state?.customers && data.state.entries && data.state.customers.every((c) => typeof c.wallet === "number")) s.state = data.state;
        if (Array.isArray(data.events)) { s.events = data.events.slice(-200); s.seq = s.events.at(-1)?.seq ?? 0; }
      })
      .catch(() => {});
    g.__dafterLive = s;
  }
  return g.__dafterLive;
}

function save(s: Store) {
  clearTimeout(s.saveTimer);
  s.saveTimer = setTimeout(async () => {
    try {
      await fs.mkdir(path.dirname(FILE), { recursive: true });
      const tmp = FILE + ".tmp";
      await fs.writeFile(tmp, JSON.stringify({ state: s.state, events: s.events }), "utf8");
      await fs.rename(tmp, FILE);
    } catch (e) {
      console.error("[dafter] save failed", e);
    }
  }, 200);
}

export async function snapshot(): Promise<Snapshot> {
  const s = store();
  await s.loaded;
  return { state: s.state, events: s.events.slice(-60) };
}

/** Shape check before anything reaches the reducer. */
export function validate(a: unknown): a is Action {
  if (!a || typeof a !== "object") return false;
  const t = (a as { type?: unknown }).type;
  if (typeof t !== "string" || !TYPES.has(t as Action["type"])) return false;
  for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
    if (typeof v === "string" && v.length > 200) return false;
    if (k === "lines") {
      // itemised receipt: up to 30 lines of { name, qty, price }
      if (!Array.isArray(v) || v.length > 30) return false;
      for (const l of v) {
        if (!l || typeof l !== "object") return false;
        const { name, qty, price } = l as Record<string, unknown>;
        if (typeof name !== "string" || name.length > 40 || typeof qty !== "number" || typeof price !== "number") return false;
      }
      continue;
    }
    if (v !== null && typeof v === "object") return false;
  }
  return true;
}

export async function dispatch(a: Action): Promise<{ ok: boolean; error?: string; state: LiveState }> {
  const s = store();
  await s.loaded;
  const res = applyAction(s.state, a, Date.now());
  const ok = !res.error;
  if (ok) s.state = res.state;
  const ev: LiveEvent = { seq: ++s.seq, at: Date.now(), type: a.type, ok, error: res.error, ...summarize(a, s.state, ok, res.error) };
  s.events.push(ev);
  if (s.events.length > 200) s.events.splice(0, s.events.length - 200);
  if (ok) save(s);
  const snap = { state: s.state, events: s.events.slice(-60) };
  for (const l of s.listeners) {
    try { l(snap); } catch { /* listener gone */ }
  }
  return { ok, error: res.error, state: s.state };
}

export function subscribe(l: Listener) {
  const s = store();
  s.listeners.add(l);
  return () => s.listeners.delete(l);
}
