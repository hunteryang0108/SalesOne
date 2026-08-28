import Link from 'next/link';
import { Card, CardHeader, Empty, Row, Tag } from '@/components/ui';
import { EXPENSE_CATEGORY_TEXT, EXPENSE_STATUS_TEXT, EXPENSE_STATUS_TONE } from '@/lib/ai/labels';
import { getExpensesByMonth, summarise, type ExpenseRow } from '@/lib/db/repositories';
import { twd } from '@/lib/format';
import { monthLabel, shiftMonth, shortDate } from '@/lib/time';
import type { ExpenseStatus } from '@/types/domain';

/** 草稿不進這一頁 —— 那是草稿匣的事。等結果的排最前，退回的次之，已核准的放最後。 */
const ORDER: ExpenseStatus[] = ['SUBMITTED', 'REJECTED', 'APPROVED'];

function DocumentLine({ e, last }: { e: ExpenseRow; last: boolean }) {
  return (
    <Row last={last}>
      <Link href={`/app/expense/${e.id}`} className="flex items-start gap-3">
        {e.receipt_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.receipt_url} alt="" className="h-11 w-11 shrink-0 rounded-[4px] border border-line-2 object-cover" />
        ) : (
          <span
            className="h-11 w-11 shrink-0 rounded-[4px] border border-line-2"
            style={{ background: 'repeating-linear-gradient(135deg, #f2f0ec 0 5px, #e8e5df 5px 10px)' }}
            aria-hidden="true"
          />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-t125 font-medium">{e.merchant}</span>
            <span className="shrink-0 font-mono text-t125">{twd(e.amount)}</span>
          </div>
          <p className="mt-1 truncate text-t11 text-text-3">
            {[shortDate(e.date), EXPENSE_CATEGORY_TEXT[e.category] ?? e.category, e.account_name]
              .filter(Boolean).join(' · ')}
          </p>
          {e.status === 'REJECTED' && e.review_note ? (
            <p className="mt-1 text-t11 text-warn">退回：{e.review_note}</p>
          ) : null}
        </div>
      </Link>
    </Row>
  );
}

/** 單月的審核結果：統計與依狀態分組。只看已經送出審批流程的，草稿一律排除。 */
export async function MonthView({ month }: { month: string }) {
  const all = await getExpensesByMonth(month);
  const rows = all.filter((e) => e.status !== 'DRAFT');
  const stats = summarise(month, rows);
  const groups = ORDER
    .map((status) => ({ status, items: rows.filter((e) => e.status === status) }))
    .filter((g) => g.items.length);
  const maxCategory = Math.max(1, ...stats.by_category.map((c) => c.amount));

  return (
    <>
      <div className="flex items-center justify-between border-b border-line-2 bg-surface px-2 py-1.5">
        <Link
          href={`/app/expenses?tab=month&m=${shiftMonth(month, -1)}`}
          aria-label="上個月"
          className="tap flex w-12 items-center justify-center rounded-btn text-t15 text-text-2"
        >
          ‹
        </Link>
        <span className="text-t125 font-semibold tabular-nums">{monthLabel(month)}</span>
        <Link
          href={`/app/expenses?tab=month&m=${shiftMonth(month, 1)}`}
          aria-label="下個月"
          className="tap flex w-12 items-center justify-center rounded-btn text-t15 text-text-2"
        >
          ›
        </Link>
      </div>

      <div className="space-y-3 p-3.5">
        <Card>
          <CardHeader title="統計" meta={`${stats.total.count} 張`} />
          <div className="px-3.5 pb-3.5">
            <p className="text-t19 font-semibold leading-tight">{twd(stats.total.amount)}</p>
            <p className="mt-0.5 font-mono text-t105 text-text-4">已提交總額</p>

            {/* 三個狀態併排：一眼看完「等多少、退多少、過多少」 */}
            <div className="mt-3.5 grid grid-cols-3 gap-x-3 border-t border-line-3 pt-3">
              {ORDER.map((status) => {
                const b = stats.by_status[status];
                return (
                  <div key={status}>
                    <p className={`text-t105 ${b.count ? 'text-text-3' : 'text-text-4'}`}>
                      {EXPENSE_STATUS_TEXT[status]}
                    </p>
                    <p className={`mt-0.5 font-mono text-t115 ${b.count ? '' : 'text-text-4'}`}>
                      {b.count ? twd(b.amount) : '—'}
                    </p>
                  </div>
                );
              })}
            </div>

            {stats.by_category.length ? (
              <div className="mt-3.5 border-t border-line-3 pt-3">
                <p className="section-label">依類別</p>
                <div className="mt-2 space-y-2">
                  {stats.by_category.map((c) => (
                    <div key={c.category}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-t11 text-text-2">
                          {EXPENSE_CATEGORY_TEXT[c.category] ?? c.category}
                          <span className="ml-1.5 text-text-4">{c.count}</span>
                        </span>
                        <span className="font-mono text-t11">{twd(c.amount)}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-[1px] bg-line-3">
                        <div
                          className="h-1 rounded-[1px] bg-ink-2"
                          style={{ width: `${Math.round((c.amount / maxCategory) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </Card>

        {groups.length ? groups.map((g) => (
          <Card key={g.status}>
            <CardHeader
              title={EXPENSE_STATUS_TEXT[g.status]}
              meta={<Tag tone={EXPENSE_STATUS_TONE[g.status]}>{g.items.length}</Tag>}
            />
            {g.items.map((e, i) => (
              <DocumentLine key={e.id} e={e} last={i === g.items.length - 1} />
            ))}
          </Card>
        )) : (
          <Card><Empty>{monthLabel(month)}沒有提交審核的報銷單。</Empty></Card>
        )}
      </div>
    </>
  );
}
