import { q } from '@/lib/db/client';
import type { KnowledgeDoc } from '@/types/domain';

/**
 * 關鍵字檢索。MVP 不做向量庫（Brief 明確 out of scope），
 * 用 title/content/tags 的 ilike + 命中數排序就夠 Demo。
 */
export async function searchKnowledge(opts: {
  q: string; type?: string; industry?: string; product?: string; limit?: number;
}): Promise<KnowledgeDoc[]> {
  const terms = opts.q.split(/[\s,、，]+/).filter((t) => t.length >= 1).slice(0, 6);
  const params: unknown[] = [];
  const where: string[] = [];

  if (terms.length) {
    const ors = terms.map((t) => {
      params.push(`%${t}%`);
      const i = params.length;
      return `(title ilike $${i} or content ilike $${i} or array_to_string(tags, ' ') ilike $${i})`;
    });
    where.push(`(${ors.join(' or ')})`);
  }
  if (opts.type) { params.push(opts.type); where.push(`type = $${params.length}`); }
  if (opts.industry) { params.push(opts.industry); where.push(`(industry = $${params.length} or industry is null)`); }
  if (opts.product) { params.push(opts.product); where.push(`(product = $${params.length} or product is null)`); }

  // 命中詞數越多排越前面
  const rank = terms.length
    ? terms.map((t) => {
        params.push(`%${t}%`);
        const i = params.length;
        return `(case when title ilike $${i} then 2 when content ilike $${i} or array_to_string(tags, ' ') ilike $${i} then 1 else 0 end)`;
      }).join(' + ')
    : '0';

  params.push(Math.min(opts.limit ?? 5, 20));
  return q<KnowledgeDoc>(
    `select *, (${rank}) as score from knowledge_documents
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by score desc, id asc limit $${params.length}`,
    params,
  );
}
