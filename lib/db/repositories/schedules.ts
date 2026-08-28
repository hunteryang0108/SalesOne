/**
 * CalendarAdapter —— 公司行事曆的唯一出入口。
 *
 * **這裡沒有「同步」的概念。** `schedules` 就是行事曆本身，MVP 以 Mock（自己的 DB）實作。
 * 未來換成 Microsoft Graph / Google Calendar / 飛書 API 時只換這一層，
 * tool、UI、prompt 全部不動 —— 所以這個檔案之外不准直接查 schedules 表。
 * 見 SPEC.md §1「日程（Schedule）規則」。
 */
import { q, q1 } from '@/lib/db/client';
import type { Schedule, ScheduleKind, ScheduleOrigin } from '@/types/domain';

/** rep 的主行事曆。真接 API 時換成對方回傳的 calendar id。 */
export const PRIMARY_CALENDAR_ID = 'primary';

export type ScheduleRow = Schedule & {
  account_name: string | null;
  opportunity_name: string | null;
};

const SELECT = `
  select s.*, a.name as account_name, o.name as opportunity_name
  from schedules s
  left join accounts a on a.id = s.account_id
  left join opportunities o on o.id = s.opportunity_id`;

export interface ScheduleQuery {
  owner_id: string;
  /** 含這一天。'YYYY-MM-DD'，以 Asia/Taipei 判定。 */
  from: string;
  /** 含這一天。 */
  to: string;
  account_id?: string;
  kind?: ScheduleKind;
}

/**
 * 區間查詢。from / to 是台北時間的日期，這裡換算成該時區的日界線再比對，
 * 免得跨日的事件因為 UTC 位移掉到隔壁天。
 */
export async function listSchedules(opts: ScheduleQuery): Promise<ScheduleRow[]> {
  const where = [
    's.owner_id = $1',
    `(s.starts_at at time zone 'Asia/Taipei')::date between $2::date and $3::date`,
  ];
  const params: unknown[] = [opts.owner_id, opts.from, opts.to];
  if (opts.account_id) { params.push(opts.account_id); where.push(`s.account_id = $${params.length}`); }
  if (opts.kind) { params.push(opts.kind); where.push(`s.kind = $${params.length}`); }

  return q<ScheduleRow>(`${SELECT} where ${where.join(' and ')} order by s.starts_at asc`, params);
}

export async function getSchedule(id: string): Promise<ScheduleRow | null> {
  return q1<ScheduleRow>(`${SELECT} where s.id = $1`, [id]);
}

/** 同一位 rep 在這個時間區間內已經有的事件。用來擋重複預約。 */
export async function findConflicts(opts: {
  owner_id: string; starts_at: string; ends_at: string | null; exclude_id?: string;
}): Promise<ScheduleRow[]> {
  const ends = opts.ends_at ?? opts.starts_at;
  const params: unknown[] = [opts.owner_id, opts.starts_at, ends];
  let sql = `${SELECT} where s.owner_id = $1
    and s.starts_at < $3::timestamptz
    and coalesce(s.ends_at, s.starts_at + interval '60 minutes') > $2::timestamptz`;
  if (opts.exclude_id) { params.push(opts.exclude_id); sql += ` and s.id <> $${params.length}`; }
  return q<ScheduleRow>(`${sql} order by s.starts_at asc`, params);
}

export async function nextScheduleId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^sch_', ''), '')) as max from schedules where id ~ '^sch_[0-9]+$'`,
  );
  return `sch_${String(Number(r?.max ?? 300) + 1)}`;
}

export interface ScheduleInput {
  owner_id: string;
  title: string;
  kind: ScheduleKind;
  starts_at: string;
  ends_at?: string | null;
  location?: string | null;
  account_id?: string | null;
  opportunity_id?: string | null;
  attendees?: string[];
  note?: string | null;
  organizer?: string | null;
  created_via?: ScheduleOrigin;
}

/** 在行事曆上新增事件。Mock 只寫 DB，不寄邀請信。 */
export async function createSchedule(input: ScheduleInput): Promise<ScheduleRow> {
  const id = await nextScheduleId();
  await q(
    `insert into schedules (id, owner_id, title, kind, starts_at, ends_at, location,
                            account_id, opportunity_id, attendees, calendar_id, external_id,
                            organizer, note, created_via)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [id, input.owner_id, input.title, input.kind, input.starts_at, input.ends_at ?? null,
     input.location ?? null, input.account_id ?? null, input.opportunity_id ?? null,
     JSON.stringify(input.attendees ?? []), PRIMARY_CALENDAR_ID, `evt_${id}`,
     input.organizer ?? null, input.note ?? null, input.created_via ?? 'MINI_APP'],
  );
  return (await getSchedule(id))!;
}

export type SchedulePatch = Partial<Pick<Schedule,
  'title' | 'kind' | 'starts_at' | 'ends_at' | 'location' |
  'account_id' | 'opportunity_id' | 'expense_id' | 'meeting_id' | 'note'
>> & { attendees?: string[] };

const PATCHABLE = [
  'title', 'kind', 'starts_at', 'ends_at', 'location',
  'account_id', 'opportunity_id', 'expense_id', 'meeting_id', 'note',
] as const;

/** 更新事件。回傳 [更新後, 實際變動的欄位]，讓 tool 可以回 diff。 */
export async function updateSchedule(
  id: string, patch: SchedulePatch,
): Promise<{ schedule: ScheduleRow | null; changed: string[] }> {
  const before = await getSchedule(id);
  if (!before) return { schedule: null, changed: [] };

  const sets: string[] = [];
  const params: unknown[] = [];
  const changed: string[] = [];

  for (const k of PATCHABLE) {
    const v = patch[k];
    if (v === undefined) continue;
    if (before[k] === v) continue;
    params.push(v);
    sets.push(`${k} = $${params.length}`);
    changed.push(k);
  }
  if (patch.attendees !== undefined) {
    params.push(JSON.stringify(patch.attendees));
    sets.push(`attendees = $${params.length}`);
    changed.push('attendees');
  }
  if (!sets.length) return { schedule: before, changed: [] };

  params.push(id);
  await q(`update schedules set ${sets.join(', ')} where id = $${params.length}`, params);
  return { schedule: await getSchedule(id), changed };
}

/**
 * 把報銷單／會議紀錄掛回當天那場拜訪。
 *
 * bot 建單時呼叫 —— 日程頁只顯示關聯，不提供建立入口
 * （報銷與錄音一律從 LINE 開始，見 SPEC.md §9.6b）。
 * 只認「同一天、同一個客戶、還沒關聯過」的那一場，找不到就靜靜跳過。
 */
export async function linkToSchedule(opts: {
  owner_id: string;
  account_id: string | null;
  date: string;
  expense_id?: string;
  meeting_id?: string;
}): Promise<ScheduleRow | null> {
  if (!opts.account_id) return null;
  const column = opts.expense_id ? 'expense_id' : 'meeting_id';
  const value = opts.expense_id ?? opts.meeting_id;
  if (!value) return null;

  const target = await q1<{ id: string }>(
    `select s.id from schedules s
     where s.owner_id = $1 and s.account_id = $2
       and (s.starts_at at time zone 'Asia/Taipei')::date = $3::date
       and s.${column} is null
     order by s.starts_at asc limit 1`,
    [opts.owner_id, opts.account_id, opts.date],
  );
  if (!target) return null;

  await q(`update schedules set ${column} = $1 where id = $2`, [value, target.id]);
  return getSchedule(target.id);
}
