import { notFound } from 'next/navigation';
import { ConfirmBar } from '@/components/confirm-bar';
import { Card, Screen, Tag } from '@/components/ui';
import { findPendingPreviewByPayload, getMeeting, getOpportunity, getPreview } from '@/lib/db/repositories';
import { MEETING_STATUS_TEXT } from '@/lib/ai/labels';
import { shortDate } from '@/lib/time';
import type { ActionItem, Preview } from '@/types/domain';

export const dynamic = 'force-dynamic';

interface OppUpdate { opportunity_id: string; field: string; from?: string; to: string }

/** CRM UPDATES PREVIEW 的每一列都要顯示「舊 → 新」，舊值一律從 DB 讀，不從 payload 抄。 */
async function resolveUpdates(preview: Preview | null): Promise<Array<OppUpdate & { from: string }>> {
  const raw = ((preview?.payload as { opportunity_updates?: OppUpdate[] })?.opportunity_updates) ?? [];
  return Promise.all(raw.map(async (u) => {
    const opp = await getOpportunity(u.opportunity_id);
    const current = opp ? String((opp as unknown as Record<string, unknown>)[u.field] ?? '') : '';
    return { ...u, from: u.from ?? current };
  }));
}

/**
 * 這頁吃兩種 id：
 *  - mtg_xxx：已存在的會議（seed 或確認過的）。
 *  - prv_xxx：錄音剛整理完、還沒確認的 create_meeting_note preview（此時 meetings 還沒有列）。
 */
async function load(id: string) {
  if (id.startsWith('prv_')) {
    const preview = await getPreview(id);
    if (!preview || preview.tool !== 'create_meeting_note') return null;
    const p = preview.payload as Record<string, unknown>;
    const existing = p.meeting_id ? await getMeeting(String(p.meeting_id)) : null;
    return {
      preview,
      view: {
        id: existing?.id ?? preview.id,
        account_name: existing?.account_name ?? null,
        title: String(p.title ?? existing?.title ?? '會議紀錄'),
        date: String(p.date ?? existing?.date ?? ''),
        start_time: existing?.start_time ?? null,
        duration_min: existing?.duration_min ?? null,
        attendees: (p.attendees as string[] | undefined) ?? existing?.attendees ?? [],
        summary: (p.summary ?? existing?.summary ?? null) as string | null,
        transcript: (p.transcript ?? existing?.transcript ?? null) as string | null,
        action_items: ((p.action_items as ActionItem[] | undefined) ?? existing?.action_items ?? []),
        status: 'PENDING_CONFIRM' as const,
      },
    };
  }

  const meeting = await getMeeting(id);
  if (!meeting) return null;
  return {
    preview: await findPendingPreviewByPayload('meeting_id', meeting.id),
    view: {
      id: meeting.id,
      account_name: meeting.account_name,
      title: meeting.title ?? '會議紀錄',
      date: meeting.date,
      start_time: meeting.start_time,
      duration_min: meeting.duration_min,
      attendees: meeting.attendees,
      summary: meeting.summary,
      transcript: meeting.transcript,
      action_items: meeting.action_items,
      status: meeting.status,
    },
  };
}

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await load(id);
  if (!loaded) notFound();

  const { preview, view: meeting } = loaded;
  const updates = await resolveUpdates(preview);
  const pending = meeting.status === 'PENDING_CONFIRM';
  const transcriptLines = (meeting.transcript ?? '').split('\n').filter(Boolean);
  const newTaskCount = meeting.action_items.filter((a) => a.owner === 'me').length;

  return (
    <Screen>
      <header className="border-b border-line-2 bg-surface px-4 pt-[18px] pb-4">
        <div className="mt-2 flex items-start justify-between gap-2">
          <h1 className="text-t15 font-semibold">
            {meeting.account_name ? `${meeting.account_name} · ` : ''}{meeting.title}
          </h1>
          <Tag tone={pending ? 'warn' : 'ink'}>{MEETING_STATUS_TEXT[meeting.status] ?? meeting.status}</Tag>
        </div>
        <p className="mt-1.5 text-t11 text-text-3">
          {[
            `${shortDate(meeting.date)}${meeting.start_time ? ` ${meeting.start_time}` : ''}`,
            meeting.duration_min ? `錄音 ${meeting.duration_min} 分鐘` : null,
            meeting.attendees.length ? meeting.attendees.join('、') : null,
          ].filter(Boolean).join(' · ')}
        </p>
      </header>

      <div className="space-y-3 p-3.5 pb-4">
        <Card className="px-3.5 py-3">
          <p className="section-label">Summary</p>
          <p className="mt-2 text-t12 leading-[1.7] text-text-2">{meeting.summary ?? '尚未產生摘要。'}</p>
        </Card>

        <Card className="px-3.5 py-3">
          <p className="section-label">Action items {meeting.action_items.length}</p>
          <ul className="mt-2 space-y-2.5">
            {meeting.action_items.map((a, i) => (
              <li key={`${a.title}-${i}`} className="flex items-start gap-2.5">
                <span className={`mt-[2px] block h-3.5 w-3.5 shrink-0 rounded-[3px] border-[1.5px] ${
                  a.status === 'DONE' ? 'border-ink bg-ink' : 'border-[#b9b6ae]'
                }`} />
                <div className="min-w-0">
                  <p className="text-t12 leading-[1.5]">{a.title}</p>
                  <p className="mt-0.5 font-mono text-t105 text-text-4">
                    {a.owner} · due {a.due_date ?? '—'}
                  </p>
                </div>
              </li>
            ))}
            {meeting.action_items.length === 0 ? <li className="text-t11 text-text-3">沒有 action items。</li> : null}
          </ul>
        </Card>

        {pending ? (
          <section className="rounded-card border border-action-line bg-action-bg px-3.5 py-3">
            <p className="section-label !text-action">CRM updates preview</p>
            <ul className="mt-2 space-y-2">
              {updates.map((u) => (
                <li key={`${u.opportunity_id}-${u.field}`} className="flex items-baseline justify-between gap-3 font-mono text-t115">
                  <span className="text-text-3">{u.field}</span>
                  <span>{u.from || '—'} → {u.to}</span>
                </li>
              ))}
              {newTaskCount > 0 ? (
                <li className="flex items-baseline justify-between gap-3 font-mono text-t115">
                  <span className="text-text-3">create_task</span>
                  <span>× {newTaskCount}</span>
                </li>
              ) : null}
              {updates.length === 0 && newTaskCount === 0 ? (
                <li className="text-t11 text-text-3">沒有要寫回 CRM 的變更。</li>
              ) : null}
            </ul>
            <p className="mt-2.5 text-t10 text-text-3">確認前不會寫入 opportunities。</p>
          </section>
        ) : null}

        <Card className="px-3.5 py-3">
          <p className="section-label">Transcript</p>
          <div className="mt-2 space-y-1.5">
            {transcriptLines.slice(0, 3).map((l, i) => (
              <p key={i} className="text-t11 leading-[1.7] text-text-2">{l}</p>
            ))}
            {transcriptLines.length === 0 ? <p className="text-t11 text-text-3">沒有逐字稿。</p> : null}
          </div>
          {transcriptLines.length > 3 ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-t11 text-action">
                展開全文{meeting.duration_min ? ` ${meeting.duration_min} 分鐘` : ''}
              </summary>
              <div className="mt-2 space-y-1.5">
                {transcriptLines.slice(3).map((l, i) => (
                  <p key={i} className="text-t11 leading-[1.7] text-text-2">{l}</p>
                ))}
              </div>
            </details>
          ) : null}
        </Card>
      </div>

      {pending ? (
        <ConfirmBar
          previewId={preview?.id ?? null}
          secondaryLabel="修改"
          primaryLabel="確認並寫入 CRM"
          disabled={!preview}
          disabledReason={preview ? undefined : '找不到待確認的 preview，可能已逾時。'}
        />
      ) : (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-[480px] border-t border-line-2 bg-surface px-3.5 py-3">
          <p className="text-t11 text-text-3">
            {meeting.status === 'SCHEDULED'
              ? '這場會議還沒開始。結束後上傳錄音，我會產出摘要與要寫回 CRM 的變更。'
              : '這場會議已經寫入 CRM。'}
          </p>
        </div>
      )}
    </Screen>
  );
}
