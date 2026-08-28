'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmBar, Field, FieldGroup } from '@/components/confirm-bar';

const CATEGORIES = [
  { key: 'MEAL', label: '客戶招待' },
  { key: 'TRANSPORT', label: '交通' },
  { key: 'GIFT', label: '禮品' },
  { key: 'OTHER', label: '其他' },
] as const;

export interface ExpenseFormValues {
  merchant: string;
  date: string;
  amount: number;
  category: string;
  account_id: string | null;
  contact_id: string | null;
  note: string;
  invoice_no: string;
  invoice_period: string;
  buyer_tax_id: string;
  seller_tax_id: string;
}

const INPUT = 'w-full rounded-btn border border-line-1 bg-surface px-2.5 py-2 text-t125 outline-none focus:border-action disabled:bg-fill disabled:text-text-3';

export function ExpenseForm({
  previewId,
  previewTool,
  expenseId,
  initial,
  accounts,
  submitted,
}: {
  previewId: string | null;
  /** create_expense＝憑證讀不出來，要手動補完才建立；submit_expense＝已是草稿，等著提交審核。 */
  previewTool: 'create_expense' | 'submit_expense' | null;
  expenseId: string | null;
  initial: ExpenseFormValues;
  accounts: Array<{ id: string; name: string }>;
  submitted: boolean;
}) {
  const router = useRouter();
  const isNew = previewTool === 'create_expense';
  const [v, setV] = useState<ExpenseFormValues>(initial);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof ExpenseFormValues>(k: K, val: ExpenseFormValues[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  const patch = () => ({
    merchant: v.merchant,
    date: v.date,
    amount: Number(v.amount),
    category: v.category,
    account_id: v.account_id,
    contact_id: v.contact_id,
    note: v.note,
    invoice_no: v.invoice_no || null,
    invoice_period: v.invoice_period || null,
    buyer_tax_id: v.buyer_tax_id || null,
    seller_tax_id: v.seller_tax_id || null,
  });

  /** 把 create_expense 的 preview 確認掉，這張報銷單才真的存在。 */
  async function create(): Promise<string | null> {
    const res = await fetch('/api/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preview_id: previewId, patch: patch(), source: 'MINI App' }),
    });
    const body = await res.json();
    if (!res.ok || !body.ok) throw new Error(body?.error?.message ?? '建立失敗');
    return (body.data?.expense as { id?: string } | undefined)?.id ?? null;
  }

  /**
   * 保存草稿。已經是草稿的只更新欄位；還沒建立的就在這一步建出來，
   * 讓它進草稿匣 —— 欄位沒補齊也可以，草稿本來就是還沒弄完的東西。
   */
  async function saveDraft() {
    if (!previewId) throw new Error('這筆沒有可編輯的內容');

    if (isNew) {
      const id = await create();
      router.replace(id ? `/app/expense/${id}` : '/app/expenses?tab=drafts');
      return;
    }

    const res = await fetch(`/api/preview/${previewId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch()),
    });
    if (!res.ok) throw new Error((await res.json())?.error?.message ?? '儲存失敗');
    setSavedAt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  }

  async function remove() {
    if (!confirm(isNew ? '放棄這張報銷單？' : '刪除這張報銷單草稿？')) return;
    setDeleting(true);
    setError(null);
    try {
      // 還沒建立的（只有 preview）直接取消；已經是 DRAFT 的才呼叫刪除
      const res = expenseId
        ? await fetch(`/api/expense/${expenseId}`, { method: 'DELETE' })
        : await fetch('/api/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ preview_id: previewId, action: 'cancel' }),
          });
      if (!res.ok) throw new Error((await res.json())?.error?.message ?? '刪除失敗');
      router.push('/app/expenses?tab=drafts');
    } catch (err) {
      setError((err as Error).message);
      setDeleting(false);
    }
  }

  const showCustomer = v.category === 'MEAL';
  // 提交前的必填檢查，欄位跟後端的 missingFieldsOf() 同一組。保存草稿不受限。
  const missing = [
    !v.merchant.trim() || v.merchant.trim() === '未填寫' ? '賣方名稱' : '',
    /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? '' : '開立日期',
    Number(v.amount) > 0 ? '' : '總金額',
  ].filter(Boolean);

  return (
    <>
      <div className="space-y-6 px-3.5 pb-4">
        {/* 憑證上讀得到的一切放同一區。統一發票才有號碼與統編，收據通常沒有，留白即可 */}
        <FieldGroup title="憑證資訊">
          <Field label="賣方名稱">
            <input className={INPUT} value={v.merchant} onChange={(e) => set('merchant', e.target.value)} disabled={submitted} placeholder="店家名稱" />
          </Field>

          <div className="flex gap-3">
            <div className="flex-1">
              <Field label="發票號碼">
                <input className={`${INPUT} font-mono`} value={v.invoice_no} onChange={(e) => set('invoice_no', e.target.value)} disabled={submitted} placeholder="AB-45678901" />
              </Field>
            </div>
            <div className="flex-1">
              <Field label="發票期別">
                <input className={INPUT} value={v.invoice_period} onChange={(e) => set('invoice_period', e.target.value)} disabled={submitted} placeholder="115年07-08月" />
              </Field>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <Field label="開立日期">
                <input type="date" className={INPUT} value={v.date} onChange={(e) => set('date', e.target.value)} disabled={submitted} />
              </Field>
            </div>
            <div className="flex-1">
              <Field label="總金額">
                <input
                  type="number"
                  inputMode="numeric"
                  className={`${INPUT} font-mono`}
                  value={v.amount}
                  onChange={(e) => set('amount', Number(e.target.value))}
                  disabled={submitted}
                />
              </Field>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <Field label="賣方統編">
                <input className={`${INPUT} font-mono`} inputMode="numeric" value={v.seller_tax_id} onChange={(e) => set('seller_tax_id', e.target.value)} disabled={submitted} placeholder="8 碼" />
              </Field>
            </div>
            <div className="flex-1">
              <Field label="買方統編">
                <input className={`${INPUT} font-mono`} inputMode="numeric" value={v.buyer_tax_id} onChange={(e) => set('buyer_tax_id', e.target.value)} disabled={submitted} placeholder="8 碼" />
              </Field>
            </div>
          </div>
        </FieldGroup>

        {/* 這一區是報銷時才要填的，憑證上沒有 */}
        <FieldGroup title="報銷資訊">
          <Field label="費用類別">
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const on = v.category === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    disabled={submitted}
                    onClick={() => set('category', c.key)}
                    className={`rounded-chip px-[11px] py-[5px] text-t11 ${
                      on ? 'bg-ink text-white' : 'border border-line-1 bg-surface text-text-2'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </Field>

          {/* 客戶招待一定要記招待對象，選了就把客戶欄位攤開 */}
          {showCustomer ? (
            <Field
              label="招待客戶"
            >
              <select
                className={INPUT}
                value={v.account_id ?? ''}
                onChange={(e) => set('account_id', e.target.value || null)}
                disabled={submitted}
              >
                <option value="">（尚未選擇）</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          ) : null}

          <Field label="備註">
            <textarea
              className={`${INPUT} min-h-[64px] resize-y`}
              value={v.note}
              onChange={(e) => set('note', e.target.value)}
              disabled={submitted}
              placeholder="這筆費用的用途"
            />
          </Field>
        </FieldGroup>

        {savedAt ? <p className="text-t11 text-action">已儲存 · {savedAt}</p> : null}
        {error ? <p className="text-t11 text-warn">{error}</p> : null}
      </div>

      {submitted ? null : (
        <ConfirmBar
          previewId={previewId}
          destructive={{
            label: deleting ? '處理中…' : isNew ? '放棄' : '刪除',
            onClick: remove,
            disabled: deleting,
          }}
          secondaryLabel="保存草稿"
          primaryLabel="提交審核"
          onSecondary={saveDraft}
          buildPatch={patch}
          disabled={!previewId || missing.length > 0}
          successLabel={() => (isNew ? '已建立' : '已提交審核')}
          // 還沒建立的：先確認 create_expense 把單建出來，再把它送進審批流程
          onSuccess={isNew
            ? async (data) => {
                const id = (data.expense as { id?: string } | undefined)?.id;
                if (!id) { router.replace('/app/expenses?tab=drafts'); return; }
                const res = await fetch('/api/expense/submit', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ expense_ids: [id] }),
                });
                const body = await res.json();
                if (!res.ok || !body.ok) throw new Error(body?.error?.message ?? '提交失敗');
                router.replace(`/app/expense/${id}`);
              }
            : undefined}
        />
      )}
    </>
  );
}
