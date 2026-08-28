/**
 * 模型供應商的中立介面。
 *
 * 上層（assistant / vision / transcribe）只認識這裡的型別，
 * 不知道底下是 OpenAI 還是 Gemini。要接第三家就多一個實作，不動上層。
 */
import type { z } from 'zod';

export type ProviderId = 'openai' | 'gemini';

/**
 * 思考強度。抽取欄位不需要推理，對話才需要。
 * OpenAI → reasoning.effort；Gemini → thinkingConfig。
 */
export type Reasoning = 'none' | 'low' | 'medium' | 'high';

/**
 * 影像解析度。OpenAI 只有 low/high/auto（medium 對到 auto）；
 * Gemini 對到 mediaResolution 的 LOW/MEDIUM/HIGH。
 */
export type ImageDetail = 'low' | 'medium' | 'high';

/** 一則訊息裡的內容片段。圖片與音檔一律用 Buffer + mime，由各家自己轉格式。 */
export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; data: Buffer; mime: string; detail?: ImageDetail }
  | { type: 'audio'; data: Buffer; mime: string };

export interface ToolCall {
  /** 供應商各自的呼叫識別碼；回傳 tool 結果時要帶回去。 */
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * 對話回合。tool 結果也是一個回合，這樣多輪 tool calling 才組得起來。
 *
 * assistant 回合的 `raw` 是**供應商原生的回覆內容**，下一輪要原樣送回去：
 *  - Gemini 3 的 thinking 模型會在 functionCall part 上附 `thoughtSignature`，漏掉會被打回 400。
 *  - OpenAI 的 reasoning 模型同理，reasoning item 要一起帶回去才接得上思路。
 * 有 `raw` 就用 `raw`，沒有才用 text / toolCalls 重建。
 */
export type Turn =
  | { role: 'user'; parts: Part[] }
  | { role: 'assistant'; text?: string; toolCalls?: ToolCall[]; raw?: unknown }
  | { role: 'tool'; callId: string; name: string; result: unknown };

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema（draft-2020-12）。各家 provider 自己轉成需要的方言。 */
  parameters: Record<string, unknown>;
}

export interface ChatRequest {
  instructions: string;
  turns: Turn[];
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none';
  reasoning?: Reasoning;
}

export interface ChatResult {
  text: string;
  toolCalls: ToolCall[];
  /** 供應商原生的回覆內容，原樣回填到下一輪的 assistant turn。 */
  raw?: unknown;
}

export interface StructuredRequest {
  instructions: string;
  turns: Turn[];
  schemaName: string;
  schema: z.ZodType;
  reasoning?: Reasoning;
}

export interface Provider {
  readonly id: ProviderId;
  readonly model: string;
  /** 多輪 tool calling 用。 */
  chat(req: ChatRequest): Promise<ChatResult>;
  /** 強制結構化輸出，回傳已經過 zod 驗證的物件。 */
  structured<T>(req: StructuredRequest): Promise<T>;
  /** 音檔轉逐字稿。 */
  transcribe(audio: Buffer, mime: string): Promise<string>;
}

export class ProviderError extends Error {
  constructor(readonly provider: ProviderId, message: string, readonly cause?: unknown) {
    super(`[${provider}] ${message}`);
  }
}

/** 從回應文字裡挖出 JSON（有些模型會包在 ```json 圍欄裡）。 */
export function parseJsonResponse(raw: string): unknown {
  const text = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(text);
  const body = fenced ? fenced[1] : text;
  try {
    return JSON.parse(body);
  } catch {
    // 有些模型會在 JSON 前後多講一句話，退而求其次抓第一個完整物件
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw new Error(`回應不是合法的 JSON：${body.slice(0, 200)}`);
  }
}
