import { z } from 'zod';
import {
  getMeeting, insertTask, nextMeetingId, nextTaskId, recordDemoEvent,
  linkToSchedule, setMeetingStatus, updateOpportunity, upsertMeeting,
} from '@/lib/db/repositories';
import { today } from '@/lib/time';
import { defineTool } from './types';

const actionItemSchema = z.object({
  title: z.string(),
  owner: z.enum(['me', 'customer']),
  due_date: z.string().nullish().describe('YYYY-MM-DD'),
});

/**
 * 會議確認是一次「複合寫入」：meeting 落地 + 我方 action items 變成 task
 * + 商機欄位更新。三件事同一個 confirm，各自留 demo_event。
 */
export const createMeetingNote = defineTool({
  name: 'create_meeting_note',
  kind: 'write',
  description:
    '把確認過的會議摘要寫回：建立／更新 meeting、把 owner=me 的 action items 建成 task、'
    + '套用 opportunity_updates。只能由 /api/confirm 在使用者確認會議紀錄之後呼叫。',
  schema: z.object({
    meeting_id: z.string().optional().describe('已存在的會議 id；不給就新建'),
    account_id: z.string().nullish(),
    date: z.string().optional().describe('YYYY-MM-DD'),
    title: z.string().nullish(),
    summary: z.string().nullish(),
    transcript: z.string().nullish(),
    attendees: z.array(z.string()).optional(),
    duration_min: z.number().int().nullish(),
    start_time: z.string().nullish(),
    action_items: z.array(actionItemSchema).optional(),
    opportunity_updates: z.array(z.object({
      opportunity_id: z.string(),
      field: z.enum(['stage', 'probability', 'risk', 'close_date']),
      to: z.string(),
    })).optional(),
  }),
  async handler(input, ctx) {
    const existing = input.meeting_id ? await getMeeting(input.meeting_id) : null;
    const id = existing?.id ?? input.meeting_id ?? (await nextMeetingId());
    const actionItems = (input.action_items ?? existing?.action_items ?? []).map((a) => ({
      title: a.title,
      owner: a.owner,
      due_date: a.due_date ?? null,
      status: 'OPEN' as const,
    }));

    const meeting = await upsertMeeting({
      id,
      account_id: input.account_id ?? existing?.account_id ?? null,
      date: input.date ?? existing?.date ?? today(),
      title: input.title ?? existing?.title ?? '會議紀錄',
      start_time: input.start_time ?? existing?.start_time ?? null,
      duration_min: input.duration_min ?? existing?.duration_min ?? null,
      attendees: input.attendees ?? existing?.attendees ?? [],
      summary: input.summary ?? existing?.summary ?? null,
      transcript: input.transcript ?? existing?.transcript ?? null,
      action_items: actionItems,
      status: 'CONFIRMED',
    });
    await setMeetingStatus(id, 'CONFIRMED');

    // 掛回當天同一個客戶的那場拜訪。日程頁不提供「開始錄音」，關聯一律反向回填。
    await linkToSchedule({
      owner_id: ctx.rep_id,
      account_id: meeting.account_id,
      date: meeting.date,
      meeting_id: meeting.id,
    });

    // owner=me 的 action items 變成我的待辦
    const createdTasks = [];
    for (const a of actionItems.filter((x) => x.owner === 'me')) {
      const task = await insertTask({
        id: await nextTaskId(),
        owner_id: ctx.rep_id,
        account_id: meeting.account_id,
        title: a.title,
        due_date: a.due_date,
      });
      createdTasks.push(task);
    }

    // 商機更新
    const oppDiffs = [];
    for (const u of input.opportunity_updates ?? []) {
      const patch: Record<string, unknown> = {};
      patch[u.field] = u.field === 'probability' ? Number(u.to) : u.to;
      const r = await updateOpportunity(u.opportunity_id, patch);
      if (r) oppDiffs.push({ opportunity_id: u.opportunity_id, diff: r.diff });
    }

    const event = await recordDemoEvent({
      tool: 'create_meeting_note',
      target: `${meeting.id} ${meeting.title ?? ''} · task ×${createdTasks.length}`,
      source: ctx.source,
      payload: {
        meeting_id: meeting.id,
        tasks: createdTasks.map((t) => t.id),
        opportunity_updates: oppDiffs,
        preview_id: ctx.preview_id ?? null,
      },
    });

    return { meeting, tasks: createdTasks, opportunity_updates: oppDiffs, demo_event_id: event.id };
  },
});
