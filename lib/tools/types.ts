import type { z } from 'zod';

export type ToolKind = 'read' | 'write';

/** Write 的來源，會寫進 demo_events.source，Demo Console 直接顯示。 */
export type ToolSource = 'LINE' | 'MINI App' | 'Meeting' | 'admin' | 'api';

export interface ToolContext {
  /** LINE user id，或內部呼叫時的 'system'。 */
  user_id: string;
  rep_id: string;
  source: ToolSource;
  /** write tool 必備；由 /api/confirm 在確認 preview 後簽發。 */
  confirm_token?: string;
  /** 觸發這次 write 的 preview，會記進 demo_events。 */
  preview_id?: string;
}

export interface ToolDef<I = unknown, O = unknown> {
  name: string;
  kind: ToolKind;
  /** 給模型看的說明，寫清楚「什麼時候該用」而不是「怎麼實作」。 */
  description: string;
  schema: z.ZodType<I>;
  handler: (input: I, ctx: ToolContext) => Promise<O>;
  /**
   * write tool 專用：建立 Preview 時要一併算出來、放進 payload 的東西。
   *
   * 給的是**系統判定的事實**（例如日程撞期），不是模型的推測 ——
   * 卡片與確認頁直接讀 payload，同一張 Preview 每次看到的結論都一樣。
   * 丟錯不該擋住 Preview 建立，呼叫端會吞掉。
   */
  onPreview?: (input: Partial<I>, ctx: ToolContext) => Promise<Record<string, unknown>>;
}

export function defineTool<I, O>(def: ToolDef<I, O>): ToolDef<I, O> {
  return def;
}

export class ToolError extends Error {
  constructor(message: string, readonly status = 400, readonly code = 'TOOL_ERROR') {
    super(message);
  }
}

/** 缺 confirm_token 的 write 一律 409（CLAUDE.md 鐵則 2）。 */
export class ConfirmRequiredError extends ToolError {
  constructor(tool: string) {
    super(`${tool} 是 write tool，必須先產生 Preview 並由使用者確認`, 409, 'CONFIRM_REQUIRED');
  }
}
