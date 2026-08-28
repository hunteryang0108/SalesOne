import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardHeader, Row, Screen, Tag } from '@/components/ui';
import { EXPENSE_STATUS_TEXT, EXPENSE_STATUS_TONE, STAGE_TEXT } from '@/lib/ai/labels';
import { getCustomer360, getExpense, getMeeting, getOpportunity, getSchedule } from '@/lib/db/repositories';
import { compactTwd, twd } from '@/lib/format';
import { dateOf, dayLabel, timeRange } from '@/lib/time';
import { kindText } from '../_labels';

export const dynamic = 'force-dynamic';

/**
 * 日程詳情。
 *
 * 這一頁**只顯示關聯，不建立關聯** —— 報銷與錄音一律從 LINE 開始（SPEC.md §9.6b），
 * bot 建單時由 linkToSchedule() 掛回這一場。所以底部沒有「建立報銷」「開始錄音」。
 */
export default async function ScheduleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSchedule(id);
  if (!s) notFound();

  const [customer, opportunity, expense, meeting] = await Promise.all([
    s.account_id ? getCustomer360(s.account_id) : null,
    s.opportunity_id ? getOpportunity(s.opportunity_id) : null,
    s.expense_id ? getExpense(s.expense_id) : null,
    s.meeting_id ? getMeeting(s.meeting_id) : null,
  ]);

  const day = dateOf(s.starts_at);
  const ar = customer?.ar;
  const atRisk = (ar?.overdue_days ?? 0) >= 30;

  return (
    <Screen>
      <header className="border-b border-line-2 bg-surface px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href={`/app/schedule?view=day&d=${day}`}
              aria-label="返回日程"
              className="tap -ml-2 flex h-8 w-8 shrink-0 items-center justify-center text-t19 leading-none text-text-3"
            >
              ‹
            </Link>
            <h1 className="truncate text-t15 font-semibold">{s.title}</h1>
          </div>
          <Tag>{kindText(s.kind)}</Tag>
        </div>
        <p className="mt-1.5 font-mono text-t11 text-text-3">
          {dayLabel(day)} {timeRange(s.starts_at, s.ends_at)}
          {s.location ? ` · ${s.location}` : ''}
        </p>
      </header>

      {/* 行事曆上原本就有的邀請，講清楚是誰發的 */}
      {s.created_via === 'CALENDAR' && s.organizer ? (
        <div className="border-b border-line-2 bg-fill px-4 py-2.5">
          <p className="text-t11 text-text-2">{s.organizer} 發出的會議邀請</p>
        </div>
      ) : null}

      {atRisk ? (
        <div className="border-b border-warn-line bg-warn-bg px-4 py-2.5">
          <p className="text-t11 text-warn">
            {customer!.account.name} 應收逾期 {ar!.overdue_days} 天 {twd(ar!.overdue_amount)}
          </p>
        </div>
      ) : null}

      <div className="space-y-3 p-3.5">
        {customer ? (
          <Card>
            <CardHeader title="客戶" meta={customer.account.tier ? `TIER ${customer.account.tier}` : undefined} />
            <Row>
              <Link href={`/app/customer/${customer.account.id}`} className="flex items-baseline justify-between gap-2">
                <span className="text-t125 font-medium">{customer.account.name}</span>
                <span className="text-t11 text-action">客戶全貌 ›</span>
              </Link>
              <p className="mt-1 text-t11 text-text-3">
                {[customer.account.industry, `YTD ${compactTwd(customer.account.revenue_ytd)}`]
                  .filter(Boolean).join(' · ')}
              </p>
            </Row>
            {opportunity ? (
              <Row last>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-t12">{opportunity.name}</span>
                  <span className="shrink-0 font-mono text-t12">{compactTwd(opportunity.amount)}</span>
                </div>
                <p className="mt-1 text-t11 text-text-3">
                  {STAGE_TEXT[opportunity.stage] ?? opportunity.stage} · {opportunity.probability}%
                  {opportunity.competitor ? ` · 競品 ${opportunity.competitor}` : ''}
                </p>
              </Row>
            ) : null}
          </Card>
        ) : null}

        {s.attendees.length ? (
          <Card>
            <CardHeader title="出席者" meta={`${s.attendees.length} 人`} />
            <Row last>
              <p className="text-t12 leading-[1.7]">{s.attendees.join('、')}</p>
            </Row>
          </Card>
        ) : null}

        {/* 關聯：有就給連結，沒有就說還沒建立 —— 建立的入口在 LINE */}
        <Card>
          <CardHeader title="關聯" />
          <Row>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-t12 text-text-2">報銷單</span>
              {expense ? (
                <Link href={`/app/expense/${expense.id}`} className="text-t12 text-action">
                  {expense.merchant} {twd(expense.amount)} ›
                </Link>
              ) : (
                <span className="text-t11 text-text-4">未建立</span>
              )}
            </div>
            {expense ? (
              <p className="mt-1 text-right">
                <Tag tone={EXPENSE_STATUS_TONE[expense.status] ?? 'ink'}>
                  {EXPENSE_STATUS_TEXT[expense.status] ?? expense.status}
                </Tag>
              </p>
            ) : null}
          </Row>
          <Row last>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-t12 text-text-2">會議紀錄</span>
              {meeting ? (
                <Link href={`/app/meeting/${meeting.id}`} className="text-t12 text-action">
                  {meeting.title ?? '會議紀錄'} ›
                </Link>
              ) : (
                <span className="text-t11 text-text-4">未建立</span>
              )}
            </div>
          </Row>
        </Card>

        {s.note ? (
          <Card>
            <CardHeader title="備註" />
            <Row last><p className="text-t12 leading-[1.7]">{s.note}</p></Row>
          </Card>
        ) : null}
      </div>
    </Screen>
  );
}
