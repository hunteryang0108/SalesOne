/**
 * 對話脈絡。兩層，都不靠關鍵字比對：
 *
 *  1. 焦點（focus）—— 從上一輪 tool 呼叫的「實際參數與回傳值」裡撈出實體 id。
 *     它是機器產生的事實，不是從對話文字猜出來的，所以精準。
 *     使用者換對象時，該輪的 tool 會帶新的 id，焦點自動被覆蓋 —— 自我修正，不需要 session 逾時。
 *
 *  2. 最近幾輪的原文 —— 只讓代名詞（「那筆」「他」）解得開，不帶任何資料。
 *     數字一律重查。
 */
import { q } from '@/lib/db/client';

export const FOCUS_KEYS = [
  'account_id', 'contact_id', 'opportunity_id', 'order_no', 'expense_id', 'meeting_id', 'preview_id',
  // 逗號字串。上一輪查到的銷售案例，讓「濃縮成三句」這種追加要求不必重講背景
  'case_ids',
] as const;

export type FocusKey = (typeof FOCUS_KEYS)[number];
export type Focus = Partial<Record<FocusKey, string>>;

/** 焦點的賞味期。超過就不注入，避免昨天的 account_id 讓今天的「那筆訂單」查錯客戶。 */
const FOCUS_TTL_MINUTES = 30;
/** 原文視窗。3 個來回足夠解代名詞，再多就開始汙染。 */
const RECENT_TURNS = 3;

const KEY_SET = new Set<string>(FOCUS_KEYS);

/** 有界深度的走訪，只收 FOCUS_KEYS。純取值，不做任何推測。 */
function collect(node: unknown, into: Focus, depth: number): void {
  if (depth < 0 || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node.slice(0, 5)) collect(item, into, depth - 1);
    return;
  }
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (KEY_SET.has(k) && typeof v === 'string' && v) into[k as FocusKey] = v;
    else collect(v, into, depth - 1);
  }
}

export interface FocusSource {
  name: string;
  input: unknown;
  data?: unknown;
  ok: boolean;
}

/**
 * 從這一輪的 tool 呼叫萃取焦點。
 * 參數（模型明確指定的對象）優先於回傳值（可能是一整份清單）。
 */
export function extractFocus(calls: FocusSource[], override?: Focus): Focus {
  const focus: Focus = {};
  for (const c of calls) {
    if (!c.ok) continue;
    collect(c.data, focus, 2);
  }
  for (const c of calls) {
    if (!c.ok) continue;
    collect(c.input, focus, 3);
  }
  // postback / Quick Reply 明確帶的最準，蓋掉推導出來的
  for (const [k, v] of Object.entries(override ?? {})) {
    if (v) focus[k as FocusKey] = String(v);
  }
  return focus;
}

/** 上一輪留下的焦點，超過 TTL 就當作沒有。 */
export async function previousFocus(userId: string, withinMinutes = FOCUS_TTL_MINUTES): Promise<Focus | null> {
  const rows = await q<{ content: { focus?: Focus } }>(
    `select content from conversation_messages
     where user_id = $1 and role = 'assistant' and content ? 'focus'
       and created_at > now() - ($2 || ' minutes')::interval
     order by id desc limit 1`,
    [userId, String(withinMinutes)],
  );
  const focus = rows[0]?.content?.focus;
  return focus && Object.keys(focus).length ? focus : null;
}

export interface RecentTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** 最近 N 個來回的原文，由舊到新，各截斷 300 字。 */
export async function recentTurns(userId: string, turns = RECENT_TURNS): Promise<RecentTurn[]> {
  const rows = await q<{ role: string; content: { text?: string } }>(
    `select role, content from conversation_messages
     where user_id = $1 and message_type = 'text' and content ? 'text'
     order by id desc limit $2`,
    [userId, turns * 2],
  );
  return rows
    .reverse()
    .filter((r) => r.role === 'user' || r.role === 'assistant')
    .map((r) => ({ role: r.role as 'user' | 'assistant', text: String(r.content.text ?? '').slice(0, 300) }))
    .filter((r) => r.text);
}

/** 焦點轉成給模型看的一段字。講清楚它的來源與可信度。 */
export function describeFocus(focus: Focus | null): string | null {
  if (!focus || !Object.keys(focus).length) return null;
  const pairs = FOCUS_KEYS.filter((k) => focus[k]).map((k) => `${k}=${focus[k]}`);
  if (!pairs.length) return null;
  return [
    `目前談話焦點（來自上一輪 tool 呼叫的實際值，不是推測）：${pairs.join('、')}`,
    '使用者用「那筆」「他」「這個客戶」等代稱時，指的多半是這些。',
    '但只要使用者明確提到別的對象，一律以使用者說的為準，並重新呼叫 tool 查證。',
  ].join('\n');
}
