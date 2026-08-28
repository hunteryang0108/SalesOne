'use server';

import { revalidatePath } from 'next/cache';
import { SCENARIOS, type ScenarioKey } from '@/lib/demo/data';
import { resetDemo } from '@/lib/demo/reset';

export interface ResetResult {
  ok: boolean;
  message: string;
  at: string;
  scenario?: string;
  counts?: Record<string, number>;
}

/**
 * Demo Console 的 Reset。走 server action，DEMO_RESET_TOKEN 不會離開伺服器。
 * 一定回傳結果而不是 throw —— 失敗時要讓操作的人在畫面上看到原因，
 * 不然只會覺得「按了沒反應」。
 */
export async function resetDemoAction(_prev: ResetResult | null, formData: FormData): Promise<ResetResult> {
  const at = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Taipei', hour12: false });
  const scenario = String(formData.get('scenario') ?? 'normal_day') as ScenarioKey;

  if (!SCENARIOS.some((s) => s.key === scenario)) {
    return { ok: false, at, message: `未知的 scenario：${scenario}` };
  }

  try {
    const data = await resetDemo(scenario);
    revalidatePath('/admin');
    revalidatePath('/app/today');
    revalidatePath('/app/expenses');
    return {
      ok: true,
      at,
      scenario,
      counts: data.counts,
      message: `已重置為 ${SCENARIOS.find((s) => s.key === scenario)?.name ?? scenario}`,
    };
  } catch (err) {
    console.error('[admin] reset 失敗', err);
    return { ok: false, at, message: `重置失敗：${(err as Error).message}` };
  }
}
