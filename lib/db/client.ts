/**
 * 唯一的 DB 連線層。連 Postgres（DATABASE_URL），沒有第二種模式。
 */
import { Pool, types } from 'pg';

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  /** 執行多段 SQL（migration、reset script）。不接受參數。 */
  exec(sql: string): Promise<void>;
  end(): Promise<void>;
}

/**
 * 型別對應：
 * - date(1082) 一律回 'YYYY-MM-DD' 字串，不要 Date —— 避免 UTC 位移把 8/19 變成 8/18。
 * - int8(20) 回 number；金額是 TWD 元的整數，不會超過 Number.MAX_SAFE_INTEGER。
 */
const DATE_OID = 1082;
const INT8_OID = 20;
types.setTypeParser(DATE_OID, (v: string) => v);
types.setTypeParser(INT8_OID, (v: string) => Number(v));

/**
 * TLS。
 * 預設不指定，交給連線字串自己決定（`?sslmode=require` 之類）——
 * compose 裡的 db 容器走內網明文，硬開 SSL 會連不上。
 *   PGSSL=require  → 開 TLS 但不驗憑證鏈（遠端 hosted Postgres 常用）
 *   PGSSL=strict   → 開 TLS 且驗證憑證
 *   PGSSL=disable  → 明確關掉
 */
function sslOption(): { ssl?: boolean | { rejectUnauthorized: boolean } } {
  switch (process.env.PGSSL) {
    case 'require': return { ssl: { rejectUnauthorized: false } };
    case 'strict': return { ssl: true };
    case 'disable': return { ssl: false };
    default: return {};
  }
}

function createDb(): Db {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) throw new Error('DATABASE_URL 未設定');

  const pool = new Pool({
    connectionString,
    max: Number(process.env.PGPOOL_MAX ?? 10),
    ...sslOption(),
  });

  return {
    async query<T>(text: string, params: unknown[] = []) {
      const r = await pool.query(text, params as never[]);
      return { rows: r.rows as T[], rowCount: r.rowCount ?? r.rows.length };
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const out = await fn({
          async query<R>(text: string, params: unknown[] = []) {
            const r = await client.query(text, params as never[]);
            return { rows: r.rows as R[], rowCount: r.rowCount ?? r.rows.length };
          },
        });
        await client.query('commit');
        return out;
      } catch (err) {
        await client.query('rollback').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async end() {
      await pool.end();
    },
  };
}

// Next.js 的 dev server 會 hot reload 模組，用 globalThis 保住單例避免連線爆掉。
const globalForDb = globalThis as unknown as { __salesone_db?: Db };

export function getDb(): Db {
  globalForDb.__salesone_db ??= createDb();
  return globalForDb.__salesone_db;
}

/** 便利函式：跑一段查詢並直接拿 rows。 */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await getDb().query<T>(text, params);
  return r.rows;
}

/** 便利函式：拿第一列，沒有就 null。 */
export async function q1<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
