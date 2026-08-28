import { q, q1 } from '@/lib/db/client';
import type { ActionItem, Meeting, MeetingStatus } from '@/types/domain';

export type MeetingRow = Meeting & { account_name: string | null };

const SELECT = `select m.*, a.name as account_name from meetings m left join accounts a on a.id = m.account_id`;

export async function getMeeting(id: string): Promise<MeetingRow | null> {
  return q1<MeetingRow>(`${SELECT} where m.id = $1`, [id]);
}

export async function getMeetingsByDate(date: string): Promise<MeetingRow[]> {
  return q<MeetingRow>(`${SELECT} where m.date = $1 order by m.start_time asc nulls last`, [date]);
}

export async function getMeetingsByAccount(accountId: string, limit = 5): Promise<MeetingRow[]> {
  return q<MeetingRow>(`${SELECT} where m.account_id = $1 order by m.date desc limit $2`, [accountId, limit]);
}

export async function nextMeetingId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^mtg_', ''), '')) as max from meetings where id ~ '^mtg_[0-9]+$'`,
  );
  return `mtg_${String(Number(r?.max ?? 100) + 1).padStart(3, '0')}`;
}

export async function upsertMeeting(m: {
  id: string; account_id: string | null; date: string; title: string | null;
  start_time?: string | null; duration_min?: number | null; attendees?: string[];
  summary: string | null; transcript: string | null; action_items: ActionItem[];
  status: MeetingStatus;
}): Promise<MeetingRow> {
  await q(
    `insert into meetings (id, account_id, date, summary, transcript, action_items, title, start_time, duration_min, attendees, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     on conflict (id) do update set
       account_id = excluded.account_id, date = excluded.date, summary = excluded.summary,
       transcript = excluded.transcript, action_items = excluded.action_items, title = excluded.title,
       start_time = excluded.start_time, duration_min = excluded.duration_min,
       attendees = excluded.attendees, status = excluded.status`,
    [m.id, m.account_id, m.date, m.summary, m.transcript, JSON.stringify(m.action_items),
     m.title, m.start_time ?? null, m.duration_min ?? null, JSON.stringify(m.attendees ?? []), m.status],
  );
  return (await getMeeting(m.id))!;
}

export async function setMeetingStatus(id: string, status: MeetingRow['status']): Promise<void> {
  await q('update meetings set status = $2 where id = $1', [id, status]);
}
