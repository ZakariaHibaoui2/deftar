/** Node 24 runtime API; this project still consumes the Node 20 compatibility type bundle. */
declare module "node:sqlite" {
  type SQLValue = string | number | bigint | null | Uint8Array;
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): {
      run(...values: SQLValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
      get(...values: SQLValue[]): Record<string, SQLValue> | undefined;
      all(...values: SQLValue[]): Record<string, SQLValue>[];
    };
  }
}
