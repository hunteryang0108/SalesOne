/**
 * Provider 選擇。由 env 決定，程式其他地方一律只呼叫 provider()。
 *
 *   AI_PROVIDER=openai | gemini      沒設的話，看哪一把 key 有值自動判斷
 *   OPENAI_API_KEY / OPENAI_MODEL / OPENAI_TRANSCRIBE_MODEL
 *   GEMINI_API_KEY / GEMINI_MODEL / GEMINI_TRANSCRIBE_MODEL
 */
import { ProviderError, type Provider, type ProviderId } from './types';

export * from './types';
export { toToolParameters } from './schema';

const globalForProvider = globalThis as unknown as { __salesone_provider?: Provider };

export function configuredProviderId(): ProviderId | null {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit === 'openai' || explicit === 'gemini') return explicit;
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY) return 'gemini';
  return null;
}

/**
 * 取得目前的 provider。
 *
 * 兩家的 SDK 都是 **動態載入**：用 OpenAI 時完全不會碰到 @google/genai，反之亦然。
 * 這樣沒裝／沒設定的那一家壞掉也不會拖垮整個 process。
 */
export async function provider(): Promise<Provider> {
  if (!globalForProvider.__salesone_provider) {
    const id = configuredProviderId();
    if (!id) {
      throw new ProviderError(
        'openai',
        '沒有可用的模型供應商：請設定 OPENAI_API_KEY 或 GEMINI_API_KEY（也可用 AI_PROVIDER 指定）',
      );
    }
    globalForProvider.__salesone_provider = id === 'gemini'
      ? (await import('./gemini')).createGeminiProvider()
      : (await import('./openai')).createOpenAiProvider();
  }
  return globalForProvider.__salesone_provider;
}

/** 給 /api/health 與 /admin 顯示用，不會丟例外。 */
export async function providerStatus(): Promise<{ id: ProviderId | null; model: string | null; ready: boolean }> {
  const id = configuredProviderId();
  if (!id) return { id: null, model: null, ready: false };
  try {
    const p = await provider();
    return { id: p.id, model: p.model, ready: true };
  } catch (err) {
    console.warn('[provider] 初始化失敗：', (err as Error).message);
    return { id, model: null, ready: false };
  }
}
