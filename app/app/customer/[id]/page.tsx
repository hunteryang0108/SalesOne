import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppHeader, Card, CardHeader, Empty, Row, Screen, Tag } from '@/components/ui';
import { ORDER_STATUS_TAG, STAGE_TEXT } from '@/lib/ai/labels';
import { getCustomer360 } from '@/lib/db/repositories';
import { compactTwd, twd } from '@/lib/format';
import { shortDate } from '@/lib/time';
import type { Contact } from '@/types/domain';

export const dynamic = 'force-dynamic';

function relativeTime(iso: string): string | null {
  const diff = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diff) || diff < 0) return null;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return '剛剛';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  return null;
}

/** 24 小時內、由名片建檔進來的聯絡人標 NEW。 */
function newContactNote(c: Contact): string | null {
  if (c.source !== 'business_card') return null;
  const rel = relativeTime(c.created_at);
  return rel ? `名片建檔 ${rel}` : null;
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCustomer360(id);
  if (!c) notFound();

  const openOpps = c.opportunities.filter((o) => !['WON', 'LOST'].includes(o.stage));
  const recentMeeting = c.meetings.find((m) => (m.summary ?? '').length > 0);

  return (
    <Screen tab="/app/customers">
      <AppHeader>
        <div className="flex items-center justify-between">
          <Link href="/app/customers" className="text-t11 text-text-3">← 客戶</Link>
          <Link
            href={`/app/today`}
            className="rounded-btn border border-action-line px-[9px] py-[4px] text-t11 font-medium text-action"
          >
            問 AI
          </Link>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <h1 className="text-t19 font-semibold">{c.account.name}</h1>
          {c.account.tier ? <Tag>TIER {c.account.tier}</Tag> : null}
        </div>
        <p className="mt-1 text-t11 text-text-3">
          {[c.account.industry, c.owner ? `負責人 ${c.owner.name}` : null].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-3.5 flex gap-6">
          <div>
            <p className="font-mono text-t10 tracking-[0.05em] text-text-4">REVENUE YTD</p>
            <p className="mt-1 text-t15 font-semibold">NT$ {compactTwd(c.account.revenue_ytd)}</p>
          </div>
          <div>
            <p className="font-mono text-t10 tracking-[0.05em] text-text-4">AR BALANCE</p>
            <p className="mt-1 text-t15 font-semibold">NT$ {compactTwd(c.ar.balance)}</p>
          </div>
          <div>
            <p className="font-mono text-t10 tracking-[0.05em] text-text-4">OVERDUE</p>
            <p className={`mt-1 text-t15 font-semibold ${c.ar.overdue_days > 0 ? 'text-warn' : ''}`}>
              {c.ar.overdue_days} 天
            </p>
          </div>
        </div>
      </AppHeader>

      <div className="space-y-3 p-3.5">
        {/* 商機 */}
        <Card>
          <CardHeader title={`商機 ${openOpps.length}`} meta={`NT$ ${compactTwd(c.pipeline_total)}`} />
          {openOpps.length === 0 ? <Empty>目前沒有進行中的商機。</Empty> : openOpps.map((o, i) => (
            <Row key={o.id} last={i === openOpps.length - 1}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-t125 font-medium">{o.name}</span>
                <span className="shrink-0 font-mono text-t125 font-medium">{compactTwd(o.amount)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Tag>{STAGE_TEXT[o.stage] ?? o.stage}</Tag>
                <Tag>{o.probability}%</Tag>
                {o.competitor ? <Tag tone="warn">{o.competitor}</Tag> : null}
              </div>
              <p className="mt-1.5 text-t11 text-text-3">
                {[o.close_date ? `預計 ${shortDate(o.close_date)} 結案` : null, o.risk === 'HIGH' ? '風險偏高' : null]
                  .filter(Boolean).join(' · ')}
              </p>
            </Row>
          ))}
        </Card>

        {/* 聯絡人 */}
        <Card>
          <CardHeader title={`聯絡人 ${c.contacts.length}`} />
          {c.contacts.map((ct, i) => {
            const note = newContactNote(ct);
            return (
              <Row key={ct.id} last={i === c.contacts.length - 1}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-t125 font-semibold">{ct.name}</span>
                      {note ? <span className="font-mono text-t10 text-action">NEW</span> : null}
                    </div>
                    <p className="mt-0.5 text-t11 text-text-3">
                      {[ct.title, ct.role_note, note].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {ct.phone ? (
                    <a href={`tel:${ct.phone}`} className="shrink-0 text-t11 text-action">撥號</a>
                  ) : null}
                </div>
              </Row>
            );
          })}
        </Card>

        {/* 訂單 */}
        <Card>
          <CardHeader title={`訂單 ${c.orders.length}`} />
          {c.orders.map((o, i) => (
            <Row key={o.id} last={i === c.orders.length - 1}>
              <div className="flex items-baseline justify-between gap-2 font-mono text-t115">
                <span>{o.order_no}</span>
                <span className={o.status === 'DELAYED' ? 'text-warn' : 'text-text-3'}>
                  {ORDER_STATUS_TAG[o.status] ?? o.status} · {o.shipped_percentage}%
                </span>
              </div>
              <p className="mt-1 text-t11 text-text-3">{twd(o.amount)} · 交期 {shortDate(o.delivery_date)}</p>
            </Row>
          ))}
        </Card>

        {/* 最近會議 */}
        <Card>
          <CardHeader title="最近會議" />
          {!recentMeeting ? <Empty>還沒有會議紀錄。</Empty> : (
            <Row last>
              <p className="text-t125 font-semibold">
                {shortDate(recentMeeting.date)} {recentMeeting.title}
              </p>
              <p className="mt-0.5 text-t11 text-text-3">
                action items {recentMeeting.action_items.length}
                （{recentMeeting.action_items.filter((a) => a.status === 'DONE').length} 已完成）
              </p>
              <Link
                href={`/app/meeting/${recentMeeting.id}`}
                className="mt-2 inline-flex rounded-btn border border-action-line px-[9px] py-[4px] text-t11 font-medium text-action"
              >
                開啟會議紀錄
              </Link>
            </Row>
          )}
        </Card>
      </div>
    </Screen>
  );
}
