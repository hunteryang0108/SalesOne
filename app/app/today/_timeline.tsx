import Link from 'next/link';
import { Tag } from '@/components/ui';
import { kindText } from '@/app/app/schedule/_labels';
import type { Alert, TodayBrief } from '@/types/domain';

/** 第一個節點固定在 08:30，把「需要注意」收在這裡。 */
const REMINDER_AT = '08:30';

type Item =
  | { at: string; kind: 'reminder'; alerts: Alert[] }
  | { at: string; kind: 'event'; event: TodayBrief['schedule'][number]; risky: boolean };

/**
 * 看板的當日時間軸。
 *
 * 讀的是 `schedules`（跟日程頁同一份），只顯示當天；跨日與查詢在日程頁。
 * 原本獨立的「需要注意」卡收進第一個節點 —— 一天的事按時間排成一條線，
 * 比兩張分開的卡更接近業務實際的閱讀順序。
 */
export function Timeline({ brief, now }: { brief: TodayBrief; now: string }) {
  const risky = new Set(brief.alerts.map((a) => a.account_id).filter(Boolean));

  const items: Item[] = [
    ...(brief.alerts.length ? [{ at: REMINDER_AT, kind: 'reminder' as const, alerts: brief.alerts }] : []),
    ...brief.schedule.map((e) => ({
      at: e.time,
      kind: 'event' as const,
      event: e,
      risky: !!e.account_id && risky.has(e.account_id),
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  if (!items.length) {
    return <p className="px-3.5 py-6 text-center text-t12 text-text-3">今天沒有安排。</p>;
  }

  // 現在所在的時段＝最後一個已經開始的節點；都還沒開始就是第一個
  let current = 0;
  for (let i = 0; i < items.length; i += 1) if (items[i].at <= now) current = i;

  return (
    <div className="px-3.5 pt-1 pb-3.5">
      {items.map((item, i) => {
        const on = i === current;
        const last = i === items.length - 1;
        return (
          <div key={`${item.at}-${i}`} className="flex gap-3">
            <span className={`w-11 shrink-0 pt-[1px] font-mono text-t11 ${on ? 'font-medium text-text-2' : 'text-text-4'}`}>
              {item.at}
            </span>

            {/* 時間軸的軌道：線在後、點在前 */}
            <div className="relative flex w-3 shrink-0 justify-center">
              {!last ? <span className="absolute inset-y-0 top-2 w-px bg-line-2" aria-hidden="true" /> : null}
              <span
                className={`relative mt-[5px] rounded-full ${on ? 'h-[9px] w-[9px] bg-ink' : 'h-[7px] w-[7px] bg-[#b9b6ae]'}`}
                aria-hidden="true"
              />
            </div>

            <div className={`min-w-0 flex-1 ${last ? 'pb-0' : 'pb-4'}`}>
              {item.kind === 'reminder'
                ? <ReminderNode alerts={item.alerts} />
                : <EventNode e={item.event} risky={item.risky} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReminderNode({ alerts }: { alerts: Alert[] }) {
  return (
    <div className="rounded-card border border-dashed border-line-1 bg-[#f6f4f0] px-3 py-2.5">
      <p className="text-t11 font-medium text-text-2">今日提醒</p>
      <div className="mt-1.5 space-y-1.5">
        {alerts.map((a, i) => (
          <Link
            key={`${a.kind}-${a.account_id}-${i}`}
            href={a.kind === 'EXPENSE_DRAFT' ? '/app/expenses?tab=drafts' : `/app/customer/${a.account_id}`}
            className="flex items-baseline justify-between gap-2"
          >
            <span className="min-w-0 flex-1 truncate text-t11 text-text-2">{a.title}</span>
            <span className="shrink-0 font-mono text-t11 font-medium text-warn">{a.metric}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function EventNode({ e, risky }: { e: TodayBrief['schedule'][number]; risky: boolean }) {
  const sub = [e.account_name, e.location, e.organizer ? `${e.organizer} 發出的會議邀請` : null]
    .filter(Boolean).join(' · ');

  return (
    <div className={risky ? 'border-l-[3px] border-warn pl-2.5' : ''}>
      <div className="flex items-baseline justify-between gap-2">
        <Link href={`/app/schedule/${e.id}`} className="min-w-0 truncate text-t125 font-semibold">
          {e.title}
        </Link>
        <Tag>{kindText(e.kind)}</Tag>
      </div>
      {sub ? <p className="mt-0.5 truncate text-t11 text-text-3">{sub}</p> : null}
      {e.ends ? <p className="mt-0.5 font-mono text-t10 text-text-4">到 {e.ends}</p> : null}

      {/* 錄音要在 LINE 裡做，所以這裡只有「已經有的東西」的入口 */}
      {e.account_id ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Link
            href={`/app/customer/${e.account_id}`}
            className="rounded-btn border border-action-line px-[9px] py-[4px] text-t11 font-medium text-action"
          >
            客戶全貌
          </Link>
          {e.meeting_id ? (
            <Link
              href={`/app/meeting/${e.meeting_id}`}
              className="rounded-btn border border-line-1 px-[9px] py-[4px] text-t11 font-medium text-text-2"
            >
              會議紀錄
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
