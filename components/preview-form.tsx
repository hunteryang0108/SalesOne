'use client';

import { useState } from 'react';
import { ConfirmBar, Field } from '@/components/confirm-bar';

/** Preview 的 edit 轉移：補齊欄位後直接確認。頁面不呼叫 write tool。 */
/** 下拉選單裡代表「這家不在清單裡，要開一家新的」。 */
const NEW_ACCOUNT = '__new__';

export function ContactPreviewForm({
  previewId,
  initial,
  accounts,
  needs,
  duplicateNote,
}: {
  previewId: string;
  initial: {
    account_id: string | null; name: string; title: string; email: string; phone: string;
    /** 名片比對不到既有客戶時，AI 建議要開的新客戶名。 */
    new_account_name: string;
  };
  accounts: Array<{ id: string; name: string }>;
  needs: string[];
  duplicateNote: string | null;
}) {
  const [v, setV] = useState(initial);
  const set = (k: keyof typeof v, val: string | null) => setV((p) => ({ ...p, [k]: val }));
  // 一進來就沒有比對到客戶、但 AI 有給公司名 → 預設停在「新增客戶」
  const [pick, setPick] = useState(
    initial.account_id ? initial.account_id : initial.new_account_name ? NEW_ACCOUNT : '',
  );
  const creating = pick === NEW_ACCOUNT;
  const inputCls = 'w-full rounded-btn border border-line-1 bg-surface px-2.5 py-2 text-t125 outline-none focus:border-action';

  const patch = () => ({
    account_id: creating ? null : v.account_id,
    new_account_name: creating ? v.new_account_name.trim() || null : null,
    name: v.name,
    title: v.title || null,
    email: v.email || null,
    phone: v.phone || null,
  });

  return (
    <>
      <div className="space-y-4 px-3.5 pb-4">
        {needs.length ? (
          <p className="rounded-card border border-warn-line bg-warn-bg px-3 py-2 text-t11 text-warn">
            還缺 {needs.join('、')}，補齊後才能建檔。
          </p>
        ) : null}
        {duplicateNote ? (
          <p className="rounded-card border border-warn-line bg-warn-bg px-3 py-2 text-t11 text-warn">{duplicateNote}</p>
        ) : null}

        <Field label="客戶">
          <select
            className={inputCls}
            value={pick}
            onChange={(e) => {
              setPick(e.target.value);
              set('account_id', e.target.value === NEW_ACCOUNT ? null : e.target.value || null);
            }}
          >
            <option value="">（請選擇客戶）</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value={NEW_ACCOUNT}>＋ 新增客戶</option>
          </select>
        </Field>
        {creating ? (
          <Field label="新客戶名稱">
            <input
              className={inputCls}
              value={v.new_account_name}
              onChange={(e) => set('new_account_name', e.target.value)}
              placeholder="公司全名"
            />
          </Field>
        ) : null}
        <Field label="姓名">
          <input className={inputCls} value={v.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="職稱">
          <input className={inputCls} value={v.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label="電子郵件">
          <input className={inputCls} value={v.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="電話">
          <input className={inputCls} value={v.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
      </div>

      <ConfirmBar
        previewId={previewId}
        secondaryLabel="取消"
        buildPatch={patch}
        disabled={!v.name || (creating ? !v.new_account_name.trim() : !v.account_id)}
        primaryLabel={creating ? '建立客戶並建檔' : '確認建檔'}
        onSecondary={async () => {
          await fetch('/api/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ preview_id: previewId, action: 'cancel' }),
          });
        }}
      />
    </>
  );
}
