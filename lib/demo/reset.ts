import type { ScenarioKey } from './data';
import { counts, seed } from './seed';

/**
 * Reset Demo：清掉交易表與 demo_events，依 scenario 重跑 seed。
 * Demo Console 與 POST /api/demo/reset 共用同一個函式。
 */
export async function resetDemo(scenario: ScenarioKey = 'normal_day') {
  await seed(scenario);
  return { scenario, counts: await counts() };
}
