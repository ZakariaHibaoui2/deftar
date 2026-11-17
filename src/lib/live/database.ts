import "server-only";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { LiveState } from "./model";
import type { LiveEvent } from "./events";

const globalDB = globalThis as unknown as { __dafterDB?: DatabaseSync };
export function database() {
  if (!globalDB.__dafterDB) {
    const dir = process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data");
    mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(path.join(dir, "dafter.sqlite"));
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS ledger_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, amount REAL NOT NULL, created_at INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS transaction_events (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, ok INTEGER NOT NULL, summary TEXT NOT NULL, customer_id TEXT, amount REAL);
      CREATE INDEX IF NOT EXISTS tx_created ON transactions(created_at DESC);
      CREATE INDEX IF NOT EXISTS event_created ON transaction_events(at DESC);
      CREATE TABLE IF NOT EXISTS audit_chain (seq INTEGER PRIMARY KEY AUTOINCREMENT, entry_id TEXT NOT NULL, at INTEGER NOT NULL, payload_hash TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS chain_entry ON audit_chain(entry_id, seq DESC);`);
    globalDB.__dafterDB = db;
  }
  return globalDB.__dafterDB;
}

export function loadLedger(): { state: LiveState; events: LiveEvent[] } | null {
  const row = database().prepare("SELECT payload FROM ledger_snapshot WHERE id=1").get() as { payload: string } | undefined;
  return row ? JSON.parse(row.payload) : null;
}

/** Snapshot, transaction records and the audit event commit together before clients are notified. */
export function commitLedger(state: LiveState, events: LiveEvent[], event?: LiveEvent) {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT OR REPLACE INTO ledger_snapshot VALUES (1, ?)").run(JSON.stringify({ state, events }));
    const insert = db.prepare("INSERT OR REPLACE INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const e of state.entries) insert.run(e.id, e.customerId, e.kind, e.status, e.amount, e.createdAt, JSON.stringify({ ...e, customerName: state.customers.find((c) => c.id === e.customerId)?.name }));
    appendChain(db, state.entries);
    if (event) db.prepare("INSERT INTO transaction_events(at,action,ok,summary,customer_id,amount) VALUES(?,?,?,?,?,?)")
      .run(event.at, event.type, event.ok ? 1 : 0, event.summary, event.customerId ?? null, event.amount ?? null);
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}

export function readDatabase() {
  const db = database();
  return {
    transactions: db.prepare("SELECT id, customer_id, kind, status, amount, created_at, payload FROM transactions ORDER BY created_at DESC LIMIT 500").all().map((r) => ({ ...r, entry: JSON.parse(r.payload as string), payload: undefined })),
    events: db.prepare("SELECT * FROM transaction_events ORDER BY id DESC LIMIT 200").all(),
    count: (db.prepare("SELECT COUNT(*) AS n FROM transactions").get() as { n: number }).n,
  };
}

/* ------------------------------------------------------------------ */
/* Tamper-evident audit chain                                          */
/* ------------------------------------------------------------------ */
// Every new ledger line, and every change to one (signed, settled…), appends a link:
//   payload_hash = SHA-256(canonical JSON of the line)
//   hash         = SHA-256(prev_hash | entry_id | at | payload_hash)
// Editing any stored line, or any link, breaks the chain from that point: verifyChain() names it.

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const GENESIS = "0".repeat(64);
/** Stable JSON of a ledger line: the fields that matter, keys sorted, display-only fields dropped. */
export function canonical(e: Record<string, unknown>) {
  const { customerName: _drop, ...rest } = e; // eslint-disable-line @typescript-eslint/no-unused-vars
  return JSON.stringify(Object.keys(rest).sort().reduce((o, k) => { o[k] = rest[k]; return o; }, {} as Record<string, unknown>));
}
const linkHash = (prev: string, id: string, at: number, ph: string) => sha(`${prev}|${id}|${at}|${ph}`);

function appendChain(db: DatabaseSync, entries: LiveState["entries"]) {
  const last = db.prepare("SELECT hash FROM audit_chain ORDER BY seq DESC LIMIT 1").get() as { hash: string } | undefined;
  let prev = last?.hash ?? GENESIS;
  const latest = new Map((db.prepare("SELECT entry_id, payload_hash FROM audit_chain WHERE seq IN (SELECT MAX(seq) FROM audit_chain GROUP BY entry_id)").all() as { entry_id: string; payload_hash: string }[]).map((r) => [r.entry_id, r.payload_hash]));
  const add = db.prepare("INSERT INTO audit_chain(entry_id, at, payload_hash, prev_hash, hash) VALUES (?,?,?,?,?)");
  const now = Date.now();
  // oldest first, so the chain reads in ledger order
  for (const e of [...entries].sort((a, b) => a.createdAt - b.createdAt)) {
    const ph = sha(canonical(e as unknown as Record<string, unknown>));
    if (latest.get(e.id) === ph) continue;
    const h = linkHash(prev, e.id, now, ph);
    add.run(e.id, now, ph, prev, h);
    prev = h;
  }
}

export type ChainReport = { ok: boolean; links: number; lines: number; head: string; checkedAt: number; broken?: { kind: "link" | "record"; entryId: string; seq?: number; expected: string; found: string } };

/** Recomputes every link, then checks each stored line against its latest link. */
export function verifyChain(): ChainReport {
  const db = database();
  const rows = db.prepare("SELECT seq, entry_id, at, payload_hash, prev_hash, hash FROM audit_chain ORDER BY seq").all() as { seq: number; entry_id: string; at: number; payload_hash: string; prev_hash: string; hash: string }[];
  let prev = GENESIS;
  const latest = new Map<string, string>();
  for (const r of rows) {
    const h = linkHash(prev, r.entry_id, r.at, r.payload_hash);
    if (r.prev_hash !== prev || r.hash !== h) return { ok: false, links: rows.length, lines: latest.size, head: prev, checkedAt: Date.now(), broken: { kind: "link", entryId: r.entry_id, seq: r.seq, expected: h, found: r.hash } };
    latest.set(r.entry_id, r.payload_hash);
    prev = r.hash;
  }
  const tx = db.prepare("SELECT id, payload FROM transactions").all() as { id: string; payload: string }[];
  for (const t of tx) {
    const want = latest.get(t.id);
    if (!want) continue;
    const got = sha(canonical(JSON.parse(t.payload)));
    if (got !== want) return { ok: false, links: rows.length, lines: latest.size, head: prev, checkedAt: Date.now(), broken: { kind: "record", entryId: t.id, expected: want, found: got } };
  }
  return { ok: true, links: rows.length, lines: latest.size, head: prev, checkedAt: Date.now() };
}

/** Demo only: edits one stored amount behind the app's back, the way an insider would. */
export function tamperForDemo(): string | null {
  const db = database();
  const row = db.prepare("SELECT id, payload FROM transactions WHERE kind='credit' ORDER BY created_at DESC LIMIT 1").get() as { id: string; payload: string } | undefined;
  if (!row) return null;
  const e = JSON.parse(row.payload);
  e.amount = Math.round((e.amount * 0.5) * 100) / 100; // "halve the debt"
  db.prepare("UPDATE transactions SET payload=?, amount=? WHERE id=?").run(JSON.stringify(e), e.amount, row.id);
  return row.id;
}

/** Puts a tampered record back from the ledger snapshot (the source of truth) so the demo can continue. */
export function repairFromSnapshot(state: LiveState) {
  const db = database();
  const up = db.prepare("UPDATE transactions SET payload=?, amount=? WHERE id=?");
  for (const e of state.entries) up.run(JSON.stringify({ ...e, customerName: state.customers.find((c) => c.id === e.customerId)?.name }), e.amount, e.id);
}
