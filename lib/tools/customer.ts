import { z } from 'zod';
import {
  countContacts, findAccountByName, getCustomer360, insertAccount, insertContact,
  nextAccountId, nextContactId, recordDemoEvent, searchAccounts, searchContacts,
} from '@/lib/db/repositories';
import { ToolError, defineTool } from './types';

export const searchCustomer = defineTool({
  name: 'search_customer',
  kind: 'read',
  description: '用關鍵字找客戶（Account）。使用者提到公司名但你不確定 account_id 時先用這支。',
  schema: z.object({
    q: z.string().describe('公司名關鍵字，可以是簡稱，例：台達、宏達'),
    industry: z.string().optional().describe('產業，例：電子製造'),
    tier: z.enum(['A', 'B', 'C']).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  async handler(input) {
    const accounts = await searchAccounts(input);
    return { accounts, count: accounts.length };
  },
});

export const getCustomer360Tool = defineTool({
  name: 'get_customer_360',
  kind: 'read',
  description:
    '一次取得客戶全貌：基本資料、聯絡人、商機、訂單、最近會議、AR。'
    + '使用者問「某某客戶最近怎麼樣」「幫我準備拜訪」時用這支，不要分開呼叫多支 read tool。',
  schema: z.object({
    account_id: z.string().describe('account id，例：acc_007。不知道就先用 search_customer'),
  }),
  async handler(input) {
    const data = await getCustomer360(input.account_id);
    if (!data) throw new ToolError(`查不到 account_id=${input.account_id}`, 404, 'NOT_FOUND');
    return data;
  },
});

export const searchContact = defineTool({
  name: 'search_contact',
  kind: 'read',
  description:
    '找聯絡人，或在建檔前判斷是否重複。match_score 由 email / 電話 / 姓名的確定性比對算出，'
    + '0.8 以上視為可能重複，必須在 Preview 提醒使用者。',
  schema: z.object({
    name: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    account_id: z.string().optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  async handler(input) {
    if (!input.name && !input.email && !input.phone && !input.account_id) {
      throw new ToolError('search_contact 至少需要 name / email / phone / account_id 其中一個');
    }
    const contacts = await searchContacts(input);
    return { contacts, count: contacts.length };
  },
});

/**
 * 建立客戶。名片上的公司不在清單裡時，Agent 可以直接開一家新的。
 *
 * 刻意做成獨立的 write tool（而不是偷偷在 create_contact 裡建）——
 * 開一個新客戶是有份量的動作，值得使用者自己點頭。
 */
export const createAccount = defineTool({
  name: 'create_account',
  kind: 'write',
  description:
    '在系統裡開一家新客戶。**只有在 search_customer 確認過真的沒有這家**、'
    + '而使用者又要把它建起來時才呼叫（例如名片上的公司不在清單裡）。'
    + 'industry 與 tier 讀不出來就留空，不要猜。只能由 /api/confirm 呼叫。',
  schema: z.object({
    name: z.string().min(1).describe('公司全名，照名片或使用者說的原樣'),
    industry: z.string().nullish(),
    tier: z.enum(['A', 'B', 'C']).nullish().describe('不確定就留空'),
  }),
  async handler(input, ctx) {
    const account = await createAccountRow(input.name, input.industry ?? null, input.tier ?? null, ctx.rep_id);
    const event = await recordDemoEvent({
      tool: 'create_account',
      target: `${account.id} ${account.name}`,
      source: ctx.source,
      payload: { account, preview_id: ctx.preview_id ?? null },
    });
    return { account, demo_event_id: event.id };
  },
});

/** 同名就沿用既有那家，不重複開檔。 */
async function createAccountRow(name: string, industry: string | null, tier: string | null, ownerId: string) {
  const existing = await findAccountByName(name);
  if (existing) return existing;
  return insertAccount({ id: await nextAccountId(), name: name.trim(), industry, tier, owner_id: ownerId });
}

export const createContact = defineTool({
  name: 'create_contact',
  kind: 'write',
  description:
    '建立聯絡人。只能由 /api/confirm 在使用者確認 Contact Preview 之後呼叫。'
    + '客戶已經在系統裡就傳 account_id；名片上的公司查不到、使用者同意開新客戶時，'
    + '改傳 new_account_name（一次確認同時開客戶與建聯絡人）。兩個都不給就不能建。',
  schema: z.object({
    account_id: z.string().nullish(),
    new_account_name: z.string().nullish().describe('查不到既有客戶時，要一併開的新客戶全名'),
    name: z.string().min(1),
    title: z.string().nullish(),
    email: z.string().nullish(),
    phone: z.string().nullish(),
    source: z.string().nullish().describe('來源，例：business_card'),
  }),
  async handler(input, ctx) {
    // 新客戶與聯絡人在同一次 confirm 裡落地，兩筆各自留 demo_event
    let accountId: string | null = input.account_id ?? null;
    let createdAccount = null;
    if (!accountId) {
      const name = input.new_account_name?.trim();
      if (!name) throw new ToolError('要建在哪一家客戶底下？請選既有客戶或給新客戶名稱', 400, 'INVALID_INPUT');
      createdAccount = await createAccountRow(name, null, null, ctx.rep_id);
      accountId = createdAccount.id;
      await recordDemoEvent({
        tool: 'create_account',
        target: `${createdAccount.id} ${createdAccount.name}`,
        source: ctx.source,
        payload: { account: createdAccount, preview_id: ctx.preview_id ?? null },
      });
    }

    const id = await nextContactId();
    const contact = await insertContact({
      id,
      account_id: accountId!,
      name: input.name,
      title: input.title ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      source: input.source ?? 'business_card',
    });
    const contactCount = await countContacts(accountId!);
    const event = await recordDemoEvent({
      tool: 'create_contact',
      target: `${contact.id} ${contact.name} / ${contact.account_id}`,
      source: ctx.source,
      payload: { contact, new_account: createdAccount, preview_id: ctx.preview_id ?? null },
    });
    return {
      contact,
      new_account: createdAccount,
      demo_event_id: event.id,
      account_contact_count: contactCount,
    };
  },
});
