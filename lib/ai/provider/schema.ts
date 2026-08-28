/** zod schema → 各家 provider 要的 JSON Schema 方言。 */
import { z } from 'zod';

/** OpenAI：標準 JSON Schema（draft-2020-12）。 */
export function toOpenAiSchema(schema: z.ZodType, io: 'input' | 'output' = 'output'): Record<string, unknown> {
  return z.toJSONSchema(schema, { io, target: 'draft-2020-12' }) as Record<string, unknown>;
}

/**
 * Gemini：OpenAPI 3.0 的子集。
 * zod 的 openapi-3.0 target 已經把 nullable 處理好（不會產 anyOf union），
 * 這裡只要再把 Gemini 不認得的關鍵字拿掉。
 */
const GEMINI_UNSUPPORTED = new Set([
  '$schema', 'additionalProperties', 'exclusiveMinimum', 'exclusiveMaximum',
  'const', 'default', 'examples', '$ref', '$defs', 'oneOf', 'not',
]);

export function toGeminiSchema(schema: z.ZodType, io: 'input' | 'output' = 'output'): Record<string, unknown> {
  return stripForGemini(z.toJSONSchema(schema, { io, target: 'openapi-3.0' })) as Record<string, unknown>;
}

function stripForGemini(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripForGemini);
  if (!node || typeof node !== 'object') return node;

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (GEMINI_UNSUPPORTED.has(k)) continue;
    // zod 對 int 會塞 ±9007199254740991，對 Gemini 沒意義又佔位
    if ((k === 'minimum' || k === 'maximum') && Math.abs(Number(v)) > 1e15) continue;
    out[k] = stripForGemini(v);
  }
  return out;
}

/** tool 參數用 input schema；結構化輸出用 output schema。 */
export function toToolParameters(provider: 'openai' | 'gemini', schema: z.ZodType): Record<string, unknown> {
  return provider === 'gemini' ? toGeminiSchema(schema, 'input') : toOpenAiSchema(schema, 'input');
}
