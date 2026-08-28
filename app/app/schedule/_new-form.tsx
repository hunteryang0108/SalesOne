'use client';

import { useState } from 'react';
import { ConfirmBar, Field } from '@/components/confirm-bar';

const INPUT = 'w-full rounded-btn border border-line-1 bg-surface px-2.5 py-2 text-t125 outline-none focus:border-action';

export interface ScheduleFormValues {
  title: string;
  kind: string;
  /** datetime-local 用的 'YYYY-MM-DDTHH:mm'，台北時間。 */
  starts_at: string;
  ends_at: string;
  location: string;
  account_id: string | null;
  opportunity_id: string | null;
  note: string;
}

const KINDS = [
  { key: 'VISIT', label: '拜訪' },
  { key: 'ONLINE', label: '線上會議' },
  { key: 'INTERNAL', label: '內部' },
  { key: 'TASK', label: '工作' },
];

/** datetime-local 的值沒有時區，補上 +08:00 才是這個專案認的時間。 */
const toIso = (local: string) => (local ? `${local}:00+08:00` : '');

export function ScheduleForm({
  previewId,
  update,
  initial,
  accounts,
  opportunities,
}: {
  previewId: string;
  /** true＝這張 preview 是 update_schedule，欄位要一起帶 schedule_id。 */
  update: string | null;
  initial: ScheduleFormValues;
  accounts: Array<{ id: string; name: string }>;
  opportunities: Array<{ id: string; name: string; account_id: string }>;
}) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof ScheduleFormValues>(k: K, val: ScheduleFormValues[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  const picks = opportunities.filter((o) => o.account_id === v.account_id);

  const patch = () => ({
    ...(update ? { schedule_id: update } : {}),
    title: v.title,
    kind: v.kind,
    starts_at: toIso(v.starts_at),
    ends_at: toIso(v.ends_at),
    location: v.location || null,
    account_id: v.account_id,
    opportunity_id: v.opportunity_id,
    note: v.note || null,
  });

  return (
    <>
      <div className="space-y-3.5 px-3.5 pb-4">
        <Field label="標題">
          <input className={INPUT} value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="拜訪主題" />
        </Field>

        <Field label="類型">
          <div className="flex gap-2">
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => set('kind', k.key)}
                className={`tap flex-1 rounded-btn border px-2 py-2 text-t11 ${
                  v.kind === k.key ? 'border-ink bg-ink font-medium text-white' : 'border-line-1 bg-surface text-text-2'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </Field>

        <div className="flex gap-3">
          <div className="flex-1">
            <Field label="開始">
              <input type="datetime-local" className={INPUT} value={v.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
            </Field>
          </div>
          <div className="flex-1">
            <Field label="結束">
              <input type="datetime-local" className={INPUT} value={v.ends_at} onChange={(e) => set('ends_at', e.target.value)} />
            </Field>
          </div>
        </div>

        <Field label="地點">
          <input className={INPUT} value={v.location} onChange={(e) => set('location', e.target.value)} placeholder="客戶廠區、線上會議" />
        </Field>

        <Field label="客戶">
          <select
            className={INPUT}
            value={v.account_id ?? ''}
            onChange={(e) => setV((p) => ({ ...p, account_id: e.target.value || null, opportunity_id: null }))}
          >
            <option value="">（尚未選擇）</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>

        {picks.length ? (
          <Field label="商機">
            <select className={INPUT} value={v.opportunity_id ?? ''} onChange={(e) => set('opportunity_id', e.target.value || null)}>
              <option value="">（尚未選擇）</option>
              {picks.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
        ) : null}

        <Field label="備註">
          <textarea
            className={`${INPUT} min-h-[64px] resize-y`}
            value={v.note}
            onChange={(e) => set('note', e.target.value)}
            placeholder="這場要談什麼"
          />
        </Field>
      </div>

      <ConfirmBar
        previewId={previewId}
        secondaryLabel="取消"
        primaryLabel={update ? '確認修改' : '確認並建立'}
        buildPatch={patch}
        disabled={!v.title.trim() || !v.starts_at}
        successLabel={() => (update ? '已改期' : '已加進行事曆')}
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
