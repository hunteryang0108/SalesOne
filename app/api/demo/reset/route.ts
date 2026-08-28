/** Reset Demo。需要 DEMO_RESET_TOKEN，避免公開網址被人清掉展示資料。 */
import { NextResponse } from 'next/server';
import { recentDemoEvents } from '@/lib/db/repositories';
import { SCENARIOS, type ScenarioKey } from '@/lib/demo/data';
import { resetDemo } from '@/lib/demo/reset';
import { activeScenario, counts } from '@/lib/demo/seed';

export const dynamic = 'force-dynamic';

function authorized(req: Request): boolean {
  const expected = process.env.DEMO_RESET_TOKEN;
  if (!expected) return true; // 沒設就不擋，方便本機
  const header = req.headers.get('x-demo-token') ?? req.headers.get('authorization')?.replace(/^Bearer /, '');
  return header === expected;
}

export async function POST(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'DEMO_RESET_TOKEN 不正確' } }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { scenario?: string };
  const scenario = (body.scenario ?? 'normal_day') as ScenarioKey;
  if (!SCENARIOS.some((s) => s.key === scenario)) {
    return NextResponse.json(
      { ok: false, error: { code: 'INVALID_INPUT', message: `未知的 scenario：${scenario}` } },
      { status: 400 },
    );
  }

  const data = await resetDemo(scenario);
  return NextResponse.json({ ok: true, data });
}

/** 唯讀狀態：Demo Console 之外的除錯用。 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      scenario: await activeScenario(),
      counts: await counts(),
      recent_events: await recentDemoEvents(20),
    },
  });
}
