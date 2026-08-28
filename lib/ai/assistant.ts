/**
 * Sales Assistant Orchestrator。
 *
 * 單一入口：文字、圖片、音檔、postback 全部走這裡。
 * 程式不預先判斷「這張圖是名片還是憑證」—— 模型看得到圖，自己決定要呼叫哪支 tool。
 *
 * 兩件事這一層一定會做：
 *  1. write tool 被攔下來改成建立 Preview，模型碰不到真正的寫入。
 *  2. 每輪結束把 tool 觸及的實體存成「焦點」，下一輪注入，代名詞才解得開。
 */
import { appendMessage, createPreview, resolveIdentity } from '@/lib/db/repositories';
import { listTools, runTool, type ToolContext, type ToolDef } from '@/lib/tools';
import { toToolParameters } from '@/lib/ai/provider';
import {
  describeFocus, extractFocus, previousFocus, recentTurns,
  type Focus, type FocusKey, FOCUS_KEYS,
} from './context';
import { provider, type Part, type ToolDefinition, type Turn } from './provider';
import { chatSettings } from './provider/settings';
import { salesAssistantPrompt } from './prompts';

export interface Attachment {
  kind: 'image' | 'audio';
  media_key: string;
  mime: string;
  /** 圖片才有；讓模型先看一眼判斷這是什麼。 */
  data?: Buffer;
}

export interface ToolCallRecord {
  name: string;
  input: unknown;
  ok: boolean;
  data?: unknown;
  error?: { code: string; message: string };
}

export interface PendingPreview {
  id: string;
  tool: string;
  payload: Record<string, unknown>;
  needs_user_input: string[];
}

export interface AssistantResult {
  text: string;
  tool_calls: ToolCallRecord[];
  preview: PendingPreview | null;
  focus: Focus;
  /** 這一輪有附圖但模型完全沒呼叫 tool —— 用來決定要不要追問用途。 */
  unresolved_attachment: boolean;
}

/** 媒體判讀 → 查資料 → 產生 preview → 組回覆，最多 6 輪。 */
const MAX_TOOL_ROUNDS = 6;

export async function runAssistant(opts: {
  user_id: string;
  rep_id: string;
  text: string;
  attachments?: Attachment[];
  /** postback / Quick Reply 明確帶進來的實體，優先於推導出來的焦點。 */
  context?: Record<string, unknown>;
  source?: ToolContext['source'];
  persist?: boolean;
}): Promise<AssistantResult> {
  const { user_id, rep_id } = opts;
  const ctx: ToolContext = { user_id, rep_id, source: opts.source ?? 'LINE' };
  const persist = opts.persist ?? true;
  const attachments = opts.attachments ?? [];

  if (persist) {
    await appendMessage({
      user_id, role: 'user', message_type: 'text',
      content: {
        text: opts.text,
        ...(attachments.length ? { attachments: attachments.map((a) => ({ kind: a.kind, key: a.media_key })) } : {}),
      },
    });
  }

  const result = await runWithModel({ ...opts, ctx, attachments });

  if (persist) {
    await appendMessage({
      user_id, role: 'assistant', message_type: 'text',
      content: {
        text: result.text,
        tools: result.tool_calls.map((t) => t.name),
        preview_id: result.preview?.id ?? null,
        focus: result.focus,
      },
    });
  }
  return result;
}

async function runWithModel(opts: {
  user_id: string; rep_id: string; text: string; ctx: ToolContext;
  attachments: Attachment[]; context?: Record<string, unknown>;
}): Promise<AssistantResult> {
  const p = await provider();
  const [identity, history, prior] = await Promise.all([
    resolveIdentity(opts.user_id === 'system' ? null : opts.user_id),
    recentTurns(opts.user_id),
    previousFocus(opts.user_id),
  ]);

  const carried = pickFocus(opts.context);
  const instructions = [
    salesAssistantPrompt({ repName: identity.display_name, repId: opts.rep_id }),
    describeFocus({ ...(prior ?? {}), ...carried }),
    attachmentInstructions(opts.attachments),
  ].filter(Boolean).join('\n\n');

  const turns: Turn[] = [];
  // 最近幾輪原文（不含這一則）——只讓代名詞解得開，不帶資料
  for (const t of history.slice(0, -1)) {
    turns.push(t.role === 'assistant'
      ? { role: 'assistant', text: t.text }
      : { role: 'user', parts: [{ type: 'text', text: t.text }] });
  }
  turns.push({ role: 'user', parts: currentParts(opts.text, opts.attachments) });

  const toolDefs = toolDefinitions(p.id);
  const toolCalls: ToolCallRecord[] = [];
  let preview: PendingPreview | null = null;
  let finalText = '';

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const res = await p.chat({
      instructions,
      turns,
      tools: toolDefs,
      // 已經有待確認的 preview 就不要再開第二個寫入
      toolChoice: preview ? 'none' : 'auto',
      reasoning: chatSettings.reasoning,
    });

    if (res.text) finalText = res.text;
    if (!res.toolCalls.length) break;

    turns.push({ role: 'assistant', text: res.text || undefined, toolCalls: res.toolCalls, raw: res.raw });

    for (const call of res.toolCalls) {
      const outcome = await executeForModel(call.name, call.arguments, opts.ctx, preview);
      if (outcome.preview) preview = outcome.preview;
      toolCalls.push(outcome.record);
      turns.push({ role: 'tool', callId: call.id, name: call.name, result: outcome.modelPayload });
    }
  }

  return {
    text: finalText || '（沒有產生回覆）',
    tool_calls: toolCalls,
    preview,
    focus: extractFocus(toolCalls, { ...(prior ?? {}), ...carried }),
    unresolved_attachment: opts.attachments.length > 0 && toolCalls.length === 0,
  };
}

function currentParts(text: string, attachments: Attachment[]): Part[] {
  const parts: Part[] = [];
  if (text.trim()) parts.push({ type: 'text', text });

  const images = attachments.filter((a) => a.kind === 'image' && a.data);
  const audios = attachments.filter((a) => a.kind === 'audio');

  if (attachments.length) {
    parts.push({
      type: 'text',
      text: [
        '這則訊息附帶媒體：',
        ...attachments.map((a) => `- ${a.kind}　media_key="${a.media_key}"（${a.mime}）`),
      ].join('\n'),
    });
  }
  // 這裡只是讓模型看一眼判斷「這是什麼」，解析度壓低；
  // 要精確欄位時 read_* tool 會用 vision 的高解析度設定再讀一次
  for (const a of images) parts.push({ type: 'image', data: a.data!, mime: a.mime, detail: chatSettings.imageDetail });
  if (!parts.length) parts.push({ type: 'text', text: audios.length ? '（使用者傳了一段錄音）' : '（空訊息）' });

  return parts;
}

function attachmentInstructions(attachments: Attachment[]): string | null {
  if (!attachments.length) return null;
  const hasImage = attachments.some((a) => a.kind === 'image');
  const hasAudio = attachments.some((a) => a.kind === 'audio');

  const lines = ['# 這一輪有附件'];
  if (hasImage) {
    lines.push(
      '- 你看得到縮圖。先判斷它是什麼，再決定要不要判讀：',
      '  名片 → read_business_card；報銷憑證（統一發票或收據）→ read_receipt。',
      '- 判讀完如果資料齊全，直接接著呼叫 create_contact / create_expense 產生 Preview，',
      '  不要只是把辨識結果唸給使用者聽。',
      '- 使用者同時問了別的問題（例如「這家我們有往來嗎」），以他的問題為主，不要硬要建檔。',
      '- 真的看不出來是什麼，就不要呼叫任何 tool，直接問使用者這張圖要做什麼。',
    );
  }
  if (hasAudio) {
    lines.push(
      '- 音檔你聽不到內容，必須呼叫 transcribe_meeting 才拿得到逐字稿。',
      '- 拿到摘要後接著呼叫 create_meeting_note 產生 Preview。',
    );
  }
  return lines.join('\n');
}

function pickFocus(context: Record<string, unknown> | undefined): Focus {
  const out: Focus = {};
  for (const k of FOCUS_KEYS) {
    const v = context?.[k];
    if (typeof v === 'string' && v) out[k as FocusKey] = v;
  }
  return out;
}

function toolDefinitions(providerId: 'openai' | 'gemini'): ToolDefinition[] {
  return listTools().map((t: ToolDef<never, unknown>) => ({
    name: t.name,
    description: t.description,
    parameters: toToolParameters(providerId, t.schema),
  }));
}

/**
 * 模型呼叫 tool 時的分岔：
 * - read → 直接執行，結果回給模型。
 * - write → 不執行，改建立 preview；回給模型的訊息明確說「尚未寫入」。
 */
export async function executeForModel(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
  existingPreview: PendingPreview | null,
): Promise<{ record: ToolCallRecord; modelPayload: unknown; preview?: PendingPreview }> {
  const tool = listTools().find((t) => t.name === name);

  if (tool?.kind === 'write') {
    if (existingPreview) {
      return {
        record: { name, input: args, ok: false, error: { code: 'PREVIEW_EXISTS', message: '已有待確認的 Preview' } },
        modelPayload: { ok: false, error: '這一輪已經有一個待確認的 Preview，請先讓使用者確認' },
      };
    }
    const parsed = tool.schema.safeParse(args);
    const needs = parsed.success ? [] : missingFields(args, tool.schema);

    // 系統判定的事實（例如日程撞期）在這裡算完塞進 payload，卡片與確認頁直接讀
    let payload = args;
    if (tool.onPreview) {
      try {
        payload = { ...args, ...(await tool.onPreview(args as never, ctx)) };
      } catch (err) {
        console.warn(`[preview] ${name} onPreview 失敗：`, (err as Error).message);
      }
    }

    const created = await createPreview({
      user_id: ctx.user_id,
      tool: name,
      payload,
      needs_user_input: needs,
    });
    const preview: PendingPreview = { id: created.id, tool: name, payload, needs_user_input: needs };
    return {
      record: { name, input: args, ok: true, data: { preview_id: created.id, status: 'PENDING_CONFIRM' } },
      modelPayload: {
        ok: true,
        status: 'PENDING_CONFIRM',
        preview_id: created.id,
        note: '尚未寫入。請告訴使用者你準備了什麼、請他確認，不要說已經完成。',
        needs_user_input: needs,
      },
      preview,
    };
  }

  const res = await runTool(name, args, ctx);
  return {
    record: { name, input: args, ok: res.ok, data: res.data, error: res.error },
    modelPayload: res,
  };
}

/** schema 驗不過時，把缺少的必填欄位列出來當 needs_user_input。 */
function missingFields(
  args: Record<string, unknown>,
  schema: { safeParse: (v: unknown) => { success: boolean; error?: unknown } },
): string[] {
  const r = schema.safeParse(args);
  if (r.success) return [];
  const issues = (r.error as { issues?: Array<{ path: PropertyKey[] }> })?.issues ?? [];
  return [...new Set(issues.map((i) => String(i.path[0] ?? '')).filter(Boolean))];
}
