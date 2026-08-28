import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExpenseForm } from '@/components/expense-form';
import { Screen, Tag } from '@/components/ui';
import { EXPENSE_STATUS_TEXT, EXPENSE_STATUS_TONE } from '@/lib/ai/labels';
import {
  createPreview, findPendingPreviewByPayload, getExpense, getPreview, searchAccounts,
} from '@/lib/db/repositories';
import { today } from '@/lib/time';
import type { Preview } from '@/types/domain';

export const dynamic = 'force-dynamic';

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(iso));
}

/**
 * 這頁吃兩種 id：
 *  - exp_xxx：既有的 DRAFT 費用（seed 或 create_expense 之後）。
 *  - prv_xxx：LINE 那邊讀不出來、要補完欄位才建立的 preview（唯一入口是憑證卡上的「手動建立」）。
 */
async function load(id: string) {
  if (id.startsWith('prv_')) {
    const preview = await getPreview(id);
    if (!preview || !['create_expense', 'submit_expense'].includes(preview.tool)) return null;
    const p = preview.payload as Record<string, unknown>;
    if (preview.tool === 'submit_expense') {
      const expense = await getExpense(String(p.expense_id));
      return expense ? { expense, preview } : null;
    }
    return { expense: null, preview };
  }

  const expense = await getExpense(id);
  if (!expense) return null;

  let preview = await findPendingPreviewByPayload('expense_id', expense.id);

  // 草稿一定要有一張待確認的 preview，底部的「提交審核」才有東西可以確認。
  // 建 preview 不是業務寫入，只是把要送出的內容先擺好。
  if (!preview && expense.status === 'DRAFT') {
    preview = await createPreview({
      user_id: 'miniapp',
      tool: 'submit_expense',
      payload: {
        expense_id: expense.id,
        merchant: expense.merchant,
        date: expense.date,
        amount: expense.amount,
        category: expense.category,
        account_id: expense.account_id,
        contact_id: expense.contact_id,
        contact_ids: expense.contact_id ? [expense.contact_id] : [],
        note: expense.note,
        receipt_url: expense.receipt_url,
        inference_basis: expense.inference_basis,
        invoice_no: expense.invoice_no,
        invoice_period: expense.invoice_period,
        buyer_tax_id: expense.buyer_tax_id,
        seller_tax_id: expense.seller_tax_id,
      },
    });
  }

  return { expense, preview };
}

function fieldsFrom(expense: Awaited<ReturnType<typeof getExpense>>, preview: Preview | null) {
  const p = (preview?.payload ?? {}) as Record<string, unknown>;
  return {
    merchant: String(p.merchant ?? expense?.merchant ?? ''),
    date: String(p.date ?? expense?.date ?? today()),
    amount: Number(p.amount ?? expense?.amount ?? 0),
    category: String(p.category ?? expense?.category ?? 'MEAL'),
    account_id: (p.account_id ?? expense?.account_id ?? null) as string | null,
    contact_id: (p.contact_id ?? expense?.contact_id ?? null) as string | null,
    note: String(p.note ?? expense?.note ?? ''),
    receipt_url: (p.receipt_url ?? expense?.receipt_url ?? null) as string | null,
    inference_basis: String(p.inference_basis ?? expense?.inference_basis ?? 'none'),
    contact_ids: (p.contact_ids ?? (expense?.contact_id ? [expense.contact_id] : [])) as string[],
    invoice_no: String(p.invoice_no ?? expense?.invoice_no ?? ''),
    invoice_period: String(p.invoice_period ?? expense?.invoice_period ?? ''),
    buyer_tax_id: String(p.buyer_tax_id ?? expense?.buyer_tax_id ?? ''),
    seller_tax_id: String(p.seller_tax_id ?? expense?.seller_tax_id ?? ''),
  };
}

export default async function ExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await load(id);
  if (!loaded) notFound();

  const { expense, preview } = loaded;
  const f = fieldsFrom(expense, preview);
  const status = expense?.status ?? 'DRAFT';
  const submitted = status !== 'DRAFT';

  const accounts = await searchAccounts({ limit: 20 });

  const isNew = preview?.tool === 'create_expense';
  // 回到這張單真正待著的分頁：草稿在草稿匣，送出去的在它自己那個月
  const backHref = status === 'DRAFT'
    ? '/app/expenses?tab=drafts'
    : `/app/expenses?tab=month&m=${f.date.slice(0, 7)}`;

  return (
    <Screen>
      <header className="border-b border-line-2 bg-surface px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href={backHref}
              aria-label="返回報銷"
              className="tap -ml-2 flex h-8 w-8 shrink-0 items-center justify-center text-t19 leading-none text-text-3"
            >
              ‹
            </Link>
            <h1 className="truncate text-t15 font-semibold">{isNew ? '建立報銷單' : '報銷單'}</h1>
          </div>
          {isNew
            ? <Tag tone="action">尚未建立</Tag>
            : <Tag tone={EXPENSE_STATUS_TONE[status] ?? 'ink'}>{EXPENSE_STATUS_TEXT[status] ?? status}</Tag>}
        </div>
      </header>

      {/* 提交之後的審核進度（模擬與外部審批流程連動） */}
      {expense && expense.status !== 'DRAFT' ? (
        <section
          className={`border-b px-4 py-3 ${
            expense.status === 'REJECTED'
              ? 'border-warn-line bg-warn-bg'
              : expense.status === 'SUBMITTED'
                ? 'border-action-line bg-action-bg'
                : 'border-line-2 bg-fill'
          }`}
        >
          <h2 className="text-t125 font-semibold">審批流程</h2>
          <dl className="mt-2 space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-t11 text-text-3">提交時間</dt>
              <dd className="font-mono text-t11">{fmtTime(expense.submitted_at)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-t11 text-text-3">審核結果</dt>
              <dd className={`text-t11 font-medium ${
                expense.status === 'REJECTED' ? 'text-warn' : expense.status === 'APPROVED' ? 'text-ink' : 'text-action'
              }`}>
                {expense.status === 'SUBMITTED' ? '等待審核中' : EXPENSE_STATUS_TEXT[expense.status]}
              </dd>
            </div>
            {expense.reviewed_at ? (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-t11 text-text-3">審核於</dt>
                <dd className="font-mono text-t11">{fmtTime(expense.reviewed_at)}</dd>
              </div>
            ) : null}
            {expense.reviewer ? (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-t11 text-text-3">審核人</dt>
                <dd className="text-t11">{expense.reviewer}</dd>
              </div>
            ) : null}
          </dl>
          {expense.review_note ? (
            <p className="mt-2.5 rounded-btn border border-warn-line bg-surface px-3 py-2 text-t11 text-warn">
              {expense.review_note}
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="p-3.5">
        {/* 直式發票與橫拍的收據都要看得清楚：等比縮放、上下留白、點圖就是看原圖 */}
        <div className="overflow-hidden rounded-[5px] border border-line-1 bg-fill">
          {f.receipt_url ? (
            <a href={f.receipt_url} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.receipt_url}
                alt="報銷憑證"
                className="mx-auto max-h-[260px] w-auto max-w-full object-contain"
              />
            </a>
          ) : (
            <div
              className="flex h-[140px] w-full items-center justify-center"
              style={{ background: 'repeating-linear-gradient(135deg, #f2f0ec 0 8px, #e8e5df 8px 16px)' }}
            >
              <span className="rounded-btn bg-surface px-2.5 py-1 text-t10 text-text-3">沒有憑證影像</span>
            </div>
          )}
        </div>
      </div>

      <ExpenseForm
        previewId={preview?.id ?? null}
        previewTool={(preview?.tool as 'create_expense' | 'submit_expense' | undefined) ?? null}
        submitted={submitted}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        initial={{
          merchant: f.merchant, date: f.date, amount: f.amount, category: f.category,
          account_id: f.account_id, contact_id: f.contact_id, note: f.note,
          invoice_no: f.invoice_no, invoice_period: f.invoice_period,
          buyer_tax_id: f.buyer_tax_id, seller_tax_id: f.seller_tax_id,
        }}
        expenseId={expense?.id ?? null}
      />
    </Screen>
  );
}
