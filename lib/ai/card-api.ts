/**
 * 外部名片辨識 API（臨時替換掉自家 Vision）。
 *
 * 設 `CARD_API_URL` 就走這支，沒設就退回 provider 的 Vision。
 * 換回來只要把那個環境變數拿掉，`lib/ai/vision.ts` 的邏輯原封不動還在。
 *
 * 契約：POST {base}/extract-contact，body `{ image_base64 }`，
 * 回 `{ name, company, company_type, department, title, phone, email, address, business_hours }`。
 * **讀不出來的欄位它一律回字串 "nan"**，所以每個欄位都要正規化過才能用。
 */
import type { BusinessCardExtraction } from './schemas';

// Render 免費方案冷啟動很慢，給到 LINE loading 動畫的上限
const TIMEOUT_MS = 60_000;

export function cardApiUrl(): string | null {
  return process.env.CARD_API_URL?.trim().replace(/\/+$/, '') || null;
}

/** 這支 API 讀不到就回 "nan"，不是 null，也不是空字串。 */
function clean(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!s || s.toLowerCase() === 'nan' || s.toLowerCase() === 'null') return null;
  return s;
}

interface ContactInfo {
  name?: string; company?: string; company_type?: string; department?: string;
  title?: string; phone?: string; email?: string; address?: string; business_hours?: string;
}

export async function extractBusinessCardViaApi(image: Buffer): Promise<BusinessCardExtraction> {
  const base = cardApiUrl();
  if (!base) throw new Error('CARD_API_URL 未設定');

  const res = await fetch(`${base}/extract-contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_base64: image.toString('base64') }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`名片 API ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  }

  const info = (await res.json()) as ContactInfo;
  const company = clean(info.company) ?? '';
  const person = clean(info.name) ?? '';

  return {
    company_name: company,
    person_name: person,
    title: clean(info.title),
    department: clean(info.department),
    email: clean(info.email),
    phone: clean(info.phone),
    // 這支 API 不分市話與手機，統一放 phone，mobile 留空
    mobile: null,
    address: clean(info.address),
    // 它不回信心值。讀到就當 1、沒讀到當 0 —— 判重與「待確認欄位」才有依據可用
    confidence: { person_name: person ? 1 : 0, company_name: company ? 1 : 0 },
    raw_text: [
      person, company, clean(info.department), clean(info.title),
      clean(info.phone), clean(info.email), clean(info.address), clean(info.business_hours),
    ].filter(Boolean).join('\n'),
  };
}
