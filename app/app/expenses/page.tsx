import Link from 'next/link';
import { AppHeader, Screen } from '@/components/ui';
import { DraftBox } from '@/components/draft-box';
import { getAllDrafts } from '@/lib/db/repositories';
import { today } from '@/lib/time';
import { MonthView } from './_month-view';

export const dynamic = 'force-dynamic';

/**
 * 報銷。兩個分頁回答不同的問題：
 *   草稿匣 —— 我還有什麼沒處理（跨月份，要能動手做）
 *   審核狀態 —— 送出去的那些怎麼樣了（單月，只看結果，草稿不進來）
 *
 * 預設進審核狀態：多數時候是來看結果的，要動手才會切到草稿匣。
 * 分頁狀態放在網址而不是 client state，Bot 的卡片按鈕才能直接把人送到指定分頁。
 */
type Tab = 'drafts' | 'month';

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; m?: string }>;
}) {
  const { tab, m } = await searchParams;
  const active: Tab = tab === 'drafts' ? 'drafts' : 'month';
  const month = /^\d{4}-\d{2}$/.test(m ?? '') ? m! : today().slice(0, 7);

  const drafts = await getAllDrafts();

  return (
    <Screen tab="/app/expenses">
      <AppHeader>
        <h1 className="text-t19 font-semibold">報銷</h1>

        <div className="mt-3 flex rounded-btn border border-line-1 p-[3px]">
          <Link
            href="/app/expenses?tab=drafts"
            className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[3px] text-t125 ${
              active === 'drafts' ? 'bg-ink font-semibold text-white' : 'text-text-2'
            }`}
          >
            草稿匣
            {drafts.length ? (
              <span className={`font-mono text-t11 ${active === 'drafts' ? 'text-white/70' : 'text-text-4'}`}>
                {drafts.length}
              </span>
            ) : null}
          </Link>
          <Link
            href={`/app/expenses?tab=month&m=${month}`}
            className={`flex h-9 flex-1 items-center justify-center rounded-[3px] text-t125 ${
              active === 'month' ? 'bg-ink font-semibold text-white' : 'text-text-2'
            }`}
          >
            審核狀態
          </Link>
        </div>
      </AppHeader>

      {active === 'drafts'
        ? <DraftBox drafts={drafts.map((d) => ({
            id: d.id,
            merchant: d.merchant,
            amount: d.amount,
            date: d.date,
            category: d.category,
            account_name: d.account_name,
            receipt_url: d.receipt_url,
            missing: d.missing_fields.map((f) => f.label),
          }))} />
        : <MonthView month={month} />}
    </Screen>
  );
}
