/**
 * Background worker。獨立 process 跑：`npm run worker`，
 * 容器裡是 docker-compose 的 worker service（`node dist/worker.cjs`）。
 */
import { expirePreviews } from '@/lib/db/repositories';
import { claimNext, complete, fail, requeueStale, type Job } from './queue';
import { handleLineEvent } from './handlers/line-event';

const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 1000);
const EXPIRE_EVERY_MS = 60_000;

type Handler = (payload: Record<string, unknown>) => Promise<void>;

const handlers: Record<string, Handler> = {
  line_event: (p) => handleLineEvent(p as never),
  // vision / transcribe 目前由 line_event 內部完成；保留 kind 供 MINI App 上傳時直接排入
  vision: async () => { throw new Error('vision job 尚未由外部排入'); },
  transcribe: async () => { throw new Error('transcribe job 尚未由外部排入'); },
};

export async function processJob(job: Job): Promise<void> {
  const handler = handlers[job.kind];
  if (!handler) throw new Error(`unknown job kind: ${job.kind}`);
  await handler(job.payload);
}

/** 處理完一輪佇列；回傳這一輪處理了幾筆。 */
export async function drain(max = 20): Promise<number> {
  let n = 0;
  for (; n < max; n += 1) {
    const job = await claimNext();
    if (!job) break;
    try {
      await processJob(job);
      await complete(job.id);
      console.log(`[worker] job #${job.id} ${job.kind} done`);
    } catch (err) {
      console.error(`[worker] job #${job.id} ${job.kind} failed:`, (err as Error).message);
      await fail(job, err);
    }
  }
  return n;
}

let running = false;

export async function startWorker(): Promise<void> {
  if (running) return;
  running = true;
  const stale = await requeueStale();
  if (stale) console.log(`[worker] requeued ${stale} stale job(s)`);
  console.log(`[worker] started, polling every ${POLL_MS}ms`);

  let lastExpire = 0;
  while (running) {
    try {
      await drain();
      if (Date.now() - lastExpire > EXPIRE_EVERY_MS) {
        lastExpire = Date.now();
        const n = await expirePreviews();
        if (n) console.log(`[worker] expired ${n} preview(s)`);
      }
    } catch (err) {
      console.error('[worker] loop error:', (err as Error).message);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

export function stopWorker(): void {
  running = false;
}

// 直接以 `npm run worker` 執行時才啟動迴圈
const entry = process.argv[1] ?? '';
const isEntrypoint = /worker(\.(ts|js|cjs|mjs))?$/.test(entry);
if (isEntrypoint) {
  process.on('SIGTERM', stopWorker);
  process.on('SIGINT', stopWorker);
  startWorker().catch((err) => {
    console.error('[worker] fatal:', err);
    process.exit(1);
  });
}
