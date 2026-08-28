import { getDb } from '../lib/db/client';
import { SCENARIOS, type ScenarioKey } from '../lib/demo/data';
import { seed } from '../lib/demo/seed';

async function main() {
  const arg = process.argv.find((a) => a.startsWith('--scenario='))?.split('=')[1];
  const scenario = (arg ?? 'normal_day') as ScenarioKey;
  if (!SCENARIOS.some((s) => s.key === scenario)) {
    console.error(`unknown scenario: ${scenario}. 可用：${SCENARIOS.map((s) => s.key).join(', ')}`);
    process.exit(1);
  }
  const c = await seed(scenario);
  console.log(`[seed] scenario=${scenario}`, c);
  await getDb().end();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
