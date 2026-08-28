import { q, q1 } from '@/lib/db/client';
import type { Account, Contact, Customer360, Meeting, Opportunity, Order, SalesRep } from '@/types/domain';

export async function getAccount(id: string): Promise<Account | null> {
  return q1<Account>('select * from accounts where id = $1', [id]);
}

/** acc_009、acc_010…… 依現有最大號往下接。 */
export async function nextAccountId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^acc_', ''), '')) as max from accounts where id ~ '^acc_[0-9]+$'`,
  );
  return `acc_${String(Number(r?.max ?? 0) + 1).padStart(3, '0')}`;
}

export async function insertAccount(a: {
  id: string; name: string; industry: string | null; tier: string | null; owner_id: string | null;
}): Promise<Account> {
  const rows = await q<Account>(
    `insert into accounts (id, name, industry, tier, owner_id, revenue_ytd, ar_balance, ar_overdue_days)
     values ($1,$2,$3,$4,$5,0,0,0) returning *`,
    [a.id, a.name, a.industry, a.tier, a.owner_id],
  );
  return rows[0];
}

/** 同名客戶已經存在就回它 —— 建立前先擋一次，避免重複開檔。 */
export async function findAccountByName(name: string): Promise<Account | null> {
  return q1<Account>('select * from accounts where lower(name) = lower($1) limit 1', [name.trim()]);
}

export async function searchAccounts(opts: {
  q?: string; industry?: string; tier?: string; limit?: number;
}): Promise<Account[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.q) { params.push(`%${opts.q}%`); where.push(`name ilike $${params.length}`); }
  if (opts.industry) { params.push(opts.industry); where.push(`industry = $${params.length}`); }
  if (opts.tier) { params.push(opts.tier); where.push(`tier = $${params.length}`); }
  params.push(Math.min(opts.limit ?? 10, 50));
  return q<Account>(
    `select * from accounts ${where.length ? `where ${where.join(' and ')}` : ''}
     order by revenue_ytd desc limit $${params.length}`,
    params,
  );
}

/**
 * Customer 360 的唯一資料來源。
 * get_customer_360 tool 與 GET /api/customer/:id 都走這裡，避免兩套邏輯。
 */
export async function getCustomer360(accountId: string): Promise<Customer360 | null> {
  const account = await getAccount(accountId);
  if (!account) return null;

  const [owner, contacts, opportunities, orders, meetings] = await Promise.all([
    account.owner_id ? q1<SalesRep>('select * from sales_reps where id = $1', [account.owner_id]) : Promise.resolve(null),
    q<Contact>('select * from contacts where account_id = $1 order by created_at asc, id asc', [accountId]),
    q<Opportunity>('select * from opportunities where account_id = $1 order by amount desc', [accountId]),
    q<Order>('select * from orders where account_id = $1 order by delivery_date desc', [accountId]),
    q<Meeting>(
      `select id, account_id, date, summary, transcript, action_items, title, start_time, duration_min, attendees, status
       from meetings where account_id = $1 order by date desc, start_time desc`,
      [accountId],
    ),
  ]);

  const openStages = ['QUALIFY', 'PROPOSAL', 'NEGOTIATION', 'CLOSING'];
  return {
    account,
    owner,
    contacts,
    opportunities,
    orders,
    meetings,
    ar: {
      balance: account.ar_balance,
      overdue_days: account.ar_overdue_days,
      overdue_amount: account.ar_overdue_days > 0 ? account.ar_balance : 0,
    },
    pipeline_total: opportunities
      .filter((o) => openStages.includes(o.stage))
      .reduce((s, o) => s + o.amount, 0),
  };
}

/** LINE user id → sales rep。找不到就退回 DEMO_REP_ID，Demo 期間任何人加好友都能用。 */
export async function resolveRep(lineUserId: string | null | undefined): Promise<SalesRep> {
  if (lineUserId) {
    const byLine = await q1<SalesRep>('select * from sales_reps where line_user_id = $1', [lineUserId]);
    if (byLine) return byLine;
  }
  const fallbackId = process.env.DEMO_REP_ID ?? 'rep_001';
  const rep = await q1<SalesRep>('select * from sales_reps where id = $1', [fallbackId]);
  if (rep) return rep;
  const any = await q1<SalesRep>('select * from sales_reps order by id limit 1');
  if (!any) throw new Error('sales_reps 是空的，請先跑 npm run db:seed');
  return any;
}
