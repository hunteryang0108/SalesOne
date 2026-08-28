/**
 * Structured Output schema（SPEC.md §2）。
 * Vision 與 Transcription 一律要求結構化輸出，不要回自由文字再 parse。
 */
import { z } from 'zod';

// --- BusinessCardExtraction（名片 Vision）---------------------------------
export const businessCardExtraction = z.object({
  company_name: z.string(),
  person_name: z.string(),
  title: z.string().nullable(),
  department: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  mobile: z.string().nullable(),
  address: z.string().nullable(),
  confidence: z.object({
    person_name: z.number(),
    company_name: z.number(),
  }),
  raw_text: z.string(),
});
export type BusinessCardExtraction = z.infer<typeof businessCardExtraction>;

// --- ContactPreview（判重後給人確認）-------------------------------------
export const contactPreview = z.object({
  matched_account: z.object({
    id: z.string(),
    name: z.string(),
    match_reason: z.string(),
  }).nullable(),
  duplicate_candidates: z.array(z.object({
    contact_id: z.string(),
    name: z.string(),
    title: z.string().nullable(),
    score: z.number(),
    reason: z.string(),
  })),
  proposed_contact: z.object({
    name: z.string(),
    title: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  /** 比對不到既有客戶時，建議要開的新客戶名（取自名片上的公司名）。 */
  new_account: z.object({ name: z.string() }).nullable(),
  /** 不為空時不得允許直接 confirm，只能開 MINI App 補欄位。 */
  needs_user_input: z.array(z.string()),
  /** 信心值 < 0.6 的欄位，Preview 要標為待確認。 */
  low_confidence_fields: z.array(z.string()),
  action: z.literal('create_contact'),
});
export type ContactPreview = z.infer<typeof contactPreview>;

// --- ReceiptExtraction（單據 Vision）-------------------------------------
export const receiptExtraction = z.object({
  merchant: z.string(),
  date: z.string().describe('YYYY-MM-DD；讀不到就填空字串'),
  amount: z.number().int().describe('TWD 整數；讀不到就填 0'),
  /** 台灣統一發票欄位。讀不到一律 null，不要猜。 */
  invoice_no: z.string().nullable().describe('發票號碼，例：AB-45678901'),
  invoice_period: z.string().nullable().describe('發票期別，例：115年07-08月'),
  buyer_tax_id: z.string().nullable().describe('買方統一編號（8 碼）'),
  seller_tax_id: z.string().nullable().describe('賣方統一編號（8 碼）'),
  category_guess: z.enum(['MEAL', 'TRANSPORT', 'GIFT', 'OTHER']),
  inferred_account_id: z.string().nullable(),
  inferred_contact_ids: z.array(z.string()),
  inference_basis: z.enum(['today_meeting', 'none']),
  /** 完全看不出是發票或收據時填 false —— 只有這種情況才不建立 Draft。 */
  looks_like_receipt: z.boolean(),
});
export type ReceiptExtraction = z.infer<typeof receiptExtraction>;

// --- MeetingSummary（錄音逐字稿 → 摘要）---------------------------------
export const meetingSummary = z.object({
  account_id: z.string().nullable(),
  attendees: z.array(z.string()),
  summary: z.string(),
  key_points: z.array(z.string()),
  action_items: z.array(z.object({
    title: z.string(),
    owner: z.enum(['me', 'customer']),
    due_date: z.string().nullable().describe('YYYY-MM-DD'),
  })),
  opportunity_updates: z.array(z.object({
    opportunity_id: z.string(),
    field: z.enum(['stage', 'probability', 'risk', 'close_date']),
    to: z.string(),
  })),
});
export type MeetingSummary = z.infer<typeof meetingSummary>;

export const LOW_CONFIDENCE_THRESHOLD = 0.6;

// --- QuickReplySuggestions（回覆完接下來能做什麼）-------------------------
export const quickReplySuggestions = z.object({
  suggestions: z.array(z.object({
    /** 按鈕上的字，短。 */
    label: z.string().describe('最多 8 個中文字'),
    /** ask＝按下去等於送出 text；camera＝按下去直接開相機，text 忽略。 */
    kind: z.enum(['ask', 'camera']),
    /** kind=ask 時使用者實際送出的整句話；kind=camera 時填空字串。 */
    text: z.string(),
  })),
});
export type QuickReplySuggestions = z.infer<typeof quickReplySuggestions>;

// --- TalkTrack（案例 → 可直接對客戶講的話術）------------------------------
export const talkTrack = z.object({
  /** 可以直接照著唸的一段話。不含引用行 —— 那行由程式組。 */
  script: z.string(),
});
export type TalkTrack = z.infer<typeof talkTrack>;
