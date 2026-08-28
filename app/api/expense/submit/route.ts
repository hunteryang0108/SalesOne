/**
 * 從 MINI App 批次提交審核。
 *
 * 為什麼不推一張卡再確認：使用者是看著清單自己勾的、按下提交審核還會跳一次對話框，
 * 那就是確認本身。跟 bot 那條的差別在於 —— bot 是**模型**決定送哪幾張，
 * 所以一定要人看過；這裡是**人自己**勾的。
 *
 * 狀態機沒有繞過：preview 照樣建立、照樣經過 runTool、照樣留 demo_events。
 */
import { NextResponse } from 'next/server';
import { confirmPreview } from '@/lib/confirm';
import { createPreview } from '@/lib/db/repositories';
import { miniAppId } from '@/lib/line/client';
import { currentLineUserId, currentRep } from '@/lib/miniapp/session';
import { statusForError } from '@/lib/tools';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const lineUserId = await currentLineUserId();
  if (miniAppId() && !lineUserId) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '尚未完成 LINE 登入' } }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { expense_ids?: string[] };
  const ids = (body.expense_ids ?? []).filter((id) => typeof id === 'string' && id);
  if (!ids.length) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: '沒有選取任何報銷單' } }, { status: 400 });
  }

  const rep = await currentRep();
  const preview = await createPreview({
    user_id: lineUserId ?? 'miniapp',
    tool: 'submit_expense_documents',
    payload: { expense_ids: ids },
  });

  const outcome = await confirmPreview({
    preview_id: preview.id,
    ctx: { user_id: lineUserId ?? 'miniapp', rep_id: rep.id, source: 'MINI App' },
  });

  if (!outcome.ok) {
    return NextResponse.json({ ok: false, error: outcome.error }, { status: statusForError(outcome.error?.code) });
  }
  return NextResponse.json({ ok: true, data: outcome.result?.data });
}
