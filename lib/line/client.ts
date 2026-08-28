/** LINE Messaging API 的薄封裝：驗簽、回覆、推播、下載媒體、loading indicator。 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.line.me/v2/bot';

/**
 * 叫出相機的 LINE URL scheme。
 *
 * camera **action**（`{type:'camera'}`）官方限定只能放在 quick reply，Flex 按鈕與 rich menu 都不行；
 * 但 URL scheme 是另一套機制，走的是一般的 uri action，哪裡都放得下。
 * 限制：只在聊天室裡有效，且只支援 iOS / Android，桌機版 LINE 不支援。
 * https://developers.line.biz/en/docs/messaging-api/using-line-url-scheme/
 */
export const CAMERA_URL = 'https://line.me/R/nv/camera/';
const DATA_API = 'https://api-data.line.me/v2/bot';

export function isLineConfigured(): boolean {
  return !!process.env.LINE_CHANNEL_ACCESS_TOKEN && !!process.env.LINE_CHANNEL_SECRET;
}

/** x-line-signature = base64(HMAC-SHA256(channel secret, raw body))。必須用 raw body。 */
export function verifySignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('base64');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function call(path: string, init: RequestInit, base = API): Promise<Response> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) throw new Error('LINE_CHANNEL_ACCESS_TOKEN 未設定');
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`LINE API ${path} ${res.status}: ${body.slice(0, 500)}`);
  }
  return res;
}

export type LineMessage = Record<string, unknown>;

export async function reply(replyToken: string, messages: LineMessage[]): Promise<void> {
  await call('/message/reply', { method: 'POST', body: JSON.stringify({ replyToken, messages: messages.slice(0, 5) }) });
}

export async function push(to: string, messages: LineMessage[]): Promise<void> {
  await call('/message/push', { method: 'POST', body: JSON.stringify({ to, messages: messages.slice(0, 5) }) });
}

/**
 * 顯示「輸入中」動畫。
 *
 * loadingSeconds 只接受 5–60；**只對一對一聊天有效**，群組會被 API 拒絕。
 * 動畫會在時間到、或 Bot 送出下一則訊息時消失（以先發生的為準），
 * 所以直接給滿 60 秒最省事 —— 回覆一到就自動收起來。
 * 重複呼叫會把計時器重設。
 */
export const MAX_LOADING_SECONDS = 60;

export async function showLoading(chatId: string, seconds = MAX_LOADING_SECONDS): Promise<void> {
  try {
    await call('/chat/loading/start', {
      method: 'POST',
      body: JSON.stringify({
        chatId,
        loadingSeconds: Math.min(MAX_LOADING_SECONDS, Math.max(5, Math.round(seconds))),
      }),
    });
  } catch (err) {
    // loading 只是體驗，失敗不該讓整個 job 掛掉
    console.warn('[line] loading indicator failed:', (err as Error).message);
  }
}

export async function getMessageContent(messageId: string): Promise<{ buffer: Buffer; mime: string }> {
  const res = await call(`/message/${messageId}/content`, { method: 'GET' }, DATA_API);
  const mime = res.headers.get('content-type') ?? 'application/octet-stream';
  return { buffer: Buffer.from(await res.arrayBuffer()), mime };
}

export async function getProfile(userId: string): Promise<{ displayName: string; userId: string } | null> {
  try {
    const res = await call(`/profile/${userId}`, { method: 'GET' });
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * LINE MINI App 的 permanent link。
 *
 * 公式（LINE 官方）：LIFF URL + (頁面網址 − Endpoint URL) = permanent link
 * MINI App 的 LIFF URL 自 2023-12-13 起是 `https://miniapp.line.me/{liffId}`，
 * 不是舊的 `liff.line.me`（舊網址仍可用，但新做的一律用 miniapp）。
 *
 * 我們的 Endpoint URL 設成 `https://<網域>/app`，所以這裡的 path 就是相對路徑。
 * 沒設 MINI App ID 時退回一般網址，方便在瀏覽器測。
 */
export function miniAppUrl(path: string): string {
  const clean = path.startsWith('/') ? path.slice(1) : path;
  const id = miniAppId();
  if (id) return `https://miniapp.line.me/${id}/${clean}`;
  const base = process.env.APP_BASE_URL ?? 'http://localhost:3000';
  return `${base}/app/${clean}`;
}

/** LINE_MINIAPP_ID 優先；LINE_LIFF_ID 是舊名稱，留著相容既有 .env。 */
export function miniAppId(): string | undefined {
  return process.env.LINE_MINIAPP_ID ?? process.env.LINE_LIFF_ID;
}

/**
 * 驗 ID token 時要用的 client_id＝MINI App channel 的 channel ID。
 * LIFF ID 的前綴就是 channel ID（`1234567890-abcdefgh`），可以直接推導；
 * 有特殊情況就用 LINE_MINIAPP_CHANNEL_ID 覆寫。
 */
export function miniAppChannelId(): string | undefined {
  return process.env.LINE_MINIAPP_CHANNEL_ID ?? miniAppId()?.split('-')[0];
}
