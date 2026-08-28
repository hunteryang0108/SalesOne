/** Google Gemini 實作（@google/genai）。 */
import {
  FunctionCallingConfigMode, GoogleGenAI, MediaResolution, ThinkingLevel,
  type Content, type GenerateContentConfig, type Part as GeminiPart,
} from '@google/genai';
import {
  ProviderError, parseJsonResponse,
  type ChatRequest, type ChatResult, type ImageDetail, type Part, type Provider,
  type Reasoning, type StructuredRequest, type Turn,
} from './types';
import { toGeminiSchema } from './schema';

/** thinking 是整個 request 的設定，不是 per-part。 */
function toThinking(r: Reasoning | undefined): Pick<GenerateContentConfig, 'thinkingConfig'> {
  switch (r) {
    case 'none': return { thinkingConfig: { thinkingBudget: 0 } };
    case 'low': return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
    case 'medium': return { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } };
    case 'high': return { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } };
    default: return {};
  }
}

/** mediaResolution 同樣是 request 級設定，取這批 parts 裡最高的那一個。 */
function toMediaResolution(turns: Turn[]): Pick<GenerateContentConfig, 'mediaResolution'> {
  let best: ImageDetail | null = null;
  const rank: Record<ImageDetail, number> = { low: 1, medium: 2, high: 3 };
  for (const t of turns) {
    if (t.role !== 'user') continue;
    for (const p of t.parts) {
      if (p.type !== 'image' || !p.detail) continue;
      if (!best || rank[p.detail] > rank[best]) best = p.detail;
    }
  }
  if (!best) return {};
  return {
    mediaResolution: best === 'high'
      ? MediaResolution.MEDIA_RESOLUTION_HIGH
      : best === 'medium'
        ? MediaResolution.MEDIA_RESOLUTION_MEDIUM
        : MediaResolution.MEDIA_RESOLUTION_LOW,
  };
}

function toParts(parts: Part[]): GeminiPart[] {
  return parts.map((p) => {
    if (p.type === 'text') return { text: p.text };
    return { inlineData: { mimeType: p.mime, data: p.data.toString('base64') } };
  });
}

/**
 * Turn[] → Gemini contents。
 * Gemini 的 role 只有 'user' 與 'model'；tool 的回傳結果掛在 user 回合的 functionResponse。
 */
export function toContents(turns: Turn[]): Content[] {
  const contents: Content[] = [];
  for (const t of turns) {
    if (t.role === 'user') {
      contents.push({ role: 'user', parts: toParts(t.parts) });
    } else if (t.role === 'assistant') {
      // 原樣重播模型回過的 parts —— thoughtSignature 與 thought part 都在裡面，
      // 少一個 Gemini 就會回 400（Function call is missing a thought_signature）。
      if (Array.isArray(t.raw) && t.raw.length) {
        contents.push({ role: 'model', parts: t.raw as GeminiPart[] });
      } else {
        const parts: GeminiPart[] = [];
        if (t.text) parts.push({ text: t.text });
        for (const c of t.toolCalls ?? []) {
          parts.push({ functionCall: { id: c.id, name: c.name, args: c.arguments } });
        }
        if (parts.length) contents.push({ role: 'model', parts });
      }
    } else {
      contents.push({
        role: 'user',
        parts: [{
          functionResponse: {
            id: t.callId,
            name: t.name,
            // Gemini 要求 response 是一個物件
            response: { result: t.result } as Record<string, unknown>,
          },
        }],
      });
    }
  }
  return contents;
}

export function createGeminiProvider(): Provider {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new ProviderError('gemini', 'GEMINI_API_KEY 未設定');
  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite';

  return {
    id: 'gemini',
    model,

    async chat(req: ChatRequest): Promise<ChatResult> {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: toContents(req.turns),
          config: {
            systemInstruction: req.instructions,
            ...toThinking(req.reasoning),
            ...toMediaResolution(req.turns),
            ...(req.tools?.length
              ? {
                  tools: [{
                    functionDeclarations: req.tools.map((t) => ({
                      name: t.name,
                      description: t.description,
                      parameters: t.parameters as never,
                    })),
                  }],
                  toolConfig: {
                    functionCallingConfig: {
                      mode: req.toolChoice === 'none'
                        ? FunctionCallingConfigMode.NONE
                        : FunctionCallingConfigMode.AUTO,
                    },
                  },
                }
              : {}),
          },
        });

        // 直接讀 parts，不要用 res.text —— 有 functionCall 時那個 getter 會印警告
        const parts = (res.candidates?.[0]?.content?.parts ?? []) as GeminiPart[];
        const text = parts
          .filter((p) => typeof p.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('')
          .trim();

        return {
          text,
          toolCalls: parts
            .map((p, i) => p.functionCall
              ? {
                  id: p.functionCall.id ?? `${p.functionCall.name ?? 'call'}_${i}`,
                  name: p.functionCall.name ?? '',
                  arguments: (p.functionCall.args ?? {}) as Record<string, unknown>,
                }
              : null)
            .filter((c): c is NonNullable<typeof c> => !!c?.name),
          raw: parts,
        };
      } catch (err) {
        throw new ProviderError('gemini', `chat 失敗：${(err as Error).message}`, err);
      }
    },

    async structured<T>(req: StructuredRequest): Promise<T> {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: toContents(req.turns),
          config: {
            systemInstruction: req.instructions,
            ...toThinking(req.reasoning),
            ...toMediaResolution(req.turns),
            responseMimeType: 'application/json',
            responseSchema: toGeminiSchema(req.schema) as never,
          },
        });
        return req.schema.parse(parseJsonResponse(res.text ?? '')) as T;
      } catch (err) {
        throw new ProviderError('gemini', `structured 失敗：${(err as Error).message}`, err);
      }
    },

    /**
     * Gemini 沒有獨立的轉錄端點，直接把音檔 inline 丟給模型。
     * inline 上限約 20MB；再長要走 File API（MVP 用不到，超過就明確報錯）。
     */
    async transcribe(audio: Buffer, mime: string): Promise<string> {
      const MAX_INLINE = 18 * 1024 * 1024;
      if (audio.byteLength > MAX_INLINE) {
        throw new ProviderError('gemini', `音檔 ${(audio.byteLength / 1e6).toFixed(1)}MB 超過 inline 上限，請改用較短的錄音`);
      }
      try {
        const res = await ai.models.generateContent({
          model: process.env.GEMINI_TRANSCRIBE_MODEL ?? model,
          contents: [{
            role: 'user',
            parts: [
              { text: '把這段錄音逐字轉成文字。只輸出逐字稿本身，不要加任何說明或標題。有多位講者時標出講者。' },
              { inlineData: { mimeType: mime, data: audio.toString('base64') } },
            ],
          }],
        });
        return res.text?.trim() ?? '';
      } catch (err) {
        throw new ProviderError('gemini', `transcribe 失敗：${(err as Error).message}`, err);
      }
    },
  };
}
