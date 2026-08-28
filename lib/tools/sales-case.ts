import { z } from 'zod';
import { citationLine, citationsOf, draftTalkTrack } from '@/lib/ai/talk-track';
import { getSalesCasesByIds, searchSalesCases } from '@/lib/db/repositories';
import { ToolError, defineTool } from './types';

const OBJECTION = z.enum(['PRICE', 'LEAD_TIME', 'COMPLIANCE', 'SWITCHING_COST', 'TERMS']);

export const searchSalesCasesTool = defineTool({
  name: 'search_sales_cases',
  kind: 'read',
  description:
    '查我們自己談成過的異議處理案例。使用者問「以前客戶嫌貴最後有談成的嗎」「有沒有交期被質疑的案例」'
    + '「客戶說法遵文件不合格怎麼辦」時用這支。'
    + 'q 直接放使用者原話裡的關鍵詞（貴、競品、折扣、交期、法遵、換品牌、帳期都查得到）。'
    + 'objection_type：PRICE 價格、LEAD_TIME 交期、COMPLIANCE 法遵文件、'
    + 'SWITCHING_COST 換品牌成本、TERMS 付款條件。'
    + '**回傳的客戶名、日期、負責業務、金額要原樣講出來** —— 那是出處，證明是我們自己的案例。'
    + '回傳的 case_ids 之後要傳給 draft_talk_track。',
  schema: z.object({
    q: z.string().describe('關鍵字，用使用者的原話，例：太貴 競品 折扣'),
    objection_type: OBJECTION.nullish(),
    customer_type: z.enum(['醫院', '連鎖藥局', '經銷商']).nullish(),
    limit: z.number().int().min(1).max(10).nullish(),
  }),
  async handler(input) {
    const cases = await searchSalesCases({
      q: input.q,
      objection_type: input.objection_type ?? undefined,
      customer_type: input.customer_type ?? undefined,
      limit: input.limit ?? undefined,
    });
    return {
      cases,
      count: cases.length,
      // 逗號字串是為了讓 lib/ai/context 的焦點機制撈得到，下一輪不必重查
      case_ids: cases.map((c) => c.id).join(','),
    };
  },
});

export const draftTalkTrackTool = defineTool({
  name: 'draft_talk_track',
  kind: 'read',
  description:
    '把查到的案例寫成一段可以直接對客戶講的話術，結尾自動附上引用的案例出處。'
    + '使用者說「幫我寫一段跟 X 講的說法」「這個怎麼講」時用這支。'
    + '**case_ids 一定要傳**：用上一輪 search_sales_cases 回的那幾個 id；'
    + '焦點裡已經有 case_ids 時直接沿用，不必重查。'
    + '使用者要求「濃縮成三句」「電話裡講」「講客氣一點」時，**用同一批 case_ids 換參數再呼叫一次**，'
    + '不要自己動手改上一版的文字。'
    + 'length：short 最多三句、normal 四到六句。channel：meeting 面談、phone 電話、message 訊息。',
  schema: z.object({
    case_ids: z.array(z.string()).min(1).describe('來自 search_sales_cases 的 id'),
    audience: z.string().describe('這段話要講給誰聽，例：晨安連鎖藥局'),
    channel: z.enum(['meeting', 'phone', 'message']).nullish(),
    tone: z.enum(['neutral', 'warm', 'firm']).nullish(),
    length: z.enum(['short', 'normal']).nullish(),
    note: z.string().nullish().describe('使用者這一輪額外的要求'),
  }),
  async handler(input) {
    const cases = await getSalesCasesByIds(input.case_ids);
    if (!cases.length) {
      throw new ToolError('這些案例 id 查不到，請先用 search_sales_cases 找一次', 404, 'NOT_FOUND');
    }

    const { script } = await draftTalkTrack({
      cases,
      audience: input.audience,
      channel: input.channel ?? undefined,
      tone: input.tone ?? undefined,
      length: input.length ?? undefined,
      note: input.note ?? null,
    });

    // 引用行由程式組，不經模型 —— 客戶名與日期保證是真的
    return {
      script,
      citations: citationsOf(cases),
      citation_line: citationLine(cases),
      /** 直接可以貼給使用者的完整內容。 */
      full_text: `${script}\n\n${citationLine(cases)}`,
      case_ids: cases.map((c) => c.id).join(','),
    };
  },
});
