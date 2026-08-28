/**
 * Tool Registry —— LLM 能碰到的企業動作，全部在這裡註冊。
 *
 * CLAUDE.md 鐵則：
 *  1. 企業資料一律經 tool 取得，模型不得自行生成。
 *  2. 所有 write 必須 Preview → 使用者確認 → 才執行；沒有 confirm_token 的 write 一律 409。
 *  3. LLM 不得執行 SQL；只能呼叫這裡註冊的 tool，參數走 schema 驗證。
 *
 * 新增能力 = 在這裡多註冊一個 tool（＋ schema ＋ UI），不要另開架構。
 */
import { z } from 'zod';
import { verifyConfirmToken } from './confirm-token';
import { createAccount, createContact, getCustomer360Tool, searchContact, searchCustomer } from './customer';
import { createExpense, getExpenseDocuments, submitExpense, submitExpenseDocuments, updateExpenseDocument } from './expense';
import { searchKnowledgeTool } from './knowledge';
import { readBusinessCard, readReceipt, transcribeMeeting } from './media';
import { createMeetingNote } from './meeting';
import { getOpportunitiesTool, searchOrdersTool, updateOpportunityTool } from './order';
import { draftTalkTrackTool, searchSalesCasesTool } from './sales-case';
import { createScheduleTool, getScheduleDetailTool, getScheduleTool, updateScheduleTool } from './schedule';
import { createTask, getTasksTool, getTodayBriefTool } from './task';
import { ConfirmRequiredError, ToolError, type ToolContext, type ToolDef } from './types';

export * from './types';
export { signConfirmToken, verifyConfirmToken } from './confirm-token';

const ALL: ToolDef<never, unknown>[] = [
  // read
  searchCustomer, getCustomer360Tool, searchContact,
  getOpportunitiesTool, searchOrdersTool, getTasksTool,
  searchKnowledgeTool, getTodayBriefTool, searchSalesCasesTool, draftTalkTrackTool,
  readBusinessCard, readReceipt, transcribeMeeting, getExpenseDocuments,
  getScheduleTool, getScheduleDetailTool,
  // write
  createContact, createAccount, updateOpportunityTool, createTask,
  createExpense, submitExpense, submitExpenseDocuments, updateExpenseDocument, createMeetingNote,
  createScheduleTool, updateScheduleTool,
] as unknown as ToolDef<never, unknown>[];

export const registry = new Map<string, ToolDef<never, unknown>>(ALL.map((t) => [t.name, t]));

export function getTool(name: string): ToolDef<never, unknown> | undefined {
  return registry.get(name);
}

export function listTools(kind?: 'read' | 'write') {
  return ALL.filter((t) => !kind || t.kind === kind);
}

export interface ToolResult {
  ok: boolean;
  data?: unknown;
  error?: { code: string; message: string };
}

/**
 * Tool 的唯一執行路徑。/api/tools/:name、/api/confirm、assistant 都走這裡，
 * 規則檢查不會有第二個版本。
 */
export async function runTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<ToolResult> {
  const tool = getTool(name);
  if (!tool) {
    return { ok: false, error: { code: 'UNKNOWN_TOOL', message: `沒有註冊名為 ${name} 的 tool` } };
  }

  if (tool.kind === 'write') {
    if (!ctx.preview_id || !verifyConfirmToken(ctx.confirm_token, ctx.preview_id, name)) {
      const err = new ConfirmRequiredError(name);
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  const parsed = tool.schema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: 'INVALID_INPUT',
        message: z.prettifyError(parsed.error),
      },
    };
  }

  try {
    const data = await tool.handler(parsed.data as never, ctx);
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ToolError) return { ok: false, error: { code: err.code, message: err.message } };
    console.error(`[tool:${name}] failed`, err);
    return { ok: false, error: { code: 'INTERNAL', message: (err as Error).message } };
  }
}

export function statusForError(code: string | undefined): number {
  switch (code) {
    case 'UNKNOWN_TOOL': return 404;
    case 'NOT_FOUND': return 404;
    case 'CONFIRM_REQUIRED': return 409;
    case 'BAD_STATE': return 409;
    case 'ALREADY_COMMITTED': return 409;
    case 'EXPIRED': return 410;
    case 'NEEDS_USER_INPUT': return 400;
    case 'INVALID_INPUT': return 400;
    case 'TOOL_ERROR': return 400;
    default: return 500;
  }
}

/** 轉成 OpenAI Responses API 的 function tool 定義。 */
export function toOpenAITools() {
  return ALL.map((t) => ({
    type: 'function' as const,
    name: t.name,
    description: t.description,
    parameters: z.toJSONSchema(t.schema, { io: 'input' }) as Record<string, unknown>,
    strict: false,
  }));
}
