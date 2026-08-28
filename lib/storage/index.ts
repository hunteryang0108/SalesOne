/**
 * 媒體儲存（名片、收據、會議錄音）。
 * 存在本機檔案系統，由 GET /api/media/[...path] 提供。
 * 容器裡對應 compose 的 media volume，app 與 worker 掛同一份。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const LOCAL_DIR = process.env.MEDIA_DIR ?? '.data/media';

/** LINE 傳來的 content-type → 副檔名。存檔時用得到，讀回來要靠它決定 MIME。 */
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};

export function extensionFor(contentType: string): string {
  return EXT[contentType.split(';')[0].trim().toLowerCase()] ?? 'bin';
}

function root(): string {
  return resolve(process.cwd(), LOCAL_DIR);
}

/** 存檔，回傳 key（相對路徑）與可放進 <img src> 的路徑。 */
export async function putMedia(
  keyWithoutExt: string,
  data: Buffer,
  contentType: string,
): Promise<{ key: string; url: string }> {
  const key = `${keyWithoutExt}.${extensionFor(contentType)}`;
  const path = join(root(), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, new Uint8Array(data));
  return { key, url: `/api/media/${key}` };
}

/** media key → 應用內的網址。組網址只有這一個地方，不要在別處手寫。 */
export function mediaUrl(key: string): string {
  const clean = key.replace(/^\/+/, '').replace(/^api\/media\//, '');
  return `/api/media/${clean}`;
}

export async function getMedia(key: string): Promise<Buffer> {
  return readFile(localMediaPath(key));
}

export function localMediaPath(key: string): string {
  return join(root(), key);
}

/**
 * 給 LINE Flex 的 hero image 用的絕對網址。
 * LINE 只吃 https，本機開發（http://localhost）時回 null，卡片就不放圖。
 */
export function publicMediaUrl(url: string): string | null {
  const base = process.env.APP_BASE_URL ?? '';
  if (!base.startsWith('https://')) return null;
  return `${base.replace(/\/$/, '')}${url}`;
}
