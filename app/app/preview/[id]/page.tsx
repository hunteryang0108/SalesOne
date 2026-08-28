import { notFound, redirect } from 'next/navigation';
import { ContactPreviewForm } from '@/components/preview-form';
import { Screen, Tag } from '@/components/ui';
import { getPreview, searchAccounts, searchContacts } from '@/lib/db/repositories';

export const dynamic = 'force-dynamic';

/** LINE 的「修改」postback 落地在這裡：補欄位 → 確認 → 才寫入。 */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const preview = await getPreview(id);
  if (!preview) notFound();

  // 費用類的 preview 有自己的專屬頁
  if (preview.tool === 'create_expense' || preview.tool === 'submit_expense') redirect(`/app/expense/${preview.id}`);
  if (preview.tool === 'create_schedule' || preview.tool === 'update_schedule') redirect(`/app/schedule/new?preview=${preview.id}`);
  // 會議確認頁吃得下 preview id（錄音剛整理完時 meetings 還沒有列）
  if (preview.tool === 'create_meeting_note') {
    const meetingId = (preview.payload as { meeting_id?: string }).meeting_id;
    redirect(`/app/meeting/${meetingId ?? preview.id}`);
  }
  if (preview.tool !== 'create_contact') {
    return (
      <Screen>
        <header className="border-b border-line-2 bg-surface px-4 pt-[18px] pb-4">
          <h1 className="text-t15 font-semibold">{preview.tool}</h1>
          <Tag tone="warn">{preview.status}</Tag>
        </header>
        <pre className="overflow-x-auto p-3.5 font-mono text-t11 text-text-2">
          {JSON.stringify(preview.payload, null, 2)}
        </pre>
      </Screen>
    );
  }

  const p = preview.payload as Record<string, unknown>;
  const accountId = (p.account_id ?? null) as string | null;
  const name = String(p.name ?? '');

  const [accounts, dupes] = await Promise.all([
    searchAccounts({ limit: 20 }),
    accountId && name ? searchContacts({ account_id: accountId, name }) : Promise.resolve([]),
  ]);
  const dup = dupes.find((c) => c.match_score >= 0.6);

  return (
    <Screen>
      <header className="border-b border-line-2 bg-surface px-4 pt-[18px] pb-4">
        <div className="mt-2 flex items-center justify-between">
          <h1 className="text-t15 font-semibold">聯絡人建檔</h1>
          <Tag tone="action">尚未寫入</Tag>
        </div>
        <p className="mt-1.5 text-t11 text-text-3">來源：名片</p>
      </header>

      <div className="p-3.5">
        <ContactPreviewForm
          previewId={preview.id}
          needs={preview.needs_user_input}
          duplicateNote={dup ? `可能重複：${dup.name}（相似度 ${dup.match_score}${dup.title ? `，現有職稱 ${dup.title}` : ''}）` : null}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          initial={{
            account_id: accountId,
            name,
            title: String(p.title ?? ''),
            email: String(p.email ?? ''),
            phone: String(p.phone ?? ''),
            new_account_name: String(p.new_account_name ?? ''),
          }}
        />
      </div>
    </Screen>
  );
}
