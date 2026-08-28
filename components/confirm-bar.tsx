'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { closeMiniApp } from '@/components/miniapp-boot';

/**
 * MINI App 的底部確認列。所有寫入都經 POST /api/confirm，
 * 頁面本身不呼叫任何 write tool（CLAUDE.md 鐵則 2）。
 */
export function ConfirmBar({
  previewId,
  primaryLabel,
  secondaryLabel,
  onSecondary,
  disabled,
  disabledReason,
  buildPatch,
  onSuccess,
  successLabel,
  destructive,
}: {
  previewId: string | null;
  primaryLabel: string;
  secondaryLabel: string;
  onSecondary?: () => Promise<void> | void;
  disabled?: boolean;
  disabledReason?: string;
  buildPatch?: () => Record<string, unknown>;
  /** 寫入成功後接手（例如跳到新建出來的那筆，或接著送出下一步）。有給就不會自動關掉 MINI App。 */
  onSuccess?: (data: Record<string, unknown>) => void | Promise<void>;
  successLabel?: (data: Record<string, unknown>) => string;
  /** 破壞性動作（刪除）。放在最左邊、用琥珀色，跟主要動作拉開距離。 */
  destructive?: { label: string; onClick: () => void | Promise<void>; disabled?: boolean };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<'primary' | 'secondary' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function confirm() {
    if (!previewId) {
      setMessage({ tone: 'error', text: '這筆沒有待確認的 preview，無法寫入。' });
      return;
    }
    setBusy('primary');
    setMessage(null);
    try {
      const res = await fetch('/api/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preview_id: previewId, patch: buildPatch?.() ?? {}, source: 'MINI App' }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        setMessage({ tone: 'error', text: body?.error?.message ?? `寫入失敗（${res.status}）` });
        return;
      }
      const data = (body.data ?? {}) as Record<string, unknown>;
      setMessage({
        tone: 'ok',
        text: successLabel?.(data) ?? '已寫入',
      });

      if (onSuccess) {
        await onSuccess(data);
        return;
      }
      router.refresh();
      // 在 LINE 裡就關掉 MINI App 回聊天室；在瀏覽器裡留在原頁
      setTimeout(() => { void closeMiniApp(); }, 800);
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function secondary() {
    if (!onSecondary) return;
    setBusy('secondary');
    setMessage(null);
    try {
      await onSecondary();
      router.refresh();
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-[480px] border-t border-line-2 bg-surface px-3.5 py-3">
      {message ? (
        <p className={`mb-2 text-t11 ${message.tone === 'ok' ? 'text-action' : 'text-warn'}`}>{message.text}</p>
      ) : null}
      {disabled && disabledReason ? <p className="mb-2 text-t11 text-warn">{disabledReason}</p> : null}
      <div className="flex gap-2.5">
        {destructive ? (
          <button
            type="button"
            onClick={() => void destructive.onClick()}
            disabled={busy !== null || destructive.disabled}
            className="tap shrink-0 rounded-btn border border-warn-line bg-surface px-4 text-t125 font-medium text-warn disabled:opacity-45"
          >
            {destructive.label}
          </button>
        ) : null}
        <button
          type="button"
          onClick={secondary}
          disabled={busy !== null || !onSecondary}
          className="tap flex-1 rounded-btn border border-line-1 bg-surface text-t125 font-medium disabled:opacity-45"
        >
          {busy === 'secondary' ? '處理中…' : secondaryLabel}
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={busy !== null || disabled}
          className="tap rounded-btn bg-ink text-t125 font-semibold text-white disabled:opacity-45"
          style={{ flex: 1.6 }}
        >
          {busy === 'primary' ? '寫入中…' : primaryLabel}
        </button>
      </div>
    </div>
  );
}

/**
 * 表單欄位。標題用中文，所以不套 .section-label（那是 mono + 大寫，給英文標籤用的）。
 */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <p className="text-t11 font-medium text-text-3">{label}</p>
        {hint ? <p className="text-t10 text-text-4">{hint}</p> : null}
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

/** 表單的區塊標題。中文，比欄位標題重一級。 */
export function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-t125 font-semibold">{title}</h2>
      <div className="mt-3 space-y-3.5">{children}</div>
    </section>
  );
}
