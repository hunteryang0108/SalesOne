/** 提供存在本機的媒體檔（名片、報銷憑證、錄音）。 */
import { readFile } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { localMediaPath } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav',
};

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const key = path.join('/');
  // 防路徑穿越
  if (key.includes('..')) return new NextResponse('bad request', { status: 400 });

  try {
    const buf = await readFile(localMediaPath(key));
    const ext = key.split('.').pop()?.toLowerCase() ?? '';
    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=3600' },
    });
  } catch {
    return new NextResponse('not found', { status: 404 });
  }
}
