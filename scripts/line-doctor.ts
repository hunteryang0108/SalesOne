/**
 * LINE 連線診斷。一次把整條鏈路檢查完，不用猜哪一段壞掉。
 *
 *   npm run line:doctor                    # 本機
 *   docker compose exec app node dist/line-doctor.cjs
 *   docker compose exec app node dist/line-doctor.cjs --set-webhook   # 順便把 webhook URL 設好
 *
 * 檢查順序：env → access token 有效嗎 → 官方帳號狀態 → webhook 設定 →
 *          叫 LINE 實際打一次你的 webhook → 本機服務健康度。
 */
const API = 'https://api.line.me';
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const SECRET = process.env.LINE_CHANNEL_SECRET;
const BASE = process.env.APP_BASE_URL?.replace(/\/$/, '');
const LOCAL = process.env.DOCTOR_LOCAL_URL ?? 'http://127.0.0.1:3000';

let problems = 0;

function ok(label: string, detail = '') { console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ''}`); }
function bad(label: string, detail = '') { problems += 1; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); }
function info(label: string, detail = '') { console.log(`  · ${label}${detail ? ` — ${detail}` : ''}`); }

async function lineApi(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* 保留原始字串 */ }
  return { status: res.status, ok: res.ok, body };
}

async function main() {
  console.log('LINE 連線診斷\n');

  // ---------------------------------------------------------------- 1. env
  console.log('1. 環境變數');
  if (SECRET) ok('LINE_CHANNEL_SECRET', `${SECRET.slice(0, 4)}…（${SECRET.length} 字元）`);
  else bad('LINE_CHANNEL_SECRET 沒設', 'webhook 驗簽會全部 401');
  if (TOKEN) ok('LINE_CHANNEL_ACCESS_TOKEN', `${TOKEN.slice(0, 8)}…（${TOKEN.length} 字元）`);
  else bad('LINE_CHANNEL_ACCESS_TOKEN 沒設', 'Bot 無法回話');
  if (BASE) ok('APP_BASE_URL', BASE);
  else bad('APP_BASE_URL 沒設', 'Flex 卡片的圖片與 webhook 自動設定會不完整');

  if (!TOKEN) {
    console.log('\n沒有 access token，後面的檢查跳過。');
    process.exit(1);
  }

  // ---------------------------------------------------- 2. token 與帳號狀態
  console.log('\n2. Access token 與官方帳號');
  const bot = await lineApi('/v2/bot/info');
  if (!bot.ok) {
    bad('access token 無效', `HTTP ${bot.status} ${JSON.stringify(bot.body).slice(0, 200)}`);
    console.log('\n  → 到 LINE Developers Console 的 Messaging API 頁重新 Issue 一組 long-lived token。');
    process.exit(1);
  }
  const b = bot.body as { displayName?: string; basicId?: string; chatMode?: string; markAsReadMode?: string };
  ok('access token 有效');
  info('帳號名稱', b.displayName ?? '—');
  info('Basic ID', b.basicId ?? '—');

  // chatMode 是「傳訊息沒反應」最常見的原因
  if (b.chatMode === 'bot') {
    ok('回應模式 = bot', 'webhook 會收到訊息');
  } else if (b.chatMode === 'chat') {
    bad('回應模式 = chat（聊天）', '訊息會進聊天室給真人看，webhook 不一定會觸發');
    console.log('    → LINE Official Account Manager → 設定 → 回應設定 → 把「Webhook」打開');
  } else {
    info('chatMode', String(b.chatMode ?? '未知'));
  }

  // ---------------------------------------------------------- 3. webhook 設定
  console.log('\n3. Webhook 設定');
  const want = BASE ? `${BASE}/api/line/webhook` : null;

  if (process.argv.includes('--set-webhook')) {
    if (!want) {
      bad('沒有 APP_BASE_URL，無法自動設定');
    } else {
      const put = await lineApi('/v2/bot/channel/webhook/endpoint', {
        method: 'PUT', body: JSON.stringify({ endpoint: want }),
      });
      if (put.ok) ok('已寫入 webhook endpoint', want);
      else bad('寫入失敗', `HTTP ${put.status} ${JSON.stringify(put.body).slice(0, 200)}`);
    }
  }

  const ep = await lineApi('/v2/bot/channel/webhook/endpoint');
  if (!ep.ok) {
    bad('讀不到 webhook 設定', `HTTP ${ep.status} ${JSON.stringify(ep.body).slice(0, 200)}`);
  } else {
    const e = ep.body as { endpoint?: string; active?: boolean };
    if (e.endpoint) ok('webhook URL', e.endpoint);
    else bad('webhook URL 沒設定', '到 Developers Console 填，或用 --set-webhook');

    if (e.active) ok('Use webhook 已開啟');
    else bad('Use webhook 沒開', 'Developers Console → Messaging API → Use webhook 開啟');

    if (want && e.endpoint && e.endpoint !== want) {
      bad('webhook URL 跟 APP_BASE_URL 對不起來', `設定=${e.endpoint} 期望=${want}`);
    }
  }

  // ------------------------------------------ 4. 讓 LINE 實際打一次 webhook
  console.log('\n4. 讓 LINE 實際打一次你的 webhook');
  const test = await lineApi('/v2/bot/channel/webhook/test', { method: 'POST', body: '{}' });
  const t = test.body as { success?: boolean; statusCode?: number; reason?: string; detail?: string };
  if (test.ok && t.success) {
    ok('LINE 打得到你的 webhook', `HTTP ${t.statusCode}`);
  } else {
    bad('LINE 打不到你的 webhook', `statusCode=${t.statusCode ?? '—'} reason=${t.reason ?? '—'} detail=${t.detail ?? JSON.stringify(test.body).slice(0, 200)}`);
    console.log('    常見原因：');
    console.log('      403 → Cloudflare 的 Bot Fight Mode 沒關（Security → Bots）');
    console.log('      401 → LINE_CHANNEL_SECRET 填錯（驗簽失敗）');
    console.log('      502/504 → nginx 或 app 容器沒起來');
    console.log('      憑證錯誤 → Cloudflare SSL/TLS 模式要是 Full (strict)');
  }

  // -------------------------------------------------------- 5. 本機服務健康
  console.log('\n5. 本機服務');
  try {
    const res = await fetch(`${LOCAL}/api/health`);
    const h = (await res.json()) as {
      ok?: boolean; db?: string; line?: boolean;
      ai?: { id?: string; model?: string; ready?: boolean };
      jobs?: Record<string, number>;
    };
    if (h.ok) ok('/api/health', `db=${h.db}`);
    else bad('/api/health 回報異常', JSON.stringify(h).slice(0, 200));

    if (h.ai?.ready) ok('模型供應商', `${h.ai.id} / ${h.ai.model}`);
    else bad('模型供應商未就緒', '沒有 OPENAI_API_KEY 或 GEMINI_API_KEY');

    if (h.line) ok('容器內讀得到 LINE token');
    else bad('容器內讀不到 LINE token', '改完 .env 要 docker compose up -d app worker');

    const jobs = h.jobs ?? {};
    if ((jobs.PENDING ?? 0) > 3) bad('job 堆積中', `PENDING=${jobs.PENDING} → worker 可能沒在跑`);
    else ok('job queue 正常', JSON.stringify(jobs));
    if ((jobs.FAILED ?? 0) > 0) bad('有失敗的 job', `FAILED=${jobs.FAILED} → docker compose logs worker`);
  } catch (err) {
    bad(`連不到 ${LOCAL}/api/health`, (err as Error).message);
    console.log('    → docker compose ps 看 app 有沒有起來');
  }

  console.log(`\n${problems === 0 ? '全部正常。傳一句「今天有什麼」給官方帳號試試。' : `發現 ${problems} 個問題，照上面的提示處理。`}`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('診斷失敗：', err);
  process.exit(1);
});
