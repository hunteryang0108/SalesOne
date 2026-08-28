/**
 * 案例 → 話術。
 *
 * 這裡是整個功能最需要守住的一段：**模型只看得到傳進來的案例**，
 * instructions 明講不准編造案例裡沒有的數字、客戶名與承諾。
 * 引用行不交給模型 —— 由 `citationsOf()` 從 DB 的列直接組出來。
 */
import { provider } from './provider';
import { talkTrack, type TalkTrack } from './schemas';
import type { SalesCase } from '@/types/domain';

export type TalkLength = 'short' | 'normal';
export type TalkChannel = 'meeting' | 'phone' | 'message';
export type TalkTone = 'neutral' | 'warm' | 'firm';

const CHANNEL_TEXT: Record<TalkChannel, string> = {
  meeting: '面對面談話，可以完整鋪陳',
  phone: '電話裡講，對方看不到任何資料，句子要短、一口氣講得完',
  message: '打字傳給對方看，可以稍微結構化',
};

const TONE_TEXT: Record<TalkTone, string> = {
  neutral: '平實、就事論事',
  warm: '親切、站在對方立場',
  firm: '篤定、有把握，但不強勢',
};

const LENGTH_TEXT: Record<TalkLength, string> = {
  short: '最多三句話',
  normal: '四到六句話',
};

const PROMPT = [
  '你在幫一位業務準備「等一下要對客戶講的話」。',
  '',
  '# 絕對規則',
  '1. **只能根據下面提供的案例撰寫。**',
  '2. **不准出現案例裡沒有的數字**（金額、百分比、天數、月數、品項數一律照抄，不得換算、不得四捨五入、不得自己估）。',
  '3. **不准出現案例裡沒有的客戶名稱**，也不准把案例客戶說成是對方的同業或鄰居。',
  '4. **不准做任何承諾**（折扣、交期、賠償、贈品）—— 除非那個承諾原封不動出現在某個案例的做法裡。',
  '5. 案例沒給金額的，就不要提金額。寧可少講一句，也不要補一個看起來合理的數字。',
  '6. 不要寫「根據我們的案例」這種後設說明，直接講內容 —— 業務是照著唸的。',
  '7. 不要在結尾附引用來源，那一行系統會自己加。',
  '',
  '# 寫法',
  '- 繁體中文，第一人稱，講給對方聽的口吻。',
  '- 先接住對方的疑慮，再講我們怎麼處理過同樣的狀況，最後給一個具體的下一步。',
  '- 不要條列，寫成可以直接唸出口的連續句子。',
].join('\n');

function describeCase(c: SalesCase, i: number): string {
  return [
    `案例 ${i + 1}：${c.customer_name}（${c.customer_type ?? '—'}，${c.date}，負責業務 ${c.owner_rep ?? '—'}）`,
    `　客戶的疑慮：${c.objection_detail}`,
    `　我們的做法：${c.approach}`,
    `　結果：${c.outcome}`,
    c.deal_value ? `　金額：NT$ ${c.deal_value.toLocaleString('en-US')}` : '　金額：案例未提供，不要在話術裡提金額',
  ].join('\n');
}

export interface TalkTrackRequest {
  cases: SalesCase[];
  /** 這段話要講給誰聽，例：晨安連鎖藥局。 */
  audience: string;
  channel?: TalkChannel;
  tone?: TalkTone;
  length?: TalkLength;
  /** 使用者這一輪額外的要求，例：「不要提到合約年限」。 */
  note?: string | null;
}

export async function draftTalkTrack(req: TalkTrackRequest): Promise<TalkTrack> {
  const context = [
    `對象：${req.audience}`,
    `場合：${CHANNEL_TEXT[req.channel ?? 'meeting']}`,
    `語氣：${TONE_TEXT[req.tone ?? 'neutral']}`,
    `長度：${LENGTH_TEXT[req.length ?? 'normal']}`,
    req.note ? `額外要求：${req.note}` : '',
    '',
    '# 可以使用的案例（只有這些）',
    req.cases.map(describeCase).join('\n\n'),
  ].filter(Boolean).join('\n');

  return (await provider()).structured<TalkTrack>({
    instructions: PROMPT,
    schemaName: 'talk_track',
    schema: talkTrack,
    reasoning: 'low',
    turns: [{ role: 'user', parts: [{ type: 'text', text: context }] }],
  });
}

/** 引用行由程式組，模型碰不到 —— 這樣客戶名與日期一定是真的。 */
export function citationsOf(cases: SalesCase[]): Array<{ customer_name: string; date: string }> {
  return cases.map((c) => ({ customer_name: c.customer_name, date: c.date }));
}

export function citationLine(cases: SalesCase[]): string {
  if (!cases.length) return '';
  return `引用案例：${cases.map((c) => `${c.customer_name}(${c.date})`).join('、')}`;
}
