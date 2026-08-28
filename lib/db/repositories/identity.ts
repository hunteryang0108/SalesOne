import { q, q1 } from '@/lib/db/client';
import type { SalesRep } from '@/types/domain';
import { resolveRep } from './accounts';

export interface LineUser {
  line_user_id: string;
  display_name: string | null;
  picture_url: string | null;
  rep_id: string | null;
  created_at: string;
  last_seen_at: string;
}

/**
 * 使用者身分。
 *
 * `rep` 是業務身分（決定看得到誰的客戶／商機），`display_name` 是這個人自己的 LINE 名字。
 * Demo 情境下所有人共用同一個 rep，但招呼語會叫他真正的名字。
 */
export interface Identity {
  line_user_id: string | null;
  rep: SalesRep;
  /** 優先用 LINE profile 名稱，沒有才退回 sales_reps.name。 */
  display_name: string;
  picture_url: string | null;
}

export async function getLineUser(lineUserId: string): Promise<LineUser | null> {
  return q1<LineUser>('select * from line_users where line_user_id = $1', [lineUserId]);
}

/** 記住這個人是誰。profile 抓不到時只更新 last_seen_at，不會把既有的名字洗掉。 */
export async function upsertLineUser(input: {
  line_user_id: string;
  display_name?: string | null;
  picture_url?: string | null;
  rep_id?: string | null;
}): Promise<LineUser> {
  const rows = await q<LineUser>(
    `insert into line_users (line_user_id, display_name, picture_url, rep_id)
     values ($1,$2,$3,$4)
     on conflict (line_user_id) do update set
       display_name = coalesce(excluded.display_name, line_users.display_name),
       picture_url  = coalesce(excluded.picture_url,  line_users.picture_url),
       rep_id       = coalesce(excluded.rep_id,       line_users.rep_id),
       last_seen_at = now()
     returning *`,
    [input.line_user_id, input.display_name ?? null, input.picture_url ?? null, input.rep_id ?? null],
  );
  return rows[0];
}

/** profile 幾天沒更新就值得再抓一次。 */
export function profileIsStale(user: LineUser | null, hours = 24): boolean {
  if (!user || !user.display_name) return true;
  return Date.now() - Date.parse(user.last_seen_at) > hours * 3_600_000;
}

/**
 * 解析出完整身分。
 * 業務身分的優先序：sales_reps.line_user_id 明確綁定 > line_users.rep_id > DEMO_REP_ID。
 */
export async function resolveIdentity(lineUserId: string | null | undefined): Promise<Identity> {
  if (!lineUserId) {
    const rep = await resolveRep(null);
    return { line_user_id: null, rep, display_name: rep.name, picture_url: null };
  }

  const user = await getLineUser(lineUserId);
  const rep = await resolveRep(lineUserId);
  // sales_reps 有明確綁定時以它為準，否則看 line_users.rep_id
  const finalRep = rep.line_user_id === lineUserId
    ? rep
    : (user?.rep_id ? (await q1<SalesRep>('select * from sales_reps where id = $1', [user.rep_id])) ?? rep : rep);

  return {
    line_user_id: lineUserId,
    rep: finalRep,
    display_name: user?.display_name?.trim() || finalRep.name,
    picture_url: user?.picture_url ?? null,
  };
}

/** Demo Console 用：目前綁過的 LINE 使用者。 */
export async function listLineUsers(limit = 10): Promise<LineUser[]> {
  return q<LineUser>('select * from line_users order by last_seen_at desc limit $1', [limit]);
}
