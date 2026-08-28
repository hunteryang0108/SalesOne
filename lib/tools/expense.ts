import { z } from 'zod';
import {
  getExpense, getExpensesByIds, insertExpense, linkToSchedule, missingFieldsOf, nextExpenseId,
  queryExpenseDocuments, recordDemoEvent, setExpenseStatus, updateExpenseDraft,
} from '@/lib/db/repositories';
import { mediaUrl } from '@/lib/storage';
import { today } from '@/lib/time';
import { ToolError, defineTool } from './types';

/** 接受完整網址、應用內路徑，或裸的 media key。 */
function normalizeReceiptUrl(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  if (/^https?:\/\//.test(v) || v.startsWith('/')) return v;
  return mediaUrl(v);
}

export const createExpense = defineTool({
  name: 'create_expense',
  kind: 'write',
  description:
    '從報銷憑證建立報銷單草稿。'
    + '欄位讀不齊也照樣建立 —— 缺的部分使用者會在草稿裡自己補，不要為了湊齊而猜。'
    + '只在圖片完全不是消費憑證時才不要呼叫。',
  schema: z.object({
    // 欄位讀不齊也照建，缺的讓使用者在 Draft 自己補 —— 不要因為讀不到金額就卡住
    date: z.string().nullish().describe('YYYY-MM-DD，讀不到就留空'),
    merchant: z.string().nullish().describe('店家名稱，讀不到就留空'),
    amount: z.number().int().min(0).nullish().describe('TWD 整數，讀不到就填 0'),
    category: z.enum(['MEAL', 'TRANSPORT', 'GIFT', 'OTHER']).nullish(),
    account_id: z.string().nullish(),
    contact_id: z.string().nullish(),
    receipt_url: z.string().nullish().describe('原樣使用 read_receipt 回傳的 receipt_url'),
    note: z.string().nullish(),
    inference_basis: z.string().nullish(),
    invoice_no: z.string().nullish(),
    invoice_period: z.string().nullish(),
    buyer_tax_id: z.string().nullish(),
    seller_tax_id: z.string().nullish(),
  }),
  async handler(input, ctx) {
    const id = await nextExpenseId();
    const expense = await insertExpense({
      id,
      // 讀不到的欄位給安全的預設值，讓使用者在草稿裡自己補
      date: input.date || today(),
      merchant: input.merchant || '未填寫',
      amount: input.amount ?? 0,
      category: input.category ?? 'OTHER',
      account_id: input.account_id ?? null,
      contact_id: input.contact_id ?? null,
      // 模型偶爾會把 media_key 當網址傳過來，這裡補正成真的能開的路徑
      receipt_url: normalizeReceiptUrl(input.receipt_url),
      note: input.note ?? null,
      inference_basis: input.inference_basis ?? 'none',
      invoice_no: input.invoice_no ?? null,
      invoice_period: input.invoice_period ?? null,
      buyer_tax_id: input.buyer_tax_id ?? null,
      seller_tax_id: input.seller_tax_id ?? null,
    });
    // 掛回當天同一個客戶的那場拜訪。日程頁不提供建立入口，關聯一律反向回填。
    const schedule = await linkToSchedule({
      owner_id: ctx.rep_id,
      account_id: expense.account_id,
      date: expense.date,
      expense_id: expense.id,
    });

    const event = await recordDemoEvent({
      tool: 'create_expense',
      target: `${expense.id} NT$${expense.amount.toLocaleString('en-US')} DRAFT`,
      source: ctx.source,
      payload: { expense, schedule_id: schedule?.id ?? null, preview_id: ctx.preview_id ?? null },
    });
    return { expense, linked_schedule: schedule, demo_event_id: event.id };
  },
});

/**
 * SPEC.md §1 的第一版清單沒有這支，但完成標準要求 Expense 至少支援 DRAFT / SUBMITTED，
 * 所以 DRAFT → SUBMITTED 也是一次正式 Write，一樣走 Preview → Confirm。
 */
export const submitExpense = defineTool({
  name: 'submit_expense',
  kind: 'write',
  description:
    '把報銷單草稿送出審批流程（DRAFT → SUBMITTED）。'
    + '賣方名稱、開立日期、總金額缺任何一個都送不出去，要先補齊。只能由 /api/confirm 呼叫。',
  schema: z.object({
    expense_id: z.string(),
    merchant: z.string().optional(),
    date: z.string().optional(),
    amount: z.number().int().positive().optional(),
    category: z.enum(['MEAL', 'TRANSPORT', 'GIFT', 'OTHER']).optional(),
    account_id: z.string().nullish(),
    contact_id: z.string().nullish(),
    note: z.string().nullish(),
    invoice_no: z.string().nullish(),
    invoice_period: z.string().nullish(),
    buyer_tax_id: z.string().nullish(),
    seller_tax_id: z.string().nullish(),
  }),
  async handler(input, ctx) {
    const existing = await getExpense(input.expense_id);
    if (!existing) throw new ToolError(`查不到 expense_id=${input.expense_id}`, 404, 'NOT_FOUND');
    if (existing.status !== 'DRAFT') {
      throw new ToolError(`${input.expense_id} 目前是 ${existing.status}，只有草稿可以提交審核`, 409, 'BAD_STATE');
    }

    const { expense_id: _id, ...patch } = input;
    // 先用「既有值 + 這次要改的」算完整性，不齊就整個擋下來，不留半套寫入
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const missing = missingFieldsOf({ ...existing, ...clean });
    if (missing.length) {
      throw new ToolError(
        `補齊${missing.map((m) => m.label).join('、')}才能提交審核`,
        409, 'INCOMPLETE',
      );
    }

    await updateExpenseDraft(input.expense_id, patch);
    const expense = await setExpenseStatus(input.expense_id, 'SUBMITTED');

    const event = await recordDemoEvent({
      tool: 'submit_expense',
      target: `${expense!.id} NT$${expense!.amount.toLocaleString('en-US')} SUBMITTED`,
      source: ctx.source,
      payload: { expense, preview_id: ctx.preview_id ?? null },
    });
    return { expense, demo_event_id: event.id };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 報銷單的查詢與流程操作
// ─────────────────────────────────────────────────────────────────────────────

const MONTH = z.string().regex(/^\d{4}-\d{2}$/, '月份格式是 YYYY-MM');

export const getExpenseDocuments = defineTool({
  name: 'get_expense_documents',
  kind: 'read',
  description:
    '查報銷單。所有跟報銷有關的問題都用這一支：這個月花多少、有哪些還沒送、審核到哪了、'
    + '哪些被退回、哪些資料不齊、某個客戶的招待費用多少。'
    + 'status：DRAFT 草稿（還沒送出審批流程）、SUBMITTED 審核中、APPROVED 已核准、REJECTED 已退回。'
    + 'incomplete_only=true 只回資料不齊的。「不齊」只看賣方名稱、開立日期、總金額這三個 —— '
    + '由系統依固定規則判定，不要自己認定，也不要把發票號碼或統編算進去。'
    + '回傳的 missing_fields 就是缺的欄位，可以直接唸給使用者聽。',
  schema: z.object({
    status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']).nullish(),
    month: MONTH.nullish().describe('YYYY-MM，不給就是全部月份'),
    account_id: z.string().nullish().describe('只看某個客戶的招待費用'),
    incomplete_only: z.boolean().nullish(),
    limit: z.number().int().min(1).max(100).nullish(),
  }),
  async handler(input) {
    return queryExpenseDocuments({
      status: input.status ?? undefined,
      month: input.month ?? undefined,
      account_id: input.account_id ?? undefined,
      incomplete_only: input.incomplete_only ?? undefined,
      limit: input.limit ?? undefined,
    });
  },
});

export const updateExpenseDocument = defineTool({
  name: 'update_expense_document',
  kind: 'write',
  description:
    '修改一張報銷單草稿的欄位（補客戶、改金額、填發票號碼等）。只有草稿改得動，送出審批流程之後不行。'
    + '使用者說「那筆補上宏達電子」「金額改成 3850」時用這支。只能由 /api/confirm 呼叫。',
  schema: z.object({
    expense_id: z.string(),
    merchant: z.string().nullish(),
    date: z.string().nullish(),
    amount: z.number().int().min(0).nullish(),
    category: z.enum(['MEAL', 'TRANSPORT', 'GIFT', 'OTHER']).nullish(),
    account_id: z.string().nullish(),
    contact_id: z.string().nullish(),
    note: z.string().nullish(),
    invoice_no: z.string().nullish(),
    invoice_period: z.string().nullish(),
    buyer_tax_id: z.string().nullish(),
    seller_tax_id: z.string().nullish(),
  }),
  async handler(input, ctx) {
    const existing = await getExpense(input.expense_id);
    if (!existing) throw new ToolError(`查不到報銷單 ${input.expense_id}`, 404, 'NOT_FOUND');
    if (existing.status !== 'DRAFT') {
      throw new ToolError(`${input.expense_id} 目前是 ${existing.status}，只有草稿改得動`, 409, 'BAD_STATE');
    }

    const { expense_id: _id, ...patch } = input;
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== null));
    const expense = await updateExpenseDraft(input.expense_id, clean);

    const event = await recordDemoEvent({
      tool: 'update_expense_document',
      target: `${expense!.id} ${Object.keys(clean).join(', ')}`,
      source: ctx.source,
      payload: { expense, changed: clean, preview_id: ctx.preview_id ?? null },
    });
    return { expense, changed: Object.keys(clean), demo_event_id: event.id };
  },
});

export const submitExpenseDocuments = defineTool({
  name: 'submit_expense_documents',
  kind: 'write',
  description:
    '把一批報銷單草稿送出審批流程。使用者說「把這個月的草稿都送出去」時用這支。'
    + '**一定要先呼叫 get_expense_documents 查出要送哪幾張，再把 id 明確列進來** —— 不要憑印象填 id。'
    + '賣方名稱、開立日期、總金額有缺的會被自動跳過（回傳的 skipped 會說是哪幾張、缺什麼），'
    + '要在回覆裡告訴使用者那幾張要先補齊。只能由 /api/confirm 呼叫。',
  schema: z.object({
    expense_ids: z.array(z.string()).min(1).describe('要提交審核的報銷單 id，來自 get_expense_documents'),
  }),
  async handler(input, ctx) {
    const docs = await getExpensesByIds(input.expense_ids);
    const drafts = docs.filter((d) => d.status === 'DRAFT');
    if (!drafts.length) {
      throw new ToolError('這些報銷單裡沒有草稿，可能已經送出審批流程了', 409, 'BAD_STATE');
    }

    // 必填欄位有缺的不送，連同已經不是草稿的一起列進 skipped
    const skipped = [
      ...docs.filter((d) => d.status !== 'DRAFT')
        .map((d) => ({ id: d.id, merchant: d.merchant, reason: `已經是 ${d.status}` })),
      ...drafts.filter((d) => !d.is_complete)
        .map((d) => ({ id: d.id, merchant: d.merchant, reason: `還缺 ${d.missing_fields.map((m) => m.label).join('、')}` })),
    ];

    const ready = drafts.filter((d) => d.is_complete);
    if (!ready.length) {
      throw new ToolError(
        `這 ${drafts.length} 張都還沒補齊賣方名稱／開立日期／總金額，補完才能提交審核`,
        409, 'INCOMPLETE',
      );
    }

    const submitted = [];
    for (const d of ready) {
      const e = await setExpenseStatus(d.id, 'SUBMITTED');
      if (e) submitted.push(e);
    }

    const total = submitted.reduce((s, e) => s + e.amount, 0);
    const event = await recordDemoEvent({
      tool: 'submit_expense_documents',
      target: `${submitted.length} 張 · NT$${total.toLocaleString('en-US')}`,
      source: ctx.source,
      payload: {
        expense_ids: submitted.map((e) => e.id),
        skipped: skipped.map((s) => s.id),
        preview_id: ctx.preview_id ?? null,
      },
    });

    return {
      submitted,
      count: submitted.length,
      total,
      skipped,
      demo_event_id: event.id,
    };
  },
});
