import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardHeader, Row, Screen, Tag } from '@/components/ui';
import { getOpportunities, getPreview, searchAccounts } from '@/lib/db/repositories';
import { dateOf, timeOf } from '@/lib/time';
import { ScheduleForm, type ScheduleFormValues } from '../_new-form';

export const dynamic = 'force-dynamic';

/** ISO → datetime-local 要的 'YYYY-MM-DDTHH:mm'，台北時間。 */
function toLocal(iso: string | null): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return '';
  return `${dateOf(iso)}T${timeOf(iso)}`;
}

/**
 * AI 建立的日程確認頁。
 *
 * 只有 LINE 的日程卡按「修改」會進來 —— 日程頁沒有「新增」按鈕，
 * 建立一律從對話開始。撞期與客戶名都是建立 Preview 時算好寫進 payload 的，
 * 這一頁不重算，看到的跟卡片上一樣。
 */
export default async function NewSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const { preview: previewId } = await searchParams;
  const preview = previewId ? await getPreview(previewId) : null;
  if (!preview || !['create_schedule', 'update_schedule'].includes(preview.tool)) notFound();

  const p = preview.payload as Record<string, unknown>;
  const conflicts = (p.conflicts as Array<{ title: string; when: string }> | undefined) ?? [];
  const update = preview.tool === 'update_schedule' ? String(p.schedule_id ?? '') : null;

  const [accounts, opportunities] = await Promise.all([
    searchAccounts({ limit: 20 }),
    getOpportunities({}),
  ]);

  const starts = String(p.starts_at ?? '');
  const initial: ScheduleFormValues = {
    title: String(p.title ?? ''),
    kind: String(p.kind ?? 'VISIT'),
    starts_at: toLocal(starts),
    ends_at: toLocal((p.ends_at as string) ?? null),
    location: String(p.location ?? ''),
    account_id: (p.account_id ?? null) as string | null,
    opportunity_id: (p.opportunity_id ?? null) as string | null,
    note: String(p.note ?? ''),
  };

  return (
    <Screen>
      <header className="border-b border-line-2 bg-surface px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href={`/app/schedule?view=day&d=${starts ? dateOf(starts) : ''}`}
              aria-label="返回日程"
              className="tap -ml-2 flex h-8 w-8 shrink-0 items-center justify-center text-t19 leading-none text-text-3"
            >
              ‹
            </Link>
            <h1 className="truncate text-t15 font-semibold">{update ? '修改日程' : '建立日程'}</h1>
          </div>
          <Tag tone="action">待確認</Tag>
        </div>
      </header>

      {/* AI 推測的關聯。講依據，但用人話 */}
      {p.account_name || p.opportunity_name ? (
        <div className="border-b border-action-line bg-action-bg px-4 py-2.5">
          <p className="text-t11 text-action">
            AI 依對話推測：
            {[p.account_name, p.opportunity_name].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : null}

      {conflicts.length ? (
        <div className="p-3.5 pb-0">
          <Card accent="warn">
            <CardHeader title="這個時段已經有安排" meta={`${conflicts.length} 件`} />
            {conflicts.map((c, i) => (
              <Row key={`${c.when}-${i}`} last={i === conflicts.length - 1}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-t12">{c.title}</span>
                  <span className="shrink-0 font-mono text-t11 text-warn">{c.when}</span>
                </div>
              </Row>
            ))}
          </Card>
        </div>
      ) : null}

      <div className="pt-3.5">
        <ScheduleForm
          previewId={preview.id}
          update={update}
          initial={initial}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          opportunities={opportunities.map((o) => ({ id: o.id, name: o.name, account_id: o.account_id }))}
        />
      </div>
    </Screen>
  );
}
