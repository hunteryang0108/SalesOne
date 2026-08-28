/**
 * Seed：把 Mock 企業世界寫進 DB。
 * Scenario 只在基礎資料上做「有限度的變形」，不另外維護五份資料。
 */
import type { Queryable } from '@/lib/db/client';
import { getDb } from '@/lib/db/client';
import {
  DEMO_DATE, SCENARIOS, accounts, contacts, expenses, meetings, opportunities, orders,
  salesReps, schedules, tasks,
  type ScenarioKey,
} from './data';
import { PRIMARY_CALENDAR_ID } from '@/lib/db/repositories';
import { knowledgeDocuments } from './knowledge';
import { salesCases } from './sales-cases';

/** seed 會整段重建的表，順序 = 刪除順序（子表先刪）。 */
export const SEEDED_TABLES = [
  'demo_events', 'previews', 'conversation_messages', 'jobs', 'line_users',
  'tasks', 'schedules', 'expenses', 'meetings', 'orders', 'opportunities', 'contacts',
  'knowledge_documents', 'sales_cases', 'accounts', 'sales_reps', 'demo_scenarios',
] as const;

type Data = {
  accounts: typeof accounts;
  contacts: typeof contacts;
  opportunities: typeof opportunities;
  orders: typeof orders;
  meetings: typeof meetings;
  schedules: typeof schedules;
  expenses: typeof expenses;
  tasks: typeof tasks;
};

function clone(): Data {
  return structuredClone({ accounts, contacts, opportunities, orders, meetings, schedules, expenses, tasks });
}

/** Scenario 變形。基準是 normal_day，其餘只改「讓那個情境成立」的最小欄位。 */
function applyScenario(d: Data, scenario: ScenarioKey): Data {
  const opp = (id: string) => d.opportunities.find((o) => o.id === id)!;
  const ord = (no: string) => d.orders.find((o) => o.order_no === no)!;
  const acc = (id: string) => d.accounts.find((a) => a.id === id)!;

  switch (scenario) {
    case 'high_risk_pipeline':
      // 一半以上的 pipeline 亮紅燈：機率下修、競品進場。
      opp('opp_002').risk = 'HIGH'; opp('opp_002').probability = 45; opp('opp_002').competitor = '競品 C';
      opp('opp_006').risk = 'HIGH'; opp('opp_006').probability = 40;
      opp('opp_003').risk = 'HIGH';
      opp('opp_015').probability = 40;
      break;
    case 'delayed_order':
      // Hero Flow A 的訂單延遲：交期已過、出貨停在 40%。
      ord('SO-2026080018').status = 'DELAYED';
      ord('SO-2026080018').shipped_percentage = 40;
      ord('SO-2026080018').delivery_date = '2026-08-14';
      ord('SO-2026080061').status = 'DELAYED';
      break;
    case 'before_customer_visit':
      // 10:30 拜訪還沒發生：錄音與待確認摘要都不存在。
      d.meetings = d.meetings.filter((m) => m.id !== 'mtg_118');
      d.meetings.push({
        id: 'mtg_118', account_id: 'acc_007', date: DEMO_DATE, title: '產線導入複盤',
        start_time: '10:30', duration_min: 60, attendees: ['王品瑄', '陳文彥'], status: 'SCHEDULED',
        summary: null, transcript: null, action_items: [],
      });
      d.expenses = d.expenses.filter((e) => e.id !== 'exp_204');
      for (const sc of d.schedules.filter((x) => x.id === 'sch_318')) {
        sc.meeting_id = null;
        sc.expense_id = null;
      }
      break;
    case 'month_end_closing':
      // 月結：待送 Draft 變多，AR 壓力上升。
      for (const e of d.expenses.filter((x) => x.status === 'SUBMITTED')) {
        e.status = 'DRAFT';
        e.submitted_at = null;
      }
      acc('acc_004').ar_overdue_days = 35;
      acc('acc_006').ar_overdue_days = 21;
      break;
    case 'normal_day':
    default:
      break;
  }
  return d;
}

async function insertAll(t: Queryable, scenario: ScenarioKey) {
  const d = applyScenario(clone(), scenario);

  for (const r of salesReps) {
    await t.query('insert into sales_reps (id, name, line_user_id, role) values ($1,$2,$3,$4)', [r.id, r.name, r.line_user_id, r.role]);
  }
  for (const a of d.accounts) {
    await t.query(
      `insert into accounts (id, name, industry, tier, owner_id, revenue_ytd, ar_balance, ar_overdue_days)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [a.id, a.name, a.industry, a.tier, a.owner_id, a.revenue_ytd, a.ar_balance, a.ar_overdue_days],
    );
  }
  for (const c of d.contacts) {
    await t.query(
      `insert into contacts (id, account_id, name, title, email, phone, source, role_note)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [c.id, c.account_id, c.name, c.title, c.email, c.phone, c.source, c.role_note],
    );
  }
  for (const o of d.opportunities) {
    await t.query(
      `insert into opportunities (id, account_id, name, amount, stage, probability, close_date, competitor, risk)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [o.id, o.account_id, o.name, o.amount, o.stage, o.probability, o.close_date, o.competitor, o.risk],
    );
  }
  for (const o of d.orders) {
    await t.query(
      `insert into orders (id, account_id, order_no, amount, status, delivery_date, shipped_percentage)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [o.id, o.account_id, o.order_no, o.amount, o.status, o.delivery_date, o.shipped_percentage],
    );
  }
  for (const m of d.meetings) {
    await t.query(
      `insert into meetings (id, account_id, date, summary, transcript, action_items, title, start_time, duration_min, attendees, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [m.id, m.account_id, m.date, m.summary, m.transcript, JSON.stringify(m.action_items),
       m.title, m.start_time, m.duration_min, JSON.stringify(m.attendees), m.status],
    );
  }
  for (const e of d.expenses) {
    await t.query(
      `insert into expenses (id, date, merchant, amount, category, account_id, contact_id, status, receipt_url,
                             note, inference_basis, invoice_no, invoice_period, buyer_tax_id, seller_tax_id,
                             submitted_at, reviewed_at, reviewer, review_note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [e.id, e.date, e.merchant, e.amount, e.category, e.account_id, e.contact_id, e.status, e.receipt_url,
       e.note, e.inference_basis, e.invoice_no, e.invoice_period, e.buyer_tax_id, e.seller_tax_id,
       e.submitted_at, e.reviewed_at, e.reviewer, e.review_note],
    );
  }
  for (const sc of d.schedules) {
    await t.query(
      `insert into schedules (id, owner_id, title, kind, starts_at, ends_at, location,
                              account_id, opportunity_id, expense_id, meeting_id, attendees,
                              calendar_id, external_id, organizer, note, created_via)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [sc.id, sc.owner_id, sc.title, sc.kind, sc.starts_at, sc.ends_at, sc.location,
       sc.account_id, sc.opportunity_id, sc.expense_id, sc.meeting_id, JSON.stringify(sc.attendees),
       PRIMARY_CALENDAR_ID, `evt_${sc.id}`, sc.organizer, sc.note, sc.created_via],
    );
  }
  // 銷售案例是獨立的一套（醫藥通路），不隨 scenario 變形，也不碰其他 mock
  for (const c of salesCases) {
    await t.query(
      `insert into sales_cases (id, customer_name, customer_type, date, owner_rep, objection_type,
                                objection_detail, approach, outcome, deal_value, keywords, is_mock)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [c.id, c.customer_name, c.customer_type, c.date, c.owner_rep, c.objection_type,
       c.objection_detail, c.approach, c.outcome, c.deal_value, c.keywords, c.is_mock],
    );
  }
  for (const k of knowledgeDocuments) {
    await t.query(
      `insert into knowledge_documents (id, type, industry, product, title, content, tags)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [k.id, k.type, k.industry, k.product, k.title, k.content, k.tags],
    );
  }
  for (const k of d.tasks) {
    await t.query(
      'insert into tasks (id, owner_id, account_id, title, due_date, status) values ($1,$2,$3,$4,$5,$6)',
      [k.id, k.owner_id, k.account_id, k.title, k.due_date, k.status],
    );
  }
  for (const s of SCENARIOS) {
    await t.query('insert into demo_scenarios (key, name, active) values ($1,$2,$3)', [s.key, s.name, s.key === scenario]);
  }

  await seedPendingPreviews(t, d, scenario);
}

/**
 * 兩個 MINI App 落地頁（Meeting Review / Expense Review）是 PENDING_CONFIRM 狀態頁，
 * 需要對應的 previews 才有東西可確認。Demo 開始前先把它們備好。
 */
async function seedPendingPreviews(t: Queryable, d: Data, scenario: ScenarioKey) {
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();

  if (d.meetings.some((m) => m.id === 'mtg_118' && m.status === 'PENDING_CONFIRM')) {
    await t.query(
      `insert into previews (id, user_id, tool, payload, needs_user_input, status, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      ['prv_mtg_118', 'seed', 'create_meeting_note', JSON.stringify({
        meeting_id: 'mtg_118',
        account_id: 'acc_007',
        date: DEMO_DATE,
        summary: d.meetings.find((m) => m.id === 'mtg_118')!.summary,
        action_items: d.meetings.find((m) => m.id === 'mtg_118')!.action_items,
        opportunity_updates: [
          { opportunity_id: 'opp_015', field: 'probability', from: '60', to: '70' },
          { opportunity_id: 'opp_015', field: 'close_date', from: '2026-09-30', to: '2026-10-15' },
        ],
      }), [], 'PENDING_CONFIRM', expires],
    );
  }

  // AI 從 LINE 建的日程，停在待確認 —— 讓「新日程確認頁」一開始就有東西可看。
  // conflicts / account_name 是 create_schedule 的 onPreview 會算出來的欄位，seed 照樣附上，
  // 那一頁只讀 payload 不重算。8/25 10:00 沒有別的安排，所以 conflicts 是空的。
  await t.query(
    `insert into previews (id, user_id, tool, payload, needs_user_input, status, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    ['prv_sch_772', 'seed', 'create_schedule', JSON.stringify({
      title: '二期報價回覆會議',
      kind: 'VISIT',
      starts_at: '2026-08-25T10:00:00+08:00',
      ends_at: '2026-08-25T11:00:00+08:00',
      location: null,
      account_id: 'acc_007',
      opportunity_id: 'opp_015',
      attendees: ['王品瑄'],
      note: null,
      conflicts: [],
      account_name: '宏達電子',
      opportunity_name: '產線視覺檢測二期',
    }), ['location'], 'PENDING_CONFIRM', expires],
  );

  const exp204 = d.expenses.find((e) => e.id === 'exp_204');
  if (exp204 && scenario !== 'before_customer_visit') {
    await t.query(
      `insert into previews (id, user_id, tool, payload, needs_user_input, status, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      ['prv_exp_204', 'seed', 'submit_expense', JSON.stringify({
        expense_id: exp204.id,
        merchant: exp204.merchant,
        date: exp204.date,
        amount: exp204.amount,
        category: exp204.category,
        account_id: exp204.account_id,
        contact_id: exp204.contact_id,
        // contact_ids 只給畫面顯示（可能不只一位）；寫入時以 contact_id 為準
        contact_ids: exp204.contact_id ? [exp204.contact_id, 'con_031'] : [],
        note: exp204.note,
        receipt_url: exp204.receipt_url,
        invoice_no: exp204.invoice_no,
        invoice_period: exp204.invoice_period,
        buyer_tax_id: exp204.buyer_tax_id,
        seller_tax_id: exp204.seller_tax_id,
        inference_basis: exp204.inference_basis,
      }), [], 'PENDING_CONFIRM', expires],
    );
  }
}

export async function seed(scenario: ScenarioKey = 'normal_day') {
  const db = getDb();
  await db.tx(async (t) => {
    for (const table of SEEDED_TABLES) await t.query(`delete from ${table}`);
    await insertAll(t, scenario);
  });
  return counts();
}

export async function counts(): Promise<Record<string, number>> {
  const db = getDb();
  const tables = ['accounts', 'contacts', 'opportunities', 'orders', 'meetings', 'expenses', 'tasks', 'knowledge_documents', 'demo_events'];
  const out: Record<string, number> = {};
  for (const t of tables) {
    const r = await db.query<{ n: string }>(`select count(*)::text as n from ${t}`);
    out[t] = Number(r.rows[0]?.n ?? 0);
  }
  return out;
}

export async function activeScenario(): Promise<ScenarioKey> {
  const db = getDb();
  const r = await db.query<{ key: ScenarioKey }>('select key from demo_scenarios where active = true limit 1');
  return r.rows[0]?.key ?? 'normal_day';
}
