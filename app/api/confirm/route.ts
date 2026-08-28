/** Preview → Confirm。LINE postback 與 MINI App 的主按鈕都打這裡。 */
import { NextResponse } from 'next/server';
import { confirmPreview, discardPreview } from '@/lib/confirm';
import { currentLineUserId, currentRep } from '@/lib/miniapp/session';
import { statusForError, type ToolSource } from '@/lib/tools';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    preview_id?: string;
    patch?: Record<string, unknown>;
    action?: 'confirm' | 'cancel';
    user_id?: string;
    source?: ToolSource;
  };

  if (!body.preview_id) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: '缺少 preview_id' } }, { status: 400 });
  }

  if (body.action === 'cancel') {
    const p = await discardPreview(body.preview_id);
    return NextResponse.json({ ok: true, data: { preview: p } });
  }

  // MINI App 來的請求以驗過的 cookie 為準，body 的 user_id 只是內部呼叫的退路
  const lineUserId = await currentLineUserId();
  const rep = await currentRep(body.user_id);
  const outcome = await confirmPreview({
    preview_id: body.preview_id,
    patch: body.patch,
    ctx: {
      user_id: lineUserId ?? body.user_id ?? 'system',
      rep_id: rep.id,
      source: body.source ?? 'MINI App',
    },
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error, preview: outcome.preview },
      { status: statusForError(outcome.error?.code) },
    );
  }
  return NextResponse.json({ ok: true, data: outcome.result?.data, preview: outcome.preview });
}
