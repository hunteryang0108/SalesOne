/**
 * 刪除草稿費用。
 *
 * 這不是模型能呼叫的東西 —— registry 裡沒有註冊刪除的 tool，
 * 所以「LLM 不得任意寫入」這條仍然成立。這支只給 MINI App 的刪除按鈕用，
 * 而按下按鈕本身就是使用者的明確確認（前端還會再問一次）。
 *
 * 只有草稿刪得掉；送出審批流程之後一律不能刪。
 */
import { NextResponse } from 'next/server';
import { deleteDraftExpense, recordDemoEvent } from '@/lib/db/repositories';
import { twd } from '@/lib/format';
import { miniAppId } from '@/lib/line/client';
import { currentLineUserId } from '@/lib/miniapp/session';

export const dynamic = 'force-dynamic';

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (miniAppId() && !(await currentLineUserId())) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '尚未完成 LINE 登入' } }, { status: 401 });
  }

  const { id } = await params;
  const removed = await deleteDraftExpense(id);
  if (!removed) {
    return NextResponse.json(
      { ok: false, error: { code: 'BAD_STATE', message: '找不到這張草稿，或它已經送出審批流程' } },
      { status: 409 },
    );
  }

  await recordDemoEvent({
    tool: 'delete_expense',
    target: `${removed.id} ${removed.merchant} ${twd(removed.amount)}`,
    source: 'MINI App',
    payload: { expense: removed },
  });

  return NextResponse.json({ ok: true, data: { expense: removed } });
}
