/**
 * MINI App 的使用者身分。
 *
 * 流程：前端 liff.getIDToken() → POST /api/auth/liff → 這裡向 LINE 驗證 →
 * 把 LINE user id 簽名後放進 httpOnly cookie。
 *
 * 為什麼不直接把 liff.getProfile() 的結果送到後端：LINE 官方明講那可以被偽造，
 * 一律要用 token 在伺服器端驗。
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { miniAppChannelId } from '@/lib/line/client';

export const SESSION_COOKIE = 'salesone_line_user';
const MAX_AGE_SECONDS = 60 * 60 * 12;

function secret(): string {
  return process.env.CONFIRM_TOKEN_SECRET
    ?? process.env.DEMO_RESET_TOKEN
    ?? 'dev-only-session-secret';
}

function sign(userId: string): string {
  return createHmac('sha256', secret()).update(userId).digest('hex').slice(0, 32);
}

export function packSession(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

export function unpackSession(value: string | undefined): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf('.');
  if (idx <= 0) return null;
  const userId = value.slice(0, idx);
  const mac = Buffer.from(value.slice(idx + 1));
  const expected = Buffer.from(sign(userId));
  if (mac.length !== expected.length || !timingSafeEqual(mac, expected)) return null;
  return userId;
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
};

interface VerifiedIdToken {
  iss: string;
  sub: string;
  aud: string;
  exp: number;
  name?: string;
  picture?: string;
}

/**
 * 向 LINE 驗證 ID token。
 * 回傳的 `sub` 就是 LINE user id —— 只要 MINI App channel 與 Messaging API channel
 * 在同一個 Provider，這個 id 會跟 webhook 收到的 `source.userId` 一致。
 */
export async function verifyIdToken(idToken: string): Promise<VerifiedIdToken | null> {
  const clientId = miniAppChannelId();
  if (!clientId) return null;

  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
  });
  if (!res.ok) {
    console.warn('[miniapp] ID token 驗證失敗', res.status, (await res.text()).slice(0, 200));
    return null;
  }
  const payload = (await res.json()) as VerifiedIdToken;
  return payload.sub ? payload : null;
}

/** Server component / route handler 取目前的 LINE user id。 */
export async function currentLineUserId(): Promise<string | null> {
  const store = await cookies();
  return unpackSession(store.get(SESSION_COOKIE)?.value);
}

/**
 * 目前這個 MINI App 使用者對應到的業務。
 * 沒有有效 session（本機開發、或還沒跑完 liff 登入）時退回 DEMO_REP_ID。
 */
export async function currentRep(fallbackUserId?: string | null) {
  const { resolveRep } = await import('@/lib/db/repositories');
  return resolveRep((await currentLineUserId()) ?? fallbackUserId ?? null);
}

/** 完整身分：業務身分 + 這個人自己的 LINE 名字與頭像。 */
export async function currentIdentity(fallbackUserId?: string | null) {
  const { resolveIdentity } = await import('@/lib/db/repositories');
  return resolveIdentity((await currentLineUserId()) ?? fallbackUserId ?? null);
}
