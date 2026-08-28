/**
 * LINE Webhook。只做三件事：驗簽 → 寫 jobs → 回 200。
 * 這裡絕對不能等 OpenAI 或下載媒體（SPEC.md §3）。
 */
import { NextResponse } from 'next/server';
import { resolveRep } from '@/lib/db/repositories';
import { enqueue } from '@/lib/jobs/queue';
import { verifySignature } from '@/lib/line/client';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get('x-line-signature');

  if (!verifySignature(raw, signature)) {
    // LINE Console 按 Verify 時會送空 body，簽章仍需正確；不正確一律 401
    return NextResponse.json({ ok: false, error: 'invalid signature' }, { status: 401 });
  }

  let events: Array<Record<string, unknown>> = [];
  try {
    events = (JSON.parse(raw || '{}').events ?? []) as Array<Record<string, unknown>>;
  } catch {
    return NextResponse.json({ ok: true, note: 'empty body' });
  }

  for (const event of events) {
    const userId = (event.source as { userId?: string } | undefined)?.userId ?? null;
    const rep = await resolveRep(userId);
    await enqueue('line_event', { event, rep_id: rep.id });
  }

  return NextResponse.json({ ok: true, queued: events.length });
}

/** LINE Console 的 Verify 有時會先打 GET。 */
export async function GET() {
  return NextResponse.json({ ok: true });
}
