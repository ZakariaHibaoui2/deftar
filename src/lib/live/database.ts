import "server-only";
import { DatabaseSync } from "node:sqlite";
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
      CREATE INDEX IF NOT EXISTS event_created ON transaction_events(at DESC);`);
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
