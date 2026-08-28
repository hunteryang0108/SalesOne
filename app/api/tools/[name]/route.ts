/**
 * Tool 的唯一 HTTP 執行入口。
 * write 必須帶 preview_id + confirm_token，否則 409（CLAUDE.md 鐵則 2）。
 */
import { NextResponse } from 'next/server';
import { resolveRep } from '@/lib/db/repositories';
import { runTool, statusForError, type ToolSource } from '@/lib/tools';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    input?: Record<string, unknown>;
    user_id?: string;
    rep_id?: string;
    source?: ToolSource;
    preview_id?: string;
    confirm_token?: string;
  };

  const rep = body.rep_id
    ? { id: body.rep_id }
    : await resolveRep(body.user_id);

  const result = await runTool(name, body.input ?? {}, {
    user_id: body.user_id ?? 'system',
    rep_id: rep.id,
    source: body.source ?? 'api',
    preview_id: body.preview_id,
    confirm_token: body.confirm_token,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : statusForError(result.error?.code) });
}
