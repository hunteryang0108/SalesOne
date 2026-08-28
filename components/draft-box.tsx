'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, Empty, Row } from '@/components/ui';
import { EXPENSE_CATEGORY_TEXT } from '@/lib/ai/labels';
import { twd } from '@/lib/format';
import { shortDate } from '@/lib/time';

export interface DraftItem {
  id: string;
  merchant: string;
  amount: number;
  date: string;
  category: string;
  account_name: string | null;
  receipt_url: string | null;
  /** 缺了就送不出去的欄位（賣方名稱／開立日期／總金額）。空陣列＝可以提交。 */
  missing: string[];
}

/** 頂列的全選與每一列共用同一顆方塊，狀態長相才一致。 */
function Box({ state }: { state: 'on' | 'off' | 'some' }) {
  return (
    <span
      className={`block h-4 w-4 rounded-[3px] border-[1.5px] ${
        state === 'off' ? 'border-[#b9b6ae]' : 'border-ink bg-ink'
      }`}
    >
      {state === 'on' ? (
        <svg viewBox="0 0 16 16" className="h-full w-full" aria-hidden="true">
          <path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
      {state === 'some' ? (
        <svg viewBox="0 0 16 16" className="h-full w-full" aria-hidden="true">
          <path d="M4.5 8h7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : null}
    </span>
  );
}

/**
 * 草稿匣。跨月份列出所有還沒提交的報銷單，可以勾選後一次送出審批流程。
 * 點列進明細，點 checkbox 只切選取 —— 兩個動作分開，不會誤觸。
 */
export function DraftBox({ drafts }: { drafts: DraftItem[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(() => drafts.reduce((s, d) => s + d.amount, 0), [drafts]);
  // 資料不齊的送不出去，所以也不讓選 —— 點進明細補完就會回到可選狀態
  const ready = useMemo(() => drafts.filter((d) => !d.missing.length), [drafts]);
  const picked = useMemo(() => ready.filter((d) => selected.has(d.id)), [ready, selected]);
  const pickedTotal = picked.reduce((s, d) => s + d.amount, 0);
  const allSelected = ready.length > 0 && picked.length === ready.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(ready.map((d) => d.id)));
  }

  async function submit() {
    if (!picked.length) return;
    if (!confirm(`提交審核 ${picked.length} 張報銷單？`)) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/expense/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expense_ids: picked.map((d) => d.id) }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) throw new Error(body?.error?.message ?? `提交失敗（${res.status}）`);
      setSelected(new Set());
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!drafts.length) {
    return (
      <div className="p-3.5">
        <Card>
          <Empty>
            沒有草稿。
            <br />
            <Link href="/app/expenses?tab=month" className="mt-2 inline-block text-action">看審核狀態 ›</Link>
          </Empty>
        </Card>
      </div>
    );
  }

  return (
    <>
      <div className="p-3.5 pb-24">
        <Card>
          {/* 全選就在列的同一條軸線上，勾選這件事只有一個位置 */}
          <div className="flex items-center gap-3 border-b border-line-3 px-3.5 py-2.5">
            <button
              type="button"
              onClick={toggleAll}
              aria-label={allSelected ? '取消全選' : '全選'}
              aria-pressed={allSelected}
              disabled={!ready.length}
              className="flex h-5 w-5 shrink-0 items-center justify-center disabled:opacity-40"
            >
              <Box state={allSelected ? 'on' : selected.size ? 'some' : 'off'} />
            </button>
            <h2 className="flex-1 text-t125 font-semibold">{drafts.length} 張</h2>
            <span className="font-mono text-t105 text-text-4">合計 {twd(total)}</span>
          </div>

          {drafts.map((d, i) => {
            const blocked = d.missing.length > 0;
            const on = !blocked && selected.has(d.id);
            return (
              <Row key={d.id} last={i === drafts.length - 1}>
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggle(d.id)}
                    aria-label={blocked ? '資料不齊，不能提交' : on ? '取消選取' : '選取'}
                    aria-pressed={on}
                    disabled={blocked}
                    className="flex h-5 w-5 shrink-0 items-center justify-center self-center disabled:opacity-30"
                  >
                    <Box state={on ? 'on' : 'off'} />
                  </button>

                  <Link href={`/app/expense/${d.id}`} className="flex min-w-0 flex-1 items-start gap-3">
                    {d.receipt_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.receipt_url} alt="" className="h-11 w-11 shrink-0 rounded-[4px] border border-line-2 object-cover" />
                    ) : (
                      <span
                        className="h-11 w-11 shrink-0 rounded-[4px] border border-line-2"
                        style={{ background: 'repeating-linear-gradient(135deg, #f2f0ec 0 5px, #e8e5df 5px 10px)' }}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-t125 font-medium">{d.merchant}</span>
                        <span className="shrink-0 font-mono text-t125">{twd(d.amount)}</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <p className="truncate text-t11 text-text-3">
                          {[shortDate(d.date), EXPENSE_CATEGORY_TEXT[d.category] ?? d.category, d.account_name]
                            .filter(Boolean).join(' · ')}
                        </p>
                        {blocked ? <span className="shrink-0 text-t105 text-warn">資料不齊</span> : null}
                      </div>
                    </div>
                  </Link>
                </div>
              </Row>
            );
          })}
        </Card>
      </div>

      {/* 有選取才出現，蓋在 tab bar 上方 */}
      {picked.length ? (
        <div className="fixed inset-x-0 bottom-11 z-10 mx-auto max-w-[480px] border-t border-line-2 bg-surface px-3.5 py-3">
          {error ? <p className="mb-2 text-t11 text-warn">{error}</p> : null}
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-t11 text-text-2">
              已選 {picked.length} 張 · <span className="font-mono">{twd(pickedTotal)}</span>
            </p>
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="tap shrink-0 rounded-btn bg-ink px-6 text-t125 font-semibold text-white disabled:opacity-50"
            >
              {busy ? '提交中…' : '提交審核'}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
