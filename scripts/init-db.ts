/**
 * 容器啟動時的一次性初始化（docker-compose 的 init service）。
 *
 *   migrate：一定跑，schema.sql 本身是 idempotent 的。
 *   seed：只在資料庫還是空的時候跑，重啟容器不會洗掉 Demo 期間的寫入。
 *
 * 要強制重灌：`docker compose run --rm init node dist/init.cjs --force`
 * 或直接用 /admin 的 Reset Demo。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDb } from '../lib/db/client';
import { SCENARIOS, type ScenarioKey } from '../lib/demo/data';
import { seed } from '../lib/demo/seed';

const RETRIES = Number(process.env.INIT_DB_RETRIES ?? 30);
const RETRY_DELAY_MS = 2000;

async function waitForDb() {
  for (let i = 1; i <= RETRIES; i += 1) {
    try {
      const db = getDb();
      await db.query('select 1');
      return db;
    } catch (err) {
      if (i === RETRIES) throw err;
      console.log(`[init] 等 DB 起來… (${i}/${RETRIES}) ${(err as Error).message}`);
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  throw new Error('unreachable');
}

async function main() {
  const force = process.argv.includes('--force');
  const scenarioArg = process.argv.find((a) => a.startsWith('--scenario='))?.split('=')[1];
  const scenario = (scenarioArg ?? process.env.DEMO_SCENARIO ?? 'normal_day') as ScenarioKey;
  if (!SCENARIOS.some((s) => s.key === scenario)) {
    console.error(`[init] 未知的 scenario：${scenario}`);
    process.exit(1);
  }

  const db = await waitForDb();
  console.log('[init] 連上 Postgres');

  await db.exec(readFileSync(resolve(process.cwd(), 'lib/db/schema.sql'), 'utf8'));
  console.log('[init] schema applied');

  const { rows } = await db.query<{ n: string }>('select count(*)::text as n from accounts');
  const existing = Number(rows[0]?.n ?? 0);

  if (existing > 0 && !force) {
    console.log(`[init] 已有 ${existing} 筆 account，跳過 seed（要重灌加 --force，或用 /admin 的 Reset Demo）`);
  } else {
    const counts = await seed(scenario);
    console.log(`[init] seeded scenario=${scenario}`, counts);
  }

  await db.end();
}

main().catch((err) => {
  console.error('[init] failed:', err);
  process.exit(1);
});
