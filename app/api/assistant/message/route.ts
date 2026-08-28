/**
 * 內部呼叫入口（SPEC.md §3）：給 MINI App 與自動化測試用。
 * body { user_id, type, text | media_id | image_base64 | audio_base64 } → { text, reply[], tool_calls[], preview }
 *
 * 跟 LINE worker 走同一條路徑：媒體只是 runAssistant 的附件，
 * 要辨識成什麼由模型決定，這裡不分流。
 */
import { NextResponse } from 'next/server';
import { runAssistant, type Attachment } from '@/lib/ai/assistant';
import { appendMessage } from '@/lib/db/repositories';
import { currentLineUserId, currentRep } from '@/lib/miniapp/session';
import { getMessageContent } from '@/lib/line/client';
import { buildReply } from '@/lib/line/messages';
import { putMedia } from '@/lib/storage';
import type { ToolSource } from '@/lib/tools';

export const dynamic = 'force-dynamic';

type Body = {
  user_id?: string;
  type?: 'text' | 'image' | 'audio';
  text?: string;
  /** LINE message id；有設定 access token 時會去下載原始媒體。 */
  media_id?: string;
  /** 內部／測試用：直接帶 base64 媒體，免經 LINE。 */
  image_base64?: string;
  audio_base64?: string;
  mime?: string;
  context?: Record<string, unknown>;
  source?: ToolSource;
  persist?: boolean;
};

async function loadMedia(body: Body): Promise<{ buffer: Buffer; mime: string } | null> {
  const b64 = body.image_base64 ?? body.audio_base64;
  if (b64) {
    return {
      buffer: Buffer.from(b64, 'base64'),
      mime: body.mime ?? (body.audio_base64 ? 'audio/m4a' : 'image/jpeg'),
    };
  }
  if (body.media_id) return getMessageContent(body.media_id);
  return null;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  const userId = (await currentLineUserId()) ?? body.user_id ?? 'system';
  const rep = await currentRep(body.user_id);
  const type = body.type ?? 'text';
  const attachments: Attachment[] = [];

  if (type === 'image' || type === 'audio') {
    const media = await loadMedia(body);
    if (!media) {
      return NextResponse.json(
        { ok: false, error: { code: 'INVALID_INPUT', message: '缺少 media_id 或 image_base64 / audio_base64' } },
        { status: 400 },
      );
    }
    const { key, url } = await putMedia(`${type === 'audio' ? 'audio' : 'images'}/${Date.now()}`, media.buffer, media.mime);
    if (body.persist) {
      await appendMessage({
        user_id: userId, role: 'user', message_type: type,
        content: { key, url, mime: media.mime, status: 'attached' },
      });
    }
    attachments.push({
      kind: type,
      media_key: key,
      mime: media.mime,
      ...(type === 'image' ? { data: media.buffer } : {}),
    });
  } else if (!body.text) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: '缺少 text' } }, { status: 400 });
  }

  const result = await runAssistant({
    user_id: userId,
    rep_id: rep.id,
    text: body.text ?? '',
    attachments,
    context: body.context,
    source: body.source ?? 'api',
    persist: body.persist ?? false,
  });

  return NextResponse.json({
    ok: true,
    data: {
      text: result.text,
      reply: buildReply(result),
      tool_calls: result.tool_calls.map((c) => ({ name: c.name, ok: c.ok, error: c.error })),
      preview: result.preview,
      focus: result.focus,
      unresolved_attachment: result.unresolved_attachment,
    },
  });
}
