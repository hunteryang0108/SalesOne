/**
 * Preview 的讀取與草稿修改（狀態機的 edit 轉移）。
 * PATCH 只更新 payload，狀態維持 PENDING_CONFIRM；真正寫入一律走 POST /api/confirm。
 */
import { NextResponse } from 'next/server';
import { getPreview, patchPreview, updateExpenseDraft } from '@/lib/db/repositories';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const preview = await getPreview(id);
  if (!preview) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: `查不到 ${id}` } }, { status: 404 });
  }
  return NextResponse.json({ ok: true, data: preview });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const patch = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const updated = await patchPreview(id, patch);
  if (!updated) {
    return NextResponse.json(
      { ok: false, error: { code: 'BAD_STATE', message: '這筆 preview 不存在或已經不是 PENDING_CONFIRM' } },
      { status: 409 },
    );
  }

  // 費用草稿同步回 expenses，讓「待送 Draft」清單看得到最新欄位
  if (updated.tool === 'submit_expense') {
    const p = updated.payload as Record<string, unknown>;
    await updateExpenseDraft(String(p.expense_id), {
      merchant: p.merchant as string | undefined,
      date: p.date as string | undefined,
      amount: p.amount as number | undefined,
      category: p.category as string | undefined,
      account_id: (p.account_id ?? null) as string | null,
      contact_id: (p.contact_id ?? null) as string | null,
      note: (p.note ?? null) as string | null,
    });
  }

  return NextResponse.json({ ok: true, data: updated });
}
