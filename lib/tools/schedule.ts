import { z } from 'zod';
import {
  createSchedule, findConflicts, getCustomer360, getExpense, getMeeting, getOpportunity,
  getSchedule, listSchedules, recordDemoEvent, updateSchedule,
} from '@/lib/db/repositories';
import { dayLabel, dateOf, timeRange } from '@/lib/time';
import { ToolError, defineTool } from './types';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式是 YYYY-MM-DD');

export const getScheduleTool = defineTool({
  name: 'get_schedule',
  kind: 'read',
  description:
    '查行事曆上的日程。「我明天有什麼行程」「這週跟宏達電子約了什麼」「下週二早上有空嗎」都用這一支。'
    + 'from / to 是台北時間的日期，含頭含尾；查單日就兩個都填同一天。'
    + '**要建立日程之前也一定要先用這支查一次同時段有沒有事**，衝突由系統判定，不要自己推。',
  schema: z.object({
    rep_id: z.string(),
    from: DATE,
    to: DATE,
    account_id: z.string().nullish().describe('只看跟某個客戶有關的'),
    kind: z.enum(['VISIT', 'ONLINE', 'INTERNAL', 'TASK']).nullish(),
  }),
  async handler(input) {
    const schedules = await listSchedules({
      owner_id: input.rep_id,
      from: input.from,
      to: input.to,
      account_id: input.account_id ?? undefined,
      kind: input.kind ?? undefined,
    });
    return { schedules, count: schedules.length, from: input.from, to: input.to };
  },
});

export const getScheduleDetailTool = defineTool({
  name: 'get_schedule_detail',
  kind: 'read',
  description:
    '看一筆日程的完整內容：關聯的客戶、商機、報銷單、會議紀錄與出席者。'
    + '使用者問「那場拜訪的細節」「那天跟誰見面」時用這支。',
  schema: z.object({ schedule_id: z.string() }),
  async handler(input) {
    const schedule = await getSchedule(input.schedule_id);
    if (!schedule) throw new ToolError(`查不到日程 ${input.schedule_id}`, 404, 'NOT_FOUND');

    const [customer, opportunity, expense, meeting] = await Promise.all([
      schedule.account_id ? getCustomer360(schedule.account_id) : null,
      schedule.opportunity_id ? getOpportunity(schedule.opportunity_id) : null,
      schedule.expense_id ? getExpense(schedule.expense_id) : null,
      schedule.meeting_id ? getMeeting(schedule.meeting_id) : null,
    ]);

    return {
      schedule,
      account: customer?.account ?? null,
      contacts: customer?.contacts ?? [],
      opportunity,
      expense,
      meeting,
    };
  },
});

const KIND = z.enum(['VISIT', 'ONLINE', 'INTERNAL', 'TASK']);
const TS = z.string().describe('ISO 8601 含時區，例：2026-08-25T10:00:00+08:00');

/** 預設一小時。模型只給開始時間時用這個補。 */
const DEFAULT_MINUTES = 60;

function endOrDefault(starts: string, ends: string | null | undefined): string {
  if (ends) return ends;
  return new Date(Date.parse(starts) + DEFAULT_MINUTES * 60_000).toISOString();
}

/**
 * Preview 時補上系統判定的事實：撞期，以及 id 對應的名字。
 *
 * 名字要一起放進 payload —— 卡片與確認頁只讀 payload，
 * 不然畫面上會出現 `acc_007` 這種東西（SPEC.md §8.1）。
 */
async function schedulePreviewFacts(
  ctx: { rep_id: string },
  input: { starts_at?: string | null; ends_at?: string | null; account_id?: string | null; opportunity_id?: string | null },
  excludeId?: string,
): Promise<Record<string, unknown>> {
  const [conflicts, customer, opportunity] = await Promise.all([
    input.starts_at && !Number.isNaN(Date.parse(input.starts_at))
      ? findConflicts({
          owner_id: ctx.rep_id,
          starts_at: input.starts_at,
          ends_at: endOrDefault(input.starts_at, input.ends_at),
          exclude_id: excludeId,
        })
      : Promise.resolve([]),
    input.account_id ? getCustomer360(input.account_id) : Promise.resolve(null),
    input.opportunity_id ? getOpportunity(input.opportunity_id) : Promise.resolve(null),
  ]);

  return {
    conflicts: conflicts.map((c) => ({
      id: c.id,
      title: c.title,
      when: `${dayLabel(dateOf(c.starts_at))} ${timeRange(c.starts_at, c.ends_at)}`,
    })),
    account_name: customer?.account.name ?? null,
    opportunity_name: opportunity?.name ?? null,
  };
}

export const createScheduleTool = defineTool({
  name: 'create_schedule',
  kind: 'write',
  description:
    '在公司行事曆上新增一筆日程。使用者說「下週二早上跟宏達電子約二期報價回覆」時用這支。'
    + '相對時間要自己換算成含時區的 ISO 時間（Asia/Taipei，+08:00）：沒指定時長就抓 60 分鐘，'
    + '「早上」是 10:00、「下午」是 14:00。'
    + '**呼叫前先用 get_schedule 查那天有什麼**；撞期與否由系統判定並寫進 Preview，你不用自己比。'
    + '客戶名先用 search_customer 換成 account_id；提到案名、或該客戶只有一個進行中商機時帶上 opportunity_id。'
    + '只能由 /api/confirm 呼叫。',
  schema: z.object({
    title: z.string(),
    kind: KIND,
    starts_at: TS,
    ends_at: TS.nullish().describe('不給就是開始後 60 分鐘'),
    location: z.string().nullish(),
    account_id: z.string().nullish(),
    opportunity_id: z.string().nullish(),
    attendees: z.array(z.string()).nullish(),
    note: z.string().nullish(),
  }),
  async onPreview(input, ctx) {
    return schedulePreviewFacts(ctx, input);
  },
  async handler(input, ctx) {
    const schedule = await createSchedule({
      owner_id: ctx.rep_id,
      title: input.title,
      kind: input.kind,
      starts_at: input.starts_at,
      ends_at: endOrDefault(input.starts_at, input.ends_at),
      location: input.location ?? null,
      account_id: input.account_id ?? null,
      opportunity_id: input.opportunity_id ?? null,
      attendees: input.attendees ?? [],
      note: input.note ?? null,
      created_via: ctx.source === 'LINE' ? 'LINE' : 'MINI_APP',
    });

    const event = await recordDemoEvent({
      tool: 'create_schedule',
      target: `${schedule.id} ${dayLabel(dateOf(schedule.starts_at))} ${schedule.title}`,
      source: ctx.source,
      payload: { schedule, preview_id: ctx.preview_id ?? null },
    });
    return { schedule, demo_event_id: event.id };
  },
});

export const updateScheduleTool = defineTool({
  name: 'update_schedule',
  kind: 'write',
  description:
    '改一筆已存在的日程（改期、換地點、補客戶或商機）。使用者說「那場改到週四下午」時用這支。'
    + '改時間一樣要換算成含時區的 ISO 時間，撞期由系統判定。只能由 /api/confirm 呼叫。',
  schema: z.object({
    schedule_id: z.string(),
    title: z.string().nullish(),
    kind: KIND.nullish(),
    starts_at: TS.nullish(),
    ends_at: TS.nullish(),
    location: z.string().nullish(),
    account_id: z.string().nullish(),
    opportunity_id: z.string().nullish(),
    note: z.string().nullish(),
  }),
  async onPreview(input, ctx) {
    return schedulePreviewFacts(ctx, input, input.schedule_id);
  },
  async handler(input, ctx) {
    const existing = await getSchedule(input.schedule_id);
    if (!existing) throw new ToolError(`查不到日程 ${input.schedule_id}`, 404, 'NOT_FOUND');

    const { schedule_id: _id, ...patch } = input;
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== null));
    if (clean.starts_at && !clean.ends_at) {
      clean.ends_at = endOrDefault(String(clean.starts_at), null);
    }

    const { schedule, changed } = await updateSchedule(input.schedule_id, clean);
    const event = await recordDemoEvent({
      tool: 'update_schedule',
      target: `${input.schedule_id} ${changed.join('、') || '無變動'}`,
      source: ctx.source,
      payload: { schedule, changed, preview_id: ctx.preview_id ?? null },
    });
    return { schedule, changed, demo_event_id: event.id };
  },
});
