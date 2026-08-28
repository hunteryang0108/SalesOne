import { z } from 'zod';
import {
  getOpportunities, getPipelineSummary, recordDemoEvent, searchOrders, updateOpportunity,
} from '@/lib/db/repositories';
import { ToolError, defineTool } from './types';

export const searchOrdersTool = defineTool({
  name: 'search_orders',
  kind: 'read',
  description:
    '查訂單。使用者說「某某那筆多少錢的訂單出了嗎」時用這支。'
    + 'amount_approx 可以直接傳使用者說的中文金額（例："180 萬"），系統會正規化並用 ±5% 比對。',
  schema: z.object({
    customer: z.string().optional().describe('客戶名關鍵字'),
    order_no: z.string().optional().describe('訂單號，例：SO-2026080018'),
    // 用字串而不是 union：Gemini 的 function schema 不吃 anyOf。
    // parseChineseAmount 兩種寫法都吃得下。
    amount_approx: z.string().optional().describe('概略金額，直接照使用者說的傳，例："180 萬" 或 "1800000"'),
    status: z.enum(['CONFIRMED', 'PARTIAL_SHIPPED', 'SHIPPED', 'DELAYED', 'CANCELLED']).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  async handler(input) {
    if (!input.customer && !input.order_no && input.amount_approx == null && !input.status) {
      throw new ToolError('search_orders 至少需要 customer / order_no / amount_approx / status 其中一個');
    }
    const orders = await searchOrders(input);
    return { orders, count: orders.length };
  },
});

export const getOpportunitiesTool = defineTool({
  name: 'get_opportunities',
  kind: 'read',
  description: '查商機。可依客戶、負責人、階段、風險篩選；不給參數時回負責人手上的全部商機與 pipeline 統計。',
  schema: z.object({
    account_id: z.string().optional(),
    owner_id: z.string().optional(),
    stage: z.enum(['QUALIFY', 'PROPOSAL', 'NEGOTIATION', 'CLOSING', 'WON', 'LOST']).optional(),
    risk: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  async handler(input, ctx) {
    const ownerId = input.owner_id ?? (input.account_id ? undefined : ctx.rep_id);
    const opportunities = await getOpportunities({ ...input, owner_id: ownerId });
    const pipeline = ownerId ? await getPipelineSummary(ownerId) : null;
    return { opportunities, count: opportunities.length, pipeline };
  },
});

export const updateOpportunityTool = defineTool({
  name: 'update_opportunity',
  kind: 'write',
  description: '更新商機的階段／機率／風險／預計結案日。只能由 /api/confirm 在使用者確認之後呼叫。',
  schema: z.object({
    opportunity_id: z.string(),
    stage: z.enum(['QUALIFY', 'PROPOSAL', 'NEGOTIATION', 'CLOSING', 'WON', 'LOST']).optional(),
    probability: z.number().int().min(0).max(100).optional(),
    risk: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    close_date: z.string().optional().describe('YYYY-MM-DD'),
    note: z.string().optional(),
  }),
  async handler(input, ctx) {
    const result = await updateOpportunity(input.opportunity_id, input);
    if (!result) throw new ToolError(`查不到 opportunity_id=${input.opportunity_id}`, 404, 'NOT_FOUND');
    const event = await recordDemoEvent({
      tool: 'update_opportunity',
      target: `${result.opportunity.id} ${result.diff.map((d) => `${d.field} ${d.from} → ${d.to}`).join(', ') || '無變更'}`,
      source: ctx.source,
      payload: { diff: result.diff, note: input.note ?? null, preview_id: ctx.preview_id ?? null },
    });
    return { opportunity: result.opportunity, diff: result.diff, demo_event_id: event.id };
  },
});
