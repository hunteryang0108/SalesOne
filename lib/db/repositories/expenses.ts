import { q, q1 } from '@/lib/db/client';
import type { Expense, ExpenseStatus } from '@/types/domain';

export type ExpenseRow = Expense & {
  account_name: string | null;
  contact_name: string | null;
};

const SELECT = `select e.*, a.name as account_name, c.name as contact_name
  from expenses e
  left join accounts a on a.id = e.account_id
  left join contacts c on c.id = e.contact_id`;

export async function getExpense(id: string): Promise<ExpenseRow | null> {
  return q1<ExpenseRow>(`${SELECT} where e.id = $1`, [id]);
}

export async function getExpensesByStatus(status: ExpenseStatus): Promise<ExpenseRow[]> {
  return q<ExpenseRow>(`${SELECT} where e.status = $1 order by e.date desc`, [status]);
}

export async function nextExpenseId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^exp_', ''), '')) as max from expenses where id ~ '^exp_[0-9]+$'`,
  );
  return `exp_${String(Number(r?.max ?? 200) + 1).padStart(3, '0')}`;
}

export async function insertExpense(e: {
  id: string; date: string; merchant: string; amount: number; category: string;
  account_id: string | null; contact_id: string | null; receipt_url: string | null;
  note?: string | null; inference_basis?: string | null;
  invoice_no?: string | null; invoice_period?: string | null;
  buyer_tax_id?: string | null; seller_tax_id?: string | null;
}): Promise<ExpenseRow> {
  await q(
    `insert into expenses (id, date, merchant, amount, category, account_id, contact_id, status, receipt_url,
                           note, inference_basis, invoice_no, invoice_period, buyer_tax_id, seller_tax_id)
     values ($1,$2,$3,$4,$5,$6,$7,'DRAFT',$8,$9,$10,$11,$12,$13,$14)`,
    [e.id, e.date, e.merchant, e.amount, e.category, e.account_id, e.contact_id, e.receipt_url,
     e.note ?? null, e.inference_basis ?? null,
     e.invoice_no ?? null, e.invoice_period ?? null, e.buyer_tax_id ?? null, e.seller_tax_id ?? null],
  );
  return (await getExpense(e.id))!;
}

/** 刪除草稿。只有 DRAFT 刪得掉，送出之後一律不能刪。 */
export async function deleteDraftExpense(id: string): Promise<ExpenseRow | null> {
  const existing = await getExpense(id);
  if (!existing || existing.status !== 'DRAFT') return null;
  await q(`delete from previews where payload->>'expense_id' = $1`, [id]);
  await q(`delete from expenses where id = $1 and status = 'DRAFT'`, [id]);
  return existing;
}

/** 「存為 Draft」：只改草稿欄位，不改狀態，也不算一次業務寫入。 */
export async function updateExpenseDraft(id: string, patch: {
  merchant?: string; date?: string; amount?: number; category?: string;
  account_id?: string | null; contact_id?: string | null; note?: string | null;
  invoice_no?: string | null; invoice_period?: string | null;
  buyer_tax_id?: string | null; seller_tax_id?: string | null;
}): Promise<ExpenseRow | null> {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (entries.length) {
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`);
    await q(`update expenses set ${sets.join(', ')} where id = $1 and status = 'DRAFT'`, [id, ...entries.map(([, v]) => v)]);
  }
  return getExpense(id);
}

export async function setExpenseStatus(id: string, status: ExpenseStatus): Promise<ExpenseRow | null> {
  // 提交時記下時間點，審批流程區塊才有「提交時間」可以顯示
  await q(
    `update expenses set status = $2,
       submitted_at = case when $2 = 'SUBMITTED' then coalesce(submitted_at, now()) else submitted_at end
     where id = $1`,
    [id, status],
  );
  return getExpense(id);
}

/** 有費用的月份，新到舊。用來做費用頁的月份切換。 */
export async function getExpenseMonths(): Promise<string[]> {
  const rows = await q<{ month: string }>(
    `select to_char(date, 'YYYY-MM') as month from expenses group by 1 order by 1 desc`,
  );
  return rows.map((r) => r.month);
}

export async function getExpensesByMonth(month: string): Promise<ExpenseRow[]> {
  return q<ExpenseRow>(
    `${SELECT} where to_char(e.date, 'YYYY-MM') = $1 order by e.date desc, e.id desc`,
    [month],
  );
}

/** 所有草稿，不分月份 —— 草稿是「還沒處理完的事」，不該被月份切開。 */
export async function getAllDrafts(): Promise<ExpenseDocument[]> {
  return decorate(await q<ExpenseRow>(`${SELECT} where e.status = 'DRAFT' order by e.date desc, e.id desc`));
}

export interface ExpenseSummary {
  month: string;
  total: { count: number; amount: number };
  by_status: Record<ExpenseStatus, { count: number; amount: number }>;
  by_category: Array<{ category: string; count: number; amount: number }>;
}

const EMPTY_BUCKET = { count: 0, amount: 0 };

/** 單月統計。狀態與類別的分佈都在這裡算完，畫面不做加總。 */
export function summarise(month: string, rows: ExpenseRow[]): ExpenseSummary {
  const by_status = {
    DRAFT: { ...EMPTY_BUCKET },
    SUBMITTED: { ...EMPTY_BUCKET },
    APPROVED: { ...EMPTY_BUCKET },
    REJECTED: { ...EMPTY_BUCKET },
  } as Record<ExpenseStatus, { count: number; amount: number }>;

  const categories = new Map<string, { count: number; amount: number }>();

  for (const e of rows) {
    const bucket = by_status[e.status];
    if (bucket) { bucket.count += 1; bucket.amount += e.amount; }
    const c = categories.get(e.category) ?? { count: 0, amount: 0 };
    c.count += 1; c.amount += e.amount;
    categories.set(e.category, c);
  }

  return {
    month,
    total: { count: rows.length, amount: rows.reduce((s, e) => s + e.amount, 0) },
    by_status,
    by_category: [...categories.entries()]
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.amount - a.amount),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 報銷單的完整性判定
//
// 這一段刻意寫死成規則，不讓模型自己認定「資料齊不齊」——
// 否則同一張單問兩次會得到不同答案。
//
// 只認三個欄位：沒有它們這張單根本不成立，所以缺了就提交不了。
// 發票號碼、統編、招待客戶缺了照樣送得出去 —— 那是審批流程要不要退件的判斷，不是我們的。
// ─────────────────────────────────────────────────────────────────────────────

export interface MissingField {
  field: string;
  label: string;
}

/** 缺任何一個就送不出去。順序跟明細頁的欄位順序一致。 */
export function missingFieldsOf(e: ExpenseRow): MissingField[] {
  const missing: MissingField[] = [];

  if (!e.merchant || e.merchant === '未填寫') missing.push({ field: 'merchant', label: '賣方名稱' });
  if (!e.date) missing.push({ field: 'date', label: '開立日期' });
  if (!e.amount || e.amount <= 0) missing.push({ field: 'amount', label: '總金額' });

  return missing;
}

export interface ExpenseDocument extends ExpenseRow {
  missing_fields: MissingField[];
  is_complete: boolean;
}

function decorate(rows: ExpenseRow[]): ExpenseDocument[] {
  return rows.map((e) => {
    const missing = missingFieldsOf(e);
    return { ...e, missing_fields: missing, is_complete: missing.length === 0 };
  });
}

export interface DocumentQuery {
  status?: ExpenseStatus;
  month?: string;
  account_id?: string;
  /** 只回資料不齊的（草稿才有意義）。 */
  incomplete_only?: boolean;
  limit?: number;
}

export interface DocumentQueryResult {
  documents: ExpenseDocument[];
  summary: {
    count: number;
    amount: number;
    by_status: Record<string, { count: number; amount: number }>;
    incomplete_count: number;
  };
}

/** 報銷單查詢。所有狀態相關的問題都走這裡，不要再開第二支查詢 tool。 */
export async function queryExpenseDocuments(opts: DocumentQuery): Promise<DocumentQueryResult> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.status) { params.push(opts.status); where.push(`e.status = $${params.length}`); }
  if (opts.month) { params.push(opts.month); where.push(`to_char(e.date, 'YYYY-MM') = $${params.length}`); }
  if (opts.account_id) { params.push(opts.account_id); where.push(`e.account_id = $${params.length}`); }

  params.push(Math.min(opts.limit ?? 50, 200));
  const rows = await q<ExpenseRow>(
    `${SELECT} ${where.length ? `where ${where.join(' and ')}` : ''}
     order by (case when e.status = 'DRAFT' then 0 when e.status = 'SUBMITTED' then 1 else 2 end),
              e.date desc, e.id desc
     limit $${params.length}`,
    params,
  );

  const all = decorate(rows);
  const documents = opts.incomplete_only ? all.filter((d) => !d.is_complete) : all;

  const by_status: Record<string, { count: number; amount: number }> = {};
  for (const d of documents) {
    const b = by_status[d.status] ?? { count: 0, amount: 0 };
    b.count += 1; b.amount += d.amount;
    by_status[d.status] = b;
  }

  return {
    documents,
    summary: {
      count: documents.length,
      amount: documents.reduce((s, d) => s + d.amount, 0),
      by_status,
      incomplete_count: documents.filter((d) => !d.is_complete).length,
    },
  };
}

/** 依 id 取一批報銷單（批次提交審核用）。 */
export async function getExpensesByIds(ids: string[]): Promise<ExpenseDocument[]> {
  if (!ids.length) return [];
  const rows = await q<ExpenseRow>(`${SELECT} where e.id = any($1) order by e.date desc`, [ids]);
  return decorate(rows);
}
