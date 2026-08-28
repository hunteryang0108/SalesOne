import { z } from 'zod';
import { getPipelineSummary, getTasks, getTodayBrief, insertTask, nextTaskId, recordDemoEvent } from '@/lib/db/repositories';
import { today } from '@/lib/time';
import { defineTool } from './types';

export const getTasksTool = defineTool({
  name: 'get_tasks',
  kind: 'read',
  description: '查待辦。預設查目前業務自己、狀態 OPEN 的待辦。',
  schema: z.object({
    owner_id: z.string().optional(),
    due_before: z.string().optional().describe('YYYY-MM-DD'),
    status: z.enum(['OPEN', 'DONE']).optional(),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  async handler(input, ctx) {
    const tasks = await getTasks({ ...input, owner_id: input.owner_id ?? ctx.rep_id, status: input.status ?? 'OPEN' });
    return { tasks, count: tasks.length };
  },
});

export const getTodayBriefTool = defineTool({
  name: 'get_today_brief',
  kind: 'read',
  description:
    '今天的重點：行程、待辦、警示（AR 逾期／訂單延遲）與 pipeline 摘要。'
    + '使用者問「今天有什麼」「早安」「今日重點」時用這支。',
  schema: z.object({
    rep_id: z.string().optional(),
    date: z.string().optional().describe('YYYY-MM-DD，預設今天'),
  }),
  async handler(input, ctx) {
    const repId = input.rep_id ?? ctx.rep_id;
    const brief = await getTodayBrief(repId, input.date ?? today());
    return { ...brief, pipeline: await getPipelineSummary(repId) };
  },
});

export const createTask = defineTool({
  name: 'create_task',
  kind: 'write',
  description: '建立待辦。只能由 /api/confirm 在使用者確認之後呼叫。',
  schema: z.object({
    owner_id: z.string().optional(),
    account_id: z.string().nullish(),
    title: z.string().min(1),
    due_date: z.string().nullish().describe('YYYY-MM-DD'),
  }),
  async handler(input, ctx) {
    const id = await nextTaskId();
    const task = await insertTask({
      id,
      owner_id: input.owner_id ?? ctx.rep_id,
      account_id: input.account_id ?? null,
      title: input.title,
      due_date: input.due_date ?? null,
    });
    const event = await recordDemoEvent({
      tool: 'create_task',
      target: `${task.id} ${task.title}`,
      source: ctx.source,
      payload: { task, preview_id: ctx.preview_id ?? null },
    });
    return { task, demo_event_id: event.id };
  },
});
