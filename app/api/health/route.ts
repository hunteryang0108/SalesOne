import { NextResponse } from 'next/server';
import { providerStatus } from '@/lib/ai/provider';
import { getDb } from '@/lib/db/client';
import { jobStats } from '@/lib/jobs/queue';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await getDb().query('select 1');
    return NextResponse.json({
      ok: true,
      db: 'postgres',
      jobs: await jobStats(),
      ai: await providerStatus(),
      line: !!process.env.LINE_CHANNEL_ACCESS_TOKEN,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 503 });
  }
}
