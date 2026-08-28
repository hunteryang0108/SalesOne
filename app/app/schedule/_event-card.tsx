import Link from 'next/link';
import { Tag } from '@/components/ui';
import type { ScheduleRow } from '@/lib/db/repositories';
import { timeRange } from '@/lib/time';
import { kindText } from './_labels';

/** 卡片下緣的關聯。沒關聯就顯示灰字「未建立」，讓使用者知道那件事還沒做。 */
function Chip({ label, value, href }: { label: string; value: string | null; href?: string }) {
  const body = (
    <span
      className={`inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-[3px] text-t10 ${
        value ? 'border-line-1 text-text-2' : 'border-line-3 text-text-4'
      }`}
    >
      {label}
      <span className={value ? 'font-medium' : ''}>{value ?? '未建立'}</span>
    </span>
  );
  return value && href ? <Link href={href}>{body}</Link> : body;
}

export function EventCard({ s, last = false }: { s: ScheduleRow; last?: boolean }) {
  // 行事曆上原本就有的邀請：講清楚是誰發的
  const invited = s.created_via === 'CALENDAR' && s.organizer;

  return (
    <div className={last ? '' : 'border-b border-line-3'}>
      <Link href={`/app/schedule/${s.id}`} className="block px-3.5 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="shrink-0 font-mono text-t12 font-medium">{timeRange(s.starts_at, s.ends_at)}</span>
          <Tag>{kindText(s.kind)}</Tag>
        </div>

        <p className="mt-1.5 text-t125 font-medium">{s.title}</p>
        <p className="mt-1 truncate text-t11 text-text-3">
          {[s.account_name, s.location, invited ? `${s.organizer} 發出的會議邀請` : null]
            .filter(Boolean).join(' · ')}
        </p>

        {s.account_id ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Chip label="客戶" value={s.account_name} href={`/app/customer/${s.account_id}`} />
            {s.opportunity_id ? <Chip label="商機" value={s.opportunity_name} /> : null}
            {s.kind === 'VISIT' ? (
              <Chip label="報銷" value={s.expense_id ? '已建立' : null} href={`/app/expense/${s.expense_id}`} />
            ) : null}
            {s.meeting_id ? <Chip label="會議紀錄" value="已建立" href={`/app/meeting/${s.meeting_id}`} /> : null}
          </div>
        ) : null}
      </Link>
    </div>
  );
}
