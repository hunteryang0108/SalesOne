/**
 * 銷售成功案例的檢索。
 *
 * 關鍵字比對，跟 knowledge_documents 同一套（ilike + 命中詞數排序），MVP 不做向量庫。
 * 差別在**回傳的是結構化欄位**：客戶名、日期、負責業務、金額都各自一欄，
 * 這樣話術才引用得到出處，不必讓模型從一段敘述裡挖數字。
 */
import { q, q1 } from '@/lib/db/client';
import type { SalesCase } from '@/types/domain';

export interface SalesCaseQuery {
  q?: string;
  objection_type?: string;
  customer_type?: string;
  limit?: number;
}

/** 使用者打的字切成詞。中文沒有詞界，所以不做斷詞，整串也留著比。 */
function terms(input: string): string[] {
  return input.split(/[\s,、，。？?！!：:]+/).filter((t) => t.length >= 1).slice(0, 8);
}

/**
 * 命中有兩個方向，兩個都要算：
 *
 *  1. **keyword 出現在使用者那句話裡**（反向包含）。中文沒有空白，
 *     「以前客戶嫌我們比競品貴」整句拿去 ilike 什麼都比不到，
 *     但反過來問「這句話裡有沒有出現『貴』」就一定中。這是主力。
 *  2. 使用者切出來的詞出現在案例文字裡。模型有好好挑關鍵詞時走這條。
 */
export async function searchSalesCases(opts: SalesCaseQuery): Promise<SalesCase[]> {
  const raw = (opts.q ?? '').trim();
  const words = terms(raw);
  const params: unknown[] = [];
  const where: string[] = [];

  // $1 固定是使用者原句，反向包含與加權都用它
  params.push(raw);
  const qi = params.length;
  const contained = `(select count(*) from unnest(keywords) k where k <> '' and $${qi} ilike '%' || k || '%')`;

  if (raw) {
    const ors = words.map((t) => {
      params.push(`%${t}%`);
      const i = params.length;
      return `(objection_detail ilike $${i} or approach ilike $${i} or outcome ilike $${i}`
        + ` or customer_name ilike $${i} or array_to_string(keywords, ' ') ilike $${i})`;
    });
    where.push(`(${contained} > 0${ors.length ? ` or ${ors.join(' or ')}` : ''})`);
  }
  if (opts.objection_type) { params.push(opts.objection_type); where.push(`objection_type = $${params.length}`); }
  if (opts.customer_type) { params.push(opts.customer_type); where.push(`customer_type = $${params.length}`); }

  // keywords 命中權重最高 —— 那是刻意為了「業務實際會打的字」建的索引詞
  const termRank = words.length
    ? words.map((t) => {
        params.push(`%${t}%`);
        const i = params.length;
        return `(case when array_to_string(keywords, ' ') ilike $${i} then 3`
          + ` when objection_detail ilike $${i} then 2`
          + ` when approach ilike $${i} or outcome ilike $${i} or customer_name ilike $${i} then 1`
          + ` else 0 end)`;
      }).join(' + ')
    : '0';
  const rank = raw ? `3 * ${contained} + ${termRank}` : '0';

  params.push(Math.min(opts.limit ?? 5, 20));
  return q<SalesCase>(
    `select *, (${rank}) as score from sales_cases
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by score desc, date desc limit $${params.length}`,
    params,
  );
}

/** 依 id 取一批。話術生成只吃這裡拿到的內容。 */
export async function getSalesCasesByIds(ids: string[]): Promise<SalesCase[]> {
  if (!ids.length) return [];
  return q<SalesCase>('select * from sales_cases where id = any($1) order by date desc', [ids]);
}

export async function getSalesCase(id: string): Promise<SalesCase | null> {
  return q1<SalesCase>('select * from sales_cases where id = $1', [id]);
}
