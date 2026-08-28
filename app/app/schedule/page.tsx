import Link from 'next/link';
import { AppHeader, Card, CardHeader, Empty, Screen } from '@/components/ui';
import { listSchedules } from '@/lib/db/repositories';
import { currentRep } from '@/lib/miniapp/session';
import {
  WEEKDAY_TEXT, dateOf, dayLabel, monthLabel, shiftDate, shiftMonth, startOfWeek, today, weekday,
} from '@/lib/time';
import { EventCard } from './_event-card';

export const dynamic = 'force-dynamic';

/**
 * 日程。讀的就是公司行事曆（`schedules`），沒有同步的概念。
 *
 * 三種檢視回答不同的問題：日＝今天要做什麼、週＝這週排得滿不滿、月＝哪幾天是空的。
 * 檢視與日期放在網址，Bot 的卡片按鈕才能把人直接送到某一天。
 */
type View = 'day' | 'week' | 'month';

const VIEWS: Array<{ key: View; label: string }> = [
  { key: 'day', label: '日' },
  { key: 'week', label: '週' },
  { key: 'month', label: '月' },
];

/** 各檢視要抓的區間。 */
function rangeOf(view: View, date: string): { from: string; to: string } {
  if (view === 'day') return { from: date, to: date };
  if (view === 'week') {
    const from = startOfWeek(date);
    return { from, to: shiftDate(from, 6) };
  }
  const from = `${date.slice(0, 7)}-01`;
  return { from, to: shiftDate(shiftMonth(date.slice(0, 7), 1) + '-01', -1) };
}

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; d?: string }>;
}) {
  const { view: v, d } = await searchParams;
  const view: View = v === 'week' || v === 'month' ? v : 'day';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? d! : today();

  const rep = await currentRep();
  const { from, to } = rangeOf(view, date);
  const schedules = await listSchedules({ owner_id: rep.id, from, to });

  // 依日期分組，空的那幾天不出現 —— 月檢視才不會被 30 個空標題灌爆
  const byDate = new Map<string, typeof schedules>();
  for (const s of schedules) {
    const key = dateOf(s.starts_at);
    const bucket = byDate.get(key);
    if (bucket) bucket.push(s); else byDate.set(key, [s]);
  }

  const weekStart = startOfWeek(date);
  const weekDays = Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i));
  const busy = new Set(schedules.map((s) => dateOf(s.starts_at)));

  const step = view === 'month' ? 0 : view === 'week' ? 7 : 1;
  const prev = view === 'month' ? `${shiftMonth(date.slice(0, 7), -1)}-01` : shiftDate(date, -step);
  const next = view === 'month' ? `${shiftMonth(date.slice(0, 7), 1)}-01` : shiftDate(date, step);
  const heading = view === 'month' ? monthLabel(date.slice(0, 7))
    : view === 'week' ? `${dayLabel(weekStart)} – ${dayLabel(shiftDate(weekStart, 6))}`
    : dayLabel(date);

  return (
    <Screen tab="/app/schedule">
      <AppHeader>
        <h1 className="text-t19 font-semibold">日程</h1>

        <div className="mt-3 flex rounded-btn border border-line-1 p-[3px]">
          {VIEWS.map((x) => (
            <Link
              key={x.key}
              href={`/app/schedule?view=${x.key}&d=${date}`}
              className={`flex h-9 flex-1 items-center justify-center rounded-[3px] text-t125 ${
                view === x.key ? 'bg-ink font-semibold text-white' : 'text-text-2'
              }`}
            >
              {x.label}
            </Link>
          ))}
        </div>
      </AppHeader>

      {/* 一週日期列。有事的那天在數字下面點一顆點 */}
      {view !== 'month' ? (
        <div className="flex border-b border-line-2 bg-surface px-2 py-2">
          {weekDays.map((day) => {
            const on = day === date;
            return (
              <Link
                key={day}
                href={`/app/schedule?view=${view}&d=${day}`}
                className="flex flex-1 flex-col items-center gap-1 py-1"
              >
                <span className={`text-t10 ${on ? 'text-text-2' : 'text-text-4'}`}>
                  {WEEKDAY_TEXT[weekday(day)]}
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-t12 ${
                    on ? 'bg-ink font-semibold text-white' : 'text-text-2'
                  }`}
                >
                  {Number(day.slice(8))}
                </span>
                <span
                  className={`h-1 w-1 rounded-full ${
                    busy.has(day) ? (on ? 'bg-ink' : 'bg-ink-2') : 'bg-transparent'
                  }`}
                />
              </Link>
            );
          })}
        </div>
      ) : null}

      <div className="flex items-center justify-between border-b border-line-2 bg-surface px-2 py-1.5">
        <Link
          href={`/app/schedule?view=${view}&d=${prev}`}
          aria-label="上一頁"
          className="tap flex w-12 items-center justify-center rounded-btn text-t15 text-text-2"
        >
          ‹
        </Link>
        <span className="text-t125 font-semibold tabular-nums">{heading}</span>
        <Link
          href={`/app/schedule?view=${view}&d=${next}`}
          aria-label="下一頁"
          className="tap flex w-12 items-center justify-center rounded-btn text-t15 text-text-2"
        >
          ›
        </Link>
      </div>

      <div className="space-y-3 p-3.5">
        {byDate.size ? [...byDate.entries()].map(([day, items]) => (
          <Card key={day}>
            <CardHeader title={dayLabel(day)} meta={`${items.length} 件`} />
            {items.map((s, i) => <EventCard key={s.id} s={s} last={i === items.length - 1} />)}
          </Card>
        )) : (
          <Card><Empty>這段期間沒有日程。</Empty></Card>
        )}
      </div>
    </Screen>
  );
}
