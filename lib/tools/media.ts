/**
 * 媒體判讀 tool。
 *
 * 這三支是 read tool —— 由模型自己判斷「這張圖是名片還是報銷憑證」之後才呼叫，
 * 程式不再預先分流。辨識本身仍然是 structured output（SPEC.md §2）。
 *
 * 判讀完模型會接著呼叫對應的 write tool（create_contact / create_expense /
 * create_meeting_note），那一步照樣被攔成 Preview。
 */
import { z } from 'zod';
import { buildContactPreview } from '@/lib/ai/contact-preview';
import { summarizeMeeting, transcribeAudio } from '@/lib/ai/transcribe';
import { extractBusinessCard, extractReceipt, type TodayMeetingContext } from '@/lib/ai/vision';
import { getCustomer360, listSchedules } from '@/lib/db/repositories';
import { getMedia, mediaUrl } from '@/lib/storage';
import { timeOf, today } from '@/lib/time';
import { ToolError, defineTool } from './types';

const mediaKey = z.string().describe('媒體檔的 key，會出現在使用者訊息附帶的說明裡，例：images/xxxx.jpg');

const IMAGE_MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const AUDIO_MIME: Record<string, string> = { m4a: 'audio/m4a', mp3: 'audio/mpeg', wav: 'audio/wav' };

function mimeOf(key: string, table: Record<string, string>, fallback: string): string {
  return table[key.split('.').pop()?.toLowerCase() ?? ''] ?? fallback;
}

async function load(key: string): Promise<Buffer> {
  try {
    return await getMedia(key);
  } catch {
    throw new ToolError(`找不到媒體檔 ${key}，請使用者重新傳一次`, 404, 'NOT_FOUND');
  }
}

/**
 * 今日行事曆 + 每家的聯絡人，給憑證推測招待對象用。
 * 讀的是 `schedules`（跟看板時間軸、日程頁同一份），不是會議紀錄。
 */
export async function todayMeetingContext(repId: string, date = today()): Promise<TodayMeetingContext[]> {
  const schedule = await listSchedules({ owner_id: repId, from: date, to: date });
  return Promise.all(
    schedule.filter((x) => x.account_id).map(async (x) => {
      const c = await getCustomer360(x.account_id!);
      return {
        account_id: x.account_id!,
        account_name: x.account_name ?? '',
        time: timeOf(x.starts_at),
        contact_ids: (c?.contacts ?? []).slice(0, 3).map((y) => y.id),
      };
    }),
  );
}

export const readBusinessCard = defineTool({
  name: 'read_business_card',
  kind: 'read',
  description:
    '把一張名片照片讀成結構化欄位，並自動比對出對應的客戶（account）與可能重複的既有聯絡人。'
    + '使用者傳來的圖片看起來是名片時用這支。'
    + '回傳的 matched_account / duplicate_candidates 是系統確定性比對的結果，不要自己改。'
    + 'matched_account 是 null 但 new_account 有值時，代表系統裡沒有這家公司 —— '
    + '呼叫 create_contact 時把 new_account.name 放進 new_account_name、account_id 留空，'
    + '一次確認會同時開客戶與建聯絡人。'
    + 'needs_user_input 不為空時，不要呼叫 create_contact，改為請使用者補齊。',
  schema: z.object({ media_key: mediaKey }),
  async handler(input) {
    const buffer = await load(input.media_key);
    const extraction = await extractBusinessCard(buffer, mimeOf(input.media_key, IMAGE_MIME, 'image/jpeg'));
    const preview = await buildContactPreview(extraction);
    return { extraction, ...preview };
  },
});

export const readReceipt = defineTool({
  name: 'read_receipt',
  kind: 'read',
  description:
    '把一張報銷憑證（統一發票或收據）的照片讀成結構化欄位，並依今天的行程推測是哪家客戶的招待。'
    + '使用者傳來的圖片看起來是報銷憑證時用這支。'
    + 'inferred_account_id 只會是今天行程裡出現過的客戶；沒有對應時是 null，不要自己填。'
    + '回傳的 receipt_url 要原樣傳給 create_expense，不要自己組網址。'
    + 'looks_like_receipt 為 true 時就算欄位讀不齊也要建立費用，缺的欄位使用者會自己補；'
    + '只有 false（根本不是消費憑證）才不要呼叫 create_expense。',
  schema: z.object({ media_key: mediaKey }),
  async handler(input, ctx) {
    const buffer = await load(input.media_key);
    const context = await todayMeetingContext(ctx.rep_id);
    const extraction = await extractReceipt(buffer, mimeOf(input.media_key, IMAGE_MIME, 'image/jpeg'), context);
    return { extraction, receipt_url: mediaUrl(input.media_key), today_meetings: context };
  },
});

export const transcribeMeeting = defineTool({
  name: 'transcribe_meeting',
  kind: 'read',
  description:
    '把一段會議錄音轉成逐字稿，並整理出摘要、action items 與建議的商機變更。'
    + '使用者傳來音檔時用這支。opportunity_updates 只會引用該客戶既有的商機，不會有新的 id。',
  schema: z.object({
    media_key: mediaKey,
    account_id: z.string().nullish().describe('這場會議的客戶；不確定就留空，系統會用今天的行程推測'),
  }),
  async handler(input, ctx) {
    const buffer = await load(input.media_key);
    const transcript = await transcribeAudio(buffer, mimeOf(input.media_key, AUDIO_MIME, 'audio/m4a'));

    const accountId = input.account_id
      ?? (await listSchedules({ owner_id: ctx.rep_id, from: today(), to: today() }))
        .find((x) => x.account_id)?.account_id
      ?? null;
    const summary = await summarizeMeeting(transcript, accountId);

    return { transcript, ...summary };
  },
});
