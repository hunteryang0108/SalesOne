/**
 * 端到端煙霧測試。全部走 HTTP，測的是真的 route，不是內部函式。
 *
 *   npm run smoke                                     # 本機（需先 npm run dev）
 *   SMOKE_BASE_URL=https://<網域> npm run smoke        # 測試環境
 *
 * 分三段：
 *   A. 規則與資料流 —— 不需要 OpenAI，一定會跑。
 *   B. 文字查詢 —— 需要伺服器有設 OPENAI_API_KEY，沒有就跳過。
 *   C. 名片建檔 —— 需要 B 之外再給一張真的名片照：
 *        SMOKE_CARD_IMAGE=./card.jpg npm run smoke
 *
 * 注意：會執行 Reset Demo，正式展示前跑。
 */
import { readFileSync } from 'node:fs';

const BASE = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const USER = 'U_smoke_test';
const CARD_IMAGE = process.env.SMOKE_CARD_IMAGE;

let passed = 0;
let failed = 0;
const skipped: string[] = [];

function check(name: string, ok: boolean, detail = '') {
  if (ok) { passed += 1; console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed += 1; console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
}

function skip(section: string, why: string) {
  skipped.push(section);
  console.log(`  … 跳過 ${section}（${why}）`);
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, never> & Record<string, unknown>;
  return { status: res.status, body };
}

async function ask(text: string) {
  const { body } = await api('/api/assistant/message', {
    method: 'POST',
    body: JSON.stringify({ user_id: USER, type: 'text', text }),
  });
  return body.data as {
    text: string;
    tool_calls: Array<{ name: string; ok: boolean }>;
    reply: unknown[];
  };
}

async function main() {
  console.log(`smoke test → ${BASE}\n`);

  // ================================================================ A. 規則與資料流
  console.log('A. 規則與資料流（不需要 OpenAI）');

  const reset = await api('/api/demo/reset', {
    method: 'POST',
    headers: { 'x-demo-token': process.env.DEMO_RESET_TOKEN ?? '' },
    body: JSON.stringify({ scenario: 'normal_day' }),
  });
  check('POST /api/demo/reset', reset.status === 200,
    JSON.stringify((reset.body.data as { counts: unknown })?.counts));

  const health = await api('/api/health');
  const ai = (health.body as { ai?: { id?: string; model?: string; ready?: boolean } }).ai;
  const hasModel = ai?.ready === true;
  check('GET /api/health', health.status === 200, `db=${health.body.db} ai=${ai?.id ?? '未設定'}/${ai?.model ?? '—'}`);

  // write tool 沒有 confirm_token 一律 409
  const direct = await api('/api/tools/create_contact', {
    method: 'POST',
    body: JSON.stringify({ input: { account_id: 'acc_007', name: '偷寫的人' }, user_id: USER }),
  });
  check('沒有 confirm_token 的 write → 409', direct.status === 409,
    (direct.body.error as { code: string })?.code);

  const c360 = await api('/api/customer/acc_007');
  const contactsBefore = ((c360.body.data as { contacts: unknown[] }).contacts).length;
  check('GET /api/customer/:id 回得出 Customer 360', c360.status === 200, `contacts=${contactsBefore}`);
  check('未確認的 write 沒有落地', contactsBefore === 3);

  // read tool 走得通，且資料來自 DB
  const orders = await api('/api/tools/search_orders', {
    method: 'POST',
    body: JSON.stringify({ input: { customer: '台達', amount_approx: '180 萬' } }),
  });
  const order = (orders.body.data as { orders: Array<Record<string, unknown>> }).orders[0];
  check('search_orders 中文金額 ±5% 比對', order?.order_no === 'SO-2026080018',
    `${order?.order_no} ${order?.status} ${order?.shipped_percentage}%`);

  // Expense：DRAFT → 確認 → SUBMITTED
  const expPreview = await api('/api/preview/prv_exp_204');
  check('exp_204 有待確認的 preview', expPreview.status === 200);
  const expConfirm = await api('/api/confirm', {
    method: 'POST',
    body: JSON.stringify({ preview_id: 'prv_exp_204', patch: { note: 'smoke test' }, source: 'MINI App' }),
  });
  const exp = (expConfirm.body.data as { expense: { id: string; status: string; note: string } })?.expense;
  check('Expense DRAFT → SUBMITTED', exp?.status === 'SUBMITTED', `${exp?.id} note="${exp?.note}"`);

  const expAgain = await api('/api/confirm', {
    method: 'POST', body: JSON.stringify({ preview_id: 'prv_exp_204' }),
  });
  check('同一個 preview 不能確認兩次', expAgain.status === 409,
    (expAgain.body.error as { code: string })?.code);

  // Meeting：確認後才寫回 CRM
  const oppBefore = await api('/api/tools/get_opportunities', {
    method: 'POST', body: JSON.stringify({ input: { account_id: 'acc_007' } }),
  });
  const probBefore = ((oppBefore.body.data as { opportunities: Array<{ id: string; probability: number }> })
    .opportunities).find((o) => o.id === 'opp_015')?.probability;

  const mtgConfirm = await api('/api/confirm', {
    method: 'POST', body: JSON.stringify({ preview_id: 'prv_mtg_118', source: 'Meeting' }),
  });
  const mtgData = mtgConfirm.body.data as { tasks: unknown[] };
  check('Meeting 確認成功', mtgConfirm.status === 200);
  check('帶出 2 個待辦', mtgData?.tasks?.length === 2);

  const oppAfter = await api('/api/tools/get_opportunities', {
    method: 'POST', body: JSON.stringify({ input: { account_id: 'acc_007' } }),
  });
  const probAfter = ((oppAfter.body.data as { opportunities: Array<{ id: string; probability: number }> })
    .opportunities).find((o) => o.id === 'opp_015')?.probability;
  check('opp_015 機率 60 → 70', probBefore === 60 && probAfter === 70, `${probBefore} → ${probAfter}`);

  // demo_events
  const status = await api('/api/demo/reset');
  const events = (status.body.data as { recent_events: Array<{ tool: string; source: string; target: string }> })
    .recent_events;
  const tools = events.map((e) => e.tool);
  check('submit_expense 留了 demo_event', tools.includes('submit_expense'));
  check('create_meeting_note 留了 demo_event', tools.includes('create_meeting_note'));
  check('會議事件記到帶出的 2 個待辦',
    (events.find((e) => e.tool === 'create_meeting_note')?.target ?? '').includes('task ×2'));

  // ================================================================ B. 文字查詢
  console.log('\nB. 文字查詢（需要模型供應商）');
  if (!hasModel) {
    skip('B', '伺服器沒有可用的模型供應商（OPENAI_API_KEY 或 GEMINI_API_KEY）');
  } else {
    const a1 = await ask('幫我看看宏達電子最近怎麼樣');
    check('選到 get_customer_360', a1.tool_calls.some((c) => c.name === 'get_customer_360' && c.ok),
      a1.tool_calls.map((c) => c.name).join(','));
    // 卡片是由 tool 回傳值組出來的，跟模型的措辭無關
    check('Brief 卡片帶出 DB 的 YTD', JSON.stringify(a1.reply).includes('18.4M'));

    const a2 = await ask('台達那筆 180 萬的訂單出了嗎？');
    check('選到 search_orders', a2.tool_calls.some((c) => c.name === 'search_orders' && c.ok),
      a2.tool_calls.map((c) => c.name).join(','));
    check('卡片含 SO-2026080018', JSON.stringify(a2.reply).includes('SO-2026080018'));
    check('金額用 tool 原值 1,800,000', JSON.stringify(a2.reply).includes('1,800,000'));

    const a3 = await ask('今天有什麼');
    check('選到 get_today_brief', a3.tool_calls.some((c) => c.name === 'get_today_brief' && c.ok),
      a3.tool_calls.map((c) => c.name).join(','));

    const a4 = await ask('幫我查一下不存在公司的訂單');
    check('查不到時不編資料', !/SO-\d{10}/.test(a4.text) || a4.tool_calls.every((c) => c.ok), a4.text.slice(0, 40));
  }

  // ================================================================ C. 名片建檔
  console.log('\nC. 名片建檔（需要模型 + 一張真的名片照）');
  if (!hasModel) {
    skip('C', '伺服器沒有可用的模型供應商');
  } else if (!CARD_IMAGE) {
    skip('C', '沒給 SMOKE_CARD_IMAGE=<名片照路徑>');
  } else {
    const card = await api('/api/assistant/message', {
      method: 'POST',
      body: JSON.stringify({
        user_id: USER, type: 'image',
        image_base64: readFileSync(CARD_IMAGE).toString('base64'),
        mime: CARD_IMAGE.endsWith('.png') ? 'image/png' : 'image/jpeg',
        text: '',
      }),
    });
    const data = card.body.data as {
      tool_calls: Array<{ name: string; ok: boolean }>;
      preview: { id: string; tool: string; needs_user_input: string[] } | null;
      unresolved_attachment: boolean;
    };

    // 這一段就是「模型自己判斷這是名片」的迴歸檢查
    check('模型認出是名片並呼叫 read_business_card',
      data.tool_calls.some((c) => c.name === 'read_business_card' && c.ok),
      data.tool_calls.map((c) => c.name).join(',') || '（沒呼叫任何 tool）');
    check('接著產生 create_contact 的 Preview',
      data.preview?.tool === 'create_contact',
      data.preview ? `${data.preview.tool} ${data.preview.id}` : '沒有 preview');

    const mid = await api('/api/customer/acc_007');
    check('確認前 contacts 沒有增加',
      ((mid.body.data as { contacts: unknown[] }).contacts).length === contactsBefore);

    if (data.preview && data.preview.needs_user_input.length === 0) {
      const confirmed = await api('/api/confirm', {
        method: 'POST',
        body: JSON.stringify({ preview_id: data.preview.id, user_id: USER, source: 'LINE' }),
      });
      const created = confirmed.body.data as { contact: { id: string; account_id: string } };
      check('確認後才寫入', confirmed.status === 200, created?.contact?.id);

      const after = await api(`/api/customer/${created?.contact?.account_id}`);
      const afterContacts = (after.body.data as { contacts: Array<{ id: string; source: string }> }).contacts;
      check('Customer 360 立刻讀得到', afterContacts.some((c) => c.id === created?.contact?.id));
    } else if (data.preview) {
      console.log(`  … Preview 還缺 ${data.preview.needs_user_input.join('、')}，略過自動確認`);
    }
  }

  console.log(
    `\n${failed === 0 ? '通過' : '有失敗項目'}：${passed} passed, ${failed} failed`
    + (skipped.length ? `, 跳過 ${skipped.join('/')} 段` : ''),
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('smoke failed:', err);
  process.exit(1);
});
