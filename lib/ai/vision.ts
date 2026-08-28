/**
 * Vision：名片與單據辨識。一律要求 structured output（SPEC.md §2），不 parse 自由文字。
 * 實際打哪一家模型由 lib/ai/provider 決定。
 */
import { provider } from './provider';
import { visionSettings } from './provider/settings';
import { cardApiUrl, extractBusinessCardViaApi } from './card-api';
import { BUSINESS_CARD_PROMPT, RECEIPT_PROMPT } from './prompts';
import {
  businessCardExtraction, receiptExtraction,
  type BusinessCardExtraction, type ReceiptExtraction,
} from './schemas';
import { today } from '@/lib/time';

export async function extractBusinessCard(image: Buffer, mime = 'image/jpeg'): Promise<BusinessCardExtraction> {
  // 臨時：設了 CARD_API_URL 就改用外部名片 API，拿掉那個變數就回到自家 Vision
  if (cardApiUrl()) return extractBusinessCardViaApi(image);

  return (await provider()).structured<BusinessCardExtraction>({
    instructions: BUSINESS_CARD_PROMPT,
    schemaName: 'business_card_extraction',
    schema: businessCardExtraction,
    reasoning: visionSettings.reasoning,
    turns: [{
      role: 'user',
      parts: [
        { type: 'text', text: '辨識這張名片。' },
        { type: 'image', data: image, mime, detail: visionSettings.imageDetail },
      ],
    }],
  });
}

export interface TodayMeetingContext {
  account_id: string;
  account_name: string;
  time: string;
  contact_ids: string[];
}

export async function extractReceipt(
  image: Buffer,
  mime = 'image/jpeg',
  /** 今日行程，讓模型只能從既有客戶裡推測招待對象。 */
  todayContext: TodayMeetingContext[] = [],
): Promise<ReceiptExtraction> {
  const contextText = todayContext.length
    ? `今日行程（只能從這裡選）：\n${todayContext.map((m) => `- ${m.time} ${m.account_name}（account_id=${m.account_id}，contact_ids=${JSON.stringify(m.contact_ids)}）`).join('\n')}`
    : '今日沒有行程，inference_basis 一律填 none。';

  return (await provider()).structured<ReceiptExtraction>({
    instructions: RECEIPT_PROMPT,
    schemaName: 'receipt_extraction',
    schema: receiptExtraction,
    reasoning: visionSettings.reasoning,
    turns: [{
      role: 'user',
      parts: [
        { type: 'text', text: `今天是 ${today()}。\n${contextText}` },
        { type: 'image', data: image, mime, detail: visionSettings.imageDetail },
      ],
    }],
  });
}
