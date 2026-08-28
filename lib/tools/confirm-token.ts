import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * confirm_token 是「這個 preview 已經被人確認過」的憑證。
 * 由 /api/confirm 在檢查 preview 狀態後簽發，直接打 /api/tools/:name 的人簽不出來。
 * previews 表沒有 token 欄位（SPEC.md §5），所以用 HMAC 推導而不是另存一欄。
 */
function secret(): string {
  return process.env.CONFIRM_TOKEN_SECRET
    ?? process.env.DEMO_RESET_TOKEN
    ?? 'dev-only-confirm-secret';
}

export function signConfirmToken(previewId: string, tool: string): string {
  return createHmac('sha256', secret()).update(`${previewId}:${tool}`).digest('hex').slice(0, 32);
}

export function verifyConfirmToken(token: string | undefined, previewId: string, tool: string): boolean {
  if (!token) return false;
  const expected = signConfirmToken(previewId, tool);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
