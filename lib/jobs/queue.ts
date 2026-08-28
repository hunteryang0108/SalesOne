/**
 * DB job queue（取代 Vercel 的 waitUntil）。
 * Webhook 只負責 insert，重活全部在 worker。SPEC.md §6。
 */
import { getDb, q } from '@/lib/db/client';

export type JobKind = 'line_event' | 'vision' | 'transcribe';
export type JobStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

export interface Job {
  id: number;
  kind: JobKind;
  payload: Record<string, unknown>;
  status: JobStatus;
  attempts: number;
  last_error: string | null;
  run_after: string;
  created_at: string;
}

export const MAX_ATTEMPTS = 5;

export async function enqueue(kind: JobKind, payload: Record<string, unknown>): Promise<number> {
  const rows = await q<{ id: number }>(
    'insert into jobs (kind, payload) values ($1,$2) returning id',
    [kind, JSON.stringify(payload)],
  );
  return rows[0].id;
}

/** 取一筆待處理的 job 並標成 RUNNING。多個 worker 同時跑也不會搶到同一筆。 */
export async function claimNext(): Promise<Job | null> {
  const db = getDb();
  return db.tx(async (t) => {
    const r = await t.query<Job>(
      `select * from jobs
       where status = 'PENDING' and run_after <= now()
       order by id
       for update skip locked
       limit 1`,
    );
    const job = r.rows[0];
    if (!job) return null;
    await t.query(`update jobs set status = 'RUNNING' where id = $1`, [job.id]);
    return job;
  });
}

export async function complete(id: number): Promise<void> {
  await q(`update jobs set status = 'DONE', last_error = null where id = $1`, [id]);
}

/** 失敗：attempts+1、指數退避重排；超過上限就標 FAILED。 */
export async function fail(job: Job, error: unknown): Promise<void> {
  const attempts = job.attempts + 1;
  const message = error instanceof Error ? error.message : String(error);
  if (attempts >= MAX_ATTEMPTS) {
    await q(`update jobs set status = 'FAILED', attempts = $2, last_error = $3 where id = $1`, [job.id, attempts, message]);
    return;
  }
  const backoffSeconds = Math.min(300, 2 ** attempts * 5);
  await q(
    `update jobs set status = 'PENDING', attempts = $2, last_error = $3,
            run_after = now() + ($4 || ' seconds')::interval
     where id = $1`,
    [job.id, attempts, message, String(backoffSeconds)],
  );
}

export async function jobStats(): Promise<Record<JobStatus, number>> {
  const rows = await q<{ status: JobStatus; n: string }>('select status, count(*)::text as n from jobs group by status');
  const out = { PENDING: 0, RUNNING: 0, DONE: 0, FAILED: 0 } as Record<JobStatus, number>;
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

/** worker 啟動時把上一輪掛掉留下的 RUNNING 收回來。 */
export async function requeueStale(olderThanMinutes = 10): Promise<number> {
  const rows = await q<{ id: number }>(
    `update jobs set status = 'PENDING'
     where status = 'RUNNING' and created_at < now() - ($1 || ' minutes')::interval
     returning id`,
    [String(olderThanMinutes)],
  );
  return rows.length;
}
