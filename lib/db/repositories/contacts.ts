import { q, q1 } from '@/lib/db/client';
import type { Contact } from '@/types/domain';

export type ContactMatch = Contact & { account_name: string; match_score: number };

export async function getContact(id: string): Promise<Contact | null> {
  return q1<Contact>('select * from contacts where id = $1', [id]);
}

/**
 * 判重與查找。match_score 只由確定性規則算出（email/phone 完全相同、姓名相同等），
 * 不是模型給的分數。
 */
export async function searchContacts(opts: {
  name?: string; email?: string; phone?: string; account_id?: string; limit?: number;
}): Promise<ContactMatch[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const or: string[] = [];

  if (opts.account_id) { params.push(opts.account_id); where.push(`c.account_id = $${params.length}`); }
  if (opts.name) { params.push(`%${opts.name}%`); or.push(`c.name ilike $${params.length}`); }
  if (opts.email) { params.push(opts.email); or.push(`lower(c.email) = lower($${params.length})`); }
  if (opts.phone) { params.push(normalizePhone(opts.phone)); or.push(`regexp_replace(coalesce(c.phone,''), '[^0-9]', '', 'g') = $${params.length}`); }
  if (or.length) where.push(`(${or.join(' or ')})`);

  params.push(Math.min(opts.limit ?? 10, 50));
  const rows = await q<Contact & { account_name: string }>(
    `select c.*, a.name as account_name
     from contacts c join accounts a on a.id = c.account_id
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by c.created_at desc limit $${params.length}`,
    params,
  );

  return rows.map((r) => ({ ...r, match_score: score(r, opts) }));
}

function normalizePhone(p: string): string {
  return p.replace(/[^0-9]/g, '');
}

/** 確定性判重分數：email/phone 完全相同最高，其次同姓名同公司。 */
function score(c: Contact, opts: { name?: string; email?: string; phone?: string }): number {
  let s = 0;
  if (opts.email && c.email && c.email.toLowerCase() === opts.email.toLowerCase()) s = Math.max(s, 0.95);
  if (opts.phone && c.phone && normalizePhone(c.phone) === normalizePhone(opts.phone)) s = Math.max(s, 0.9);
  if (opts.name && c.name === opts.name) s = Math.max(s, 0.82);
  else if (opts.name && c.name.includes(opts.name)) s = Math.max(s, 0.6);
  return Number(s.toFixed(2));
}

export async function countContacts(accountId: string): Promise<number> {
  const r = await q1<{ n: string }>('select count(*)::text as n from contacts where account_id = $1', [accountId]);
  return Number(r?.n ?? 0);
}

/** 下一個 con_xxx 序號。Demo 要看得到 con_042 這種可讀 id。 */
export async function nextContactId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^con_', ''), '')) as max from contacts where id ~ '^con_[0-9]+$'`,
  );
  const next = Math.max(41, Number(r?.max ?? 0)) + 1;
  return `con_${String(next).padStart(3, '0')}`;
}

export async function insertContact(c: {
  id: string; account_id: string; name: string; title: string | null;
  email: string | null; phone: string | null; source: string | null; role_note?: string | null;
}): Promise<Contact> {
  const rows = await q<Contact>(
    `insert into contacts (id, account_id, name, title, email, phone, source, role_note)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
    [c.id, c.account_id, c.name, c.title, c.email, c.phone, c.source, c.role_note ?? null],
  );
  return rows[0];
}

export async function updateContact(id: string, patch: Partial<Pick<Contact, 'name' | 'title' | 'email' | 'phone' | 'source'>>): Promise<Contact | null> {
  const fields = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (!fields.length) return getContact(id);
  const sets = fields.map(([k], i) => `${k} = $${i + 2}`);
  const rows = await q<Contact>(
    `update contacts set ${sets.join(', ')} where id = $1 returning *`,
    [id, ...fields.map(([, v]) => v)],
  );
  return rows[0] ?? null;
}
