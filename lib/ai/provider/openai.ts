/** OpenAI 實作（Responses API）。 */
import OpenAI from 'openai';
import type { ResponseInput, ResponseInputItem } from 'openai/resources/responses/responses';
import {
  ProviderError, parseJsonResponse,
  type ChatRequest, type ChatResult, type ImageDetail, type Part, type Provider,
  type Reasoning, type StructuredRequest, type Turn,
} from './types';
import { toOpenAiSchema } from './schema';

/** OpenAI 沒有 medium，對到 auto。 */
function toDetail(detail: ImageDetail | undefined): 'low' | 'high' | 'auto' {
  if (detail === 'high') return 'high';
  if (detail === 'medium') return 'auto';
  return 'low';
}

/** reasoning.effort 沒給就不送，讓模型用預設。 */
function toReasoning(r: Reasoning | undefined) {
  return r ? { reasoning: { effort: r } } : {};
}

function toContent(parts: Part[]): unknown[] {
  return parts.map((p) => {
    if (p.type === 'text') return { type: 'input_text', text: p.text };
    if (p.type === 'image') {
      return {
        type: 'input_image',
        image_url: `data:${p.mime};base64,${p.data.toString('base64')}`,
        detail: toDetail(p.detail),
      };
    }
    // Responses API 目前不吃 inline 音檔；音檔一律先經 transcribe() 轉成文字
    return { type: 'input_text', text: '（音檔內容已另行轉為逐字稿）' };
  });
}

/** 匯出僅供測試檢查用。 */
export function toInput(turns: Turn[]): ResponseInput {
  const input: ResponseInput = [];
  for (const t of turns) {
    if (t.role === 'user') {
      input.push({ role: 'user', content: toContent(t.parts) } as unknown as ResponseInputItem);
    } else if (t.role === 'assistant') {
      // 原樣重播模型回過的 output item —— reasoning item 也在裡面，
      // 帶回去模型才接得上上一輪的思路。
      if (Array.isArray(t.raw) && t.raw.length) {
        for (const item of t.raw) input.push(item as ResponseInputItem);
      } else {
        for (const c of t.toolCalls ?? []) {
          input.push({
            type: 'function_call',
            call_id: c.id,
            name: c.name,
            arguments: JSON.stringify(c.arguments),
          } as unknown as ResponseInputItem);
        }
        if (t.text) input.push({ role: 'assistant', content: t.text } as ResponseInputItem);
      }
    } else {
      input.push({
        type: 'function_call_output',
        call_id: t.callId,
        output: JSON.stringify(t.result).slice(0, 24_000),
      } as unknown as ResponseInputItem);
    }
  }
  return input;
}

export function createOpenAiProvider(): Provider {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new ProviderError('openai', 'OPENAI_API_KEY 未設定');
  const client = new OpenAI({ apiKey });
  const model = process.env.OPENAI_MODEL ?? 'gpt-5.6-luna';

  return {
    id: 'openai',
    model,

    async chat(req: ChatRequest): Promise<ChatResult> {
      try {
        const res = await client.responses.create({
          model,
          instructions: req.instructions,
          input: toInput(req.turns),
          ...toReasoning(req.reasoning),
          ...(req.tools?.length
            ? {
                tools: req.tools.map((t) => ({
                  type: 'function' as const,
                  name: t.name,
                  description: t.description,
                  parameters: t.parameters,
                  strict: false,
                })),
                tool_choice: req.toolChoice ?? 'auto',
              }
            : {}),
        });

        return {
          text: res.output_text?.trim() ?? '',
          toolCalls: res.output
            .filter((o) => o.type === 'function_call')
            .map((o) => ({
              id: o.call_id,
              name: o.name,
              arguments: safeArgs(o.arguments),
            })),
          raw: res.output,
        };
      } catch (err) {
        throw new ProviderError('openai', `chat 失敗：${(err as Error).message}`, err);
      }
    },

    async structured<T>(req: StructuredRequest): Promise<T> {
      try {
        const res = await client.responses.create({
          model,
          instructions: req.instructions,
          input: toInput(req.turns),
          ...toReasoning(req.reasoning),
          text: {
            format: {
              type: 'json_schema',
              name: req.schemaName,
              schema: toOpenAiSchema(req.schema),
              strict: false,
            },
          },
        });
        return req.schema.parse(parseJsonResponse(res.output_text)) as T;
      } catch (err) {
        throw new ProviderError('openai', `structured 失敗：${(err as Error).message}`, err);
      }
    },

    async transcribe(audio: Buffer, mime: string): Promise<string> {
      try {
        const ext = mime.includes('mpeg') ? 'mp3' : mime.includes('wav') ? 'wav' : 'm4a';
        const file = new File([new Uint8Array(audio)], `meeting.${ext}`, { type: mime });
        const r = await client.audio.transcriptions.create({
          file,
          model: process.env.OPENAI_TRANSCRIBE_MODEL ?? 'whisper-1',
        });
        return r.text;
      } catch (err) {
        throw new ProviderError('openai', `transcribe 失敗：${(err as Error).message}`, err);
      }
    },
  };
}

function safeArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw || '{}');
    return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
