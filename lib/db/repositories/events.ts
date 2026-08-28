import { q } from '@/lib/db/client';
import type { DemoEvent } from '@/types/domain';

/** 每一次成功的 Write 都要留一筆，Demo Console 與 Reset 都靠它。 */
export async function recordDemoEvent(e: {
  tool: string; target: string | null; source: string | null; payload: Record<string, unknown>;
}): Promise<DemoEvent> {
  const rows = await q<DemoEvent>(
    `insert into demo_events (tool, target, source, payload) values ($1,$2,$3,$4) returning *`,
    [e.tool, e.target, e.source, JSON.stringify(e.payload)],
  );
  return rows[0];
}

export async function recentDemoEvents(limit = 20): Promise<DemoEvent[]> {
  return q<DemoEvent>('select * from demo_events order by id desc limit $1', [limit]);
}
