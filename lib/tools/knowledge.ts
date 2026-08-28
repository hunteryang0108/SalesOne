import { z } from 'zod';
import { searchKnowledge } from '@/lib/db/repositories';
import { defineTool } from './types';

export const searchKnowledgeTool = defineTool({
  name: 'search_knowledge',
  kind: 'read',
  description:
    '查企業知識庫：導入案例、產品規格、FAQ、Battle Card。'
    + '使用者要話術、案例、競品比較、異議處理時用這支，回答只能引用查到的內容。',
  schema: z.object({
    q: z.string().describe('關鍵字，例：競品 A 維護成本、三年 TCO、AGV 改造'),
    type: z.enum(['CASE', 'PRODUCT', 'FAQ', 'BATTLE_CARD']).optional(),
    industry: z.string().optional(),
    product: z.string().optional(),
    limit: z.number().int().min(1).max(10).optional(),
  }),
  async handler(input) {
    const docs = await searchKnowledge(input);
    return { documents: docs, count: docs.length };
  },
});
