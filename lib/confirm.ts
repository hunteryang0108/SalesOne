/**
 * Preview → Confirm 的唯一執行路徑（SPEC.md §4 狀態機）。
 * LINE 的 postback confirm 與 MINI App 的 POST /api/confirm 都走這裡。
 */
import { getPreview, patchPreview, setPreviewStatus, isExpired } from '@/lib/db/repositories';
import { runTool, signConfirmToken, type ToolContext, type ToolResult } from '@/lib/tools';
import type { Preview } from '@/types/domain';

export interface ConfirmOutcome {
  ok: boolean;
  preview?: Preview;
  result?: ToolResult;
  error?: { code: string; message: string };
}

export async function confirmPreview(opts: {
  preview_id: string;
  patch?: Record<string, unknown>;
  ctx: Omit<ToolContext, 'confirm_token' | 'preview_id'>;
}): Promise<ConfirmOutcome> {
  const existing = await getPreview(opts.preview_id);
  if (!existing) {
    return { ok: false, error: { code: 'NOT_FOUND', message: `查不到 preview_id=${opts.preview_id}` } };
  }
  if (existing.status === 'COMMITTED') {
    return { ok: false, preview: existing, error: { code: 'ALREADY_COMMITTED', message: '這筆已經確認過了' } };
  }
  if (existing.status !== 'PENDING_CONFIRM') {
    return { ok: false, preview: existing, error: { code: 'BAD_STATE', message: `preview 狀態是 ${existing.status}，不能確認` } };
  }
  if (isExpired(existing)) {
    await setPreviewStatus(existing.id, 'DISCARDED');
    return { ok: false, preview: existing, error: { code: 'EXPIRED', message: 'Preview 已超過 24 小時，請重新產生' } };
  }

  const preview = opts.patch && Object.keys(opts.patch).length
    ? (await patchPreview(existing.id, opts.patch)) ?? existing
    : existing;

  if (preview.needs_user_input.length) {
    return {
      ok: false,
      preview,
      error: {
        code: 'NEEDS_USER_INPUT',
        message: `還缺 ${preview.needs_user_input.join('、')}，請先在 MINI App 補齊`,
      },
    };
  }

  const result = await runTool(preview.tool, preview.payload, {
    ...opts.ctx,
    preview_id: preview.id,
    confirm_token: signConfirmToken(preview.id, preview.tool),
  });

  if (!result.ok) return { ok: false, preview, result, error: result.error };

  const committed = await setPreviewStatus(preview.id, 'COMMITTED');
  return { ok: true, preview: committed ?? preview, result };
}

/** postback cancel / TTL 到期。 */
export async function discardPreview(previewId: string): Promise<Preview | null> {
  const p = await getPreview(previewId);
  if (!p || p.status !== 'PENDING_CONFIRM') return p;
  return setPreviewStatus(previewId, 'DISCARDED');
}
