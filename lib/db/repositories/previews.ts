import { q, q1 } from '@/lib/db/client';
import type { Preview, PreviewStatus } from '@/types/domain';

/** Preview 一律放一天。使用者收到卡片不見得馬上處理，半小時太短。 */
const TTL_MINUTES = 24 * 60;

function newPreviewId(): string {
  return `prv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function createPreview(input: {
  user_id: string; tool: string; payload: Record<string, unknown>; needs_user_input?: string[];
  ttl_minutes?: number;
}): Promise<Preview> {
  const id = newPreviewId();
  const expires = new Date(Date.now() + (input.ttl_minutes ?? TTL_MINUTES) * 60_000).toISOString();
  const rows = await q<Preview>(
    `insert into previews (id, user_id, tool, payload, needs_user_input, status, expires_at)
     values ($1,$2,$3,$4,$5,'PENDING_CONFIRM',$6) returning *`,
    [id, input.user_id, input.tool, JSON.stringify(input.payload), input.needs_user_input ?? [], expires],
  );
  return rows[0];
}

export async function getPreview(id: string): Promise<Preview | null> {
  return q1<Preview>('select * from previews where id = $1', [id]);
}

/** 用業務物件反查它待確認的 preview（Meeting / Expense 落地頁用）。 */
export async function findPendingPreviewByPayload(key: string, value: string): Promise<Preview | null> {
  return q1<Preview>(
    `select * from previews
     where status = 'PENDING_CONFIRM' and payload->>$1 = $2
     order by created_at desc limit 1`,
    [key, value],
  );
}

export async function getLatestPendingPreview(userId: string): Promise<Preview | null> {
  return q1<Preview>(
    `select * from previews where user_id = $1 and status = 'PENDING_CONFIRM'
     order by created_at desc limit 1`,
    [userId],
  );
}

/** edit：把 MINI App 補的欄位併回 payload，狀態仍是 PENDING_CONFIRM。 */
export async function patchPreview(
  id: string,
  patch: Record<string, unknown>,
  needsUserInput?: string[],
): Promise<Preview | null> {
  const rows = await q<Preview>(
    `update previews
     set payload = payload || $2::jsonb,
         needs_user_input = coalesce($3, needs_user_input)
     where id = $1 and status = 'PENDING_CONFIRM'
     returning *`,
    [id, JSON.stringify(patch), needsUserInput ?? null],
  );
  return rows[0] ?? null;
}

export async function setPreviewStatus(id: string, status: PreviewStatus): Promise<Preview | null> {
  const rows = await q<Preview>('update previews set status = $2 where id = $1 returning *', [id, status]);
  return rows[0] ?? null;
}

export function isExpired(p: Preview): boolean {
  return !!p.expires_at && Date.parse(p.expires_at) < Date.now();
}

/** TTL 到期的 preview 一律轉 DISCARDED，worker 每輪掃一次。 */
export async function expirePreviews(): Promise<number> {
  const rows = await q<{ id: string }>(
    `update previews set status = 'DISCARDED'
     where status = 'PENDING_CONFIRM' and expires_at < now() returning id`,
  );
  return rows.length;
}
