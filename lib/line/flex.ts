/**
 * Flex Message 產生器。設計稿 03-LINE-Bot-Flows §1d 的四條硬規則：
 *  1. 一張 bubble 最多 4 組欄位；超過就給「開啟 MINI App」。
 *  2. footer 最多 2 顆按鈕：一顆 postback，一顆 uri（LIFF）。
 *  3. 未確認的寫入用淺色 header 標「尚未寫入」。
 *  4. 卡片內金額、日期、狀態全部用 tool 回傳原值，不由模型改寫格式。
 */
import { ORDER_STATUS_TAG } from '@/lib/ai/labels';
import type { OrderWithAccount } from '@/lib/db/repositories';
import { compactTwd, twd } from '@/lib/format';
import type { Customer360 } from '@/types/domain';
import { miniAppUrl, type LineMessage } from './client';

// Design tokens（README「Design Tokens」一節）
const INK = '#17191c';
const TEXT_2 = '#4b4e50';
const TEXT_3 = '#6c6a64';
const TEXT_4 = '#8d8a83';
const LINE_1 = '#dcd9d2';
const ACTION = '#2f5d8a';
const ACTION_BG = '#f7f9fb';
const ACTION_LINE = '#b9cadb';
const WARN = '#a06a1f';
const WARN_BG = '#faf5ec';
const WARN_LINE = '#d9c39a';
const FILL = '#f6f4f0';

const MAX_FIELDS = 4;

type Box = Record<string, unknown>;

function label(text: string): Box {
  return { type: 'text', text, size: 'xxs', color: TEXT_4, weight: 'bold' };
}

function kv(k: string, v: string): Box {
  return {
    type: 'box', layout: 'horizontal', spacing: 'sm', margin: 'md',
    contents: [
      { type: 'text', text: k, size: 'xs', color: TEXT_4, flex: 3 },
      { type: 'text', text: v, size: 'sm', color: INK, flex: 5, weight: 'bold', align: 'end', wrap: true },
    ],
  };
}

function progressBar(percent: number): Box {
  const p = Math.max(0, Math.min(100, percent));
  return {
    type: 'box', layout: 'vertical', margin: 'lg', height: '6px', backgroundColor: LINE_1, cornerRadius: '3px',
    contents: [{
      type: 'box', layout: 'vertical', width: `${p}%`, height: '6px',
      backgroundColor: p >= 100 ? INK : ACTION, cornerRadius: '3px', contents: [{ type: 'filler' }],
    }],
  };
}

function tag(text: string, color: string, borderColor: string, bg?: string): Box {
  return {
    type: 'box', layout: 'vertical', paddingAll: '3px', paddingStart: '7px', paddingEnd: '7px',
    cornerRadius: '3px', borderWidth: '1px', borderColor, backgroundColor: bg,
    contents: [{ type: 'text', text, size: 'xxs', color, weight: 'bold' }],
  };
}

function postbackButton(text: string, data: Record<string, unknown>, primary = false): Box {
  return {
    type: 'button', style: primary ? 'primary' : 'secondary', height: 'sm',
    color: primary ? INK : undefined,
    action: { type: 'postback', label: text, data: JSON.stringify(data), displayText: text },
  };
}

function uriButton(text: string, url: string, primary = false): Box {
  return {
    type: 'button', style: primary ? 'primary' : 'secondary', height: 'sm',
    color: primary ? INK : undefined,
    action: { type: 'uri', label: text, uri: url },
  };
}

function bubble(parts: { header?: Box; body: Box; footer?: Box }, altText: string): LineMessage {
  return {
    type: 'flex',
    altText: altText.slice(0, 400),
    contents: {
      type: 'bubble',
      size: 'mega',
      ...(parts.header ? { header: parts.header } : {}),
      body: parts.body,
      ...(parts.footer ? { footer: parts.footer } : {}),
      styles: { header: { separator: true }, footer: { separator: true } },
    },
  };
}

// --- 圖片進來時，先問這張圖要做什麼 ---------------------------------------
/**
 * 三個選項排在 body 裡（不是 footer）。
 * 設計稿的「footer 最多 2 顆」是為了避免卡片變長；這張卡只有一張圖 + 一句問句 + 三顆按鈕，
 * 版面仍然短，但選項一定要三個都露出來，所以放 body。
 */
export function imageIntentCard(opts: { heroUrl: string | null; mediaKey: string }): LineMessage {
  const choices: Array<{ label: string; intent: string; primary?: boolean }> = [
    { label: '名片 — 幫我建聯絡人', intent: 'business_card', primary: true },
    { label: '報銷憑證 — 建報銷單', intent: 'expense' },
    { label: '都不是 — 我想問這張圖', intent: 'ask' },
  ];

  const bubble: Record<string, unknown> = {
    type: 'bubble',
    size: 'mega',
    ...(opts.heroUrl
      ? { hero: { type: 'image', url: opts.heroUrl, size: 'full', aspectRatio: '4:3', aspectMode: 'cover' } }
      : {}),
    body: {
      type: 'box', layout: 'vertical', paddingAll: '14px', spacing: 'sm',
      contents: [
        { type: 'text', text: '收到圖片了', weight: 'bold', size: 'md', color: INK },
        { type: 'text', text: '這張圖要我怎麼處理？', size: 'xs', color: TEXT_3, margin: 'xs' },
        { type: 'separator', margin: 'lg', color: LINE_1 },
        ...choices.map((c) => ({
          type: 'button',
          style: c.primary ? 'primary' : 'secondary',
          height: 'sm',
          margin: 'md',
          ...(c.primary ? { color: INK } : {}),
          action: {
            type: 'postback',
            label: c.label,
            displayText: c.label,
            data: JSON.stringify({ action: 'image_intent', intent: c.intent, key: opts.mediaKey }),
          },
        })),
      ],
    },
  };

  return { type: 'flex', altText: '收到圖片了，這張圖要我怎麼處理？（名片／報銷憑證／問問題）', contents: bubble };
}

// --- Flow A：訂單卡 -------------------------------------------------------
export function orderCard(o: OrderWithAccount): LineMessage {
  const fields = [
    kv('AMOUNT', twd(o.amount)),
    kv('DELIVERY', o.delivery_date ?? '—'),
    kv('SHIPPED', `${o.shipped_percentage}%`),
  ].slice(0, MAX_FIELDS);

  return bubble({
    header: {
      type: 'box', layout: 'vertical', paddingAll: '14px', backgroundColor: FILL, spacing: 'xs',
      contents: [
        {
          type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
            { type: 'text', text: o.order_no, weight: 'bold', size: 'md', color: INK, flex: 5 },
            tag(ORDER_STATUS_TAG[o.status], o.status === 'DELAYED' ? WARN : INK, o.status === 'DELAYED' ? WARN_LINE : LINE_1),
          ],
        },
        { type: 'text', text: `${o.account_name} · ${o.account_id}`, size: 'xs', color: TEXT_3 },
      ],
    },
    body: {
      type: 'box', layout: 'vertical', paddingAll: '14px',
      contents: [...fields, progressBar(o.shipped_percentage)],
    },
    footer: {
      type: 'box', layout: 'horizontal', spacing: 'sm', paddingAll: '12px',
      contents: [
        uriButton('看客戶全貌', miniAppUrl(`customer/${o.account_id}`)),
        postbackButton('催出貨', { action: 'expedite_order', order_no: o.order_no, account_id: o.account_id }),
      ],
    },
  }, `${o.order_no} ${o.account_name} ${twd(o.amount)} ${ORDER_STATUS_TAG[o.status] ?? o.status} ${o.shipped_percentage}%`);
}

// --- Flow B：Contact Preview（尚未寫入）----------------------------------
export interface ContactPreviewCard {
  /** 真正會被寫入的欄位，來自 preview payload。 */
  proposed: { name: string; title: string | null; email: string | null; phone: string | null };
  matched_account: { id: string; name: string; match_reason: string } | null;
  /** 比對不到既有客戶時，要一併開的新客戶。 */
  new_account: { name: string } | null;
  duplicate: { name: string; reason: string } | null;
  low_confidence_fields: string[];
  needs_user_input: string[];
}

export function contactPreviewCard(preview: ContactPreviewCard, previewId: string): LineMessage {
  const p = preview.proposed;
  // 比對到既有客戶、或提議開一家新的，都可以直接在聊天室確認
  const account = preview.matched_account?.name ?? preview.new_account?.name ?? null;
  const isNew = !preview.matched_account && !!preview.new_account;
  const canConfirm = preview.needs_user_input.length === 0 && !!account;

  const body: Box[] = [
    { type: 'text', text: p.name || '（未辨識到姓名）', weight: 'bold', size: 'lg', color: INK },
    { type: 'text', text: p.title ?? '（未標職稱）', size: 'sm', color: TEXT_2, margin: 'xs' },
    {
      type: 'text', margin: 'md', size: 'xs', color: TEXT_3, wrap: true,
      text: [p.email, p.phone].filter(Boolean).join('  ') || '（無聯絡方式）',
    },
    { type: 'separator', margin: 'lg', color: LINE_1 },
    { type: 'box', layout: 'vertical', margin: 'lg', spacing: 'xs', contents: [
      label('客戶'),
      {
        type: 'text', size: 'sm', weight: 'bold', color: INK,
        text: account ?? '未比對到客戶',
      },
      // 新客戶要講清楚，不然使用者不會發現自己按下去會多開一家
      ...(isNew ? [{ type: 'text' as const, size: 'xxs' as const, color: ACTION, text: '系統裡沒有這家，會一併建立' }] : []),
    ] },
  ];

  if (preview.duplicate) {
    body.push({
      type: 'box', layout: 'vertical', margin: 'lg', paddingAll: '10px', cornerRadius: '4px',
      backgroundColor: WARN_BG, borderWidth: '1px', borderColor: WARN_LINE, spacing: 'xs',
      contents: [
        { type: 'text', text: `可能重複：${preview.duplicate.name}（${preview.duplicate.reason}）`, size: 'xs', color: WARN, wrap: true },
      ],
    });
  }

  const footer: Box[] = [postbackButton('修改', { action: 'edit', preview_id: previewId })];
  if (canConfirm) {
    footer.push(postbackButton(
      isNew ? '建立客戶並建檔' : '確認建檔',
      { action: 'confirm', preview_id: previewId },
      true,
    ));
  }

  return bubble({
    header: {
      type: 'box', layout: 'vertical', paddingAll: '12px', backgroundColor: ACTION_BG,
      borderWidth: '1px', borderColor: ACTION_LINE,
      contents: [{ type: 'text', text: '聯絡人 · 尚未建檔', size: 'xxs', weight: 'bold', color: ACTION }],
    },
    body: { type: 'box', layout: 'vertical', paddingAll: '14px', contents: body },
    footer: { type: 'box', layout: 'horizontal', spacing: 'sm', paddingAll: '12px', contents: footer },
  }, `Contact Preview 尚未寫入：${p.name} ${preview.matched_account?.name ?? ''}`);
}

// --- Flow E：Customer Brief ----------------------------------------------
export function customerBriefCard(c: Customer360, highlights: string[]): LineMessage {
  const openOpps = c.opportunities.filter((o) => !['WON', 'LOST'].includes(o.stage));
  const kpis = [
    { k: 'YTD', v: compactTwd(c.account.revenue_ytd) },
    { k: 'PIPELINE', v: compactTwd(c.pipeline_total) },
    { k: 'AR', v: c.ar.overdue_days > 0 ? `逾期 ${c.ar.overdue_days} 天` : '逾期 0 天' },
  ];

  return bubble({
    header: {
      type: 'box', layout: 'vertical', paddingAll: '14px', spacing: 'xs',
      contents: [
        { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
          { type: 'text', text: c.account.name, weight: 'bold', size: 'lg', color: INK, flex: 5 },
          ...(c.account.tier ? [tag(`TIER ${c.account.tier}`, INK, LINE_1)] : []),
        ] },
        { type: 'text', size: 'xs', color: TEXT_3, text: [c.account.industry, `${openOpps.length} 個進行中商機`].filter(Boolean).join(' · ') },
      ],
    },
    body: {
      type: 'box', layout: 'vertical', paddingAll: '14px',
      contents: [
        { type: 'box', layout: 'horizontal', contents: kpis.map((x) => ({
          type: 'box', layout: 'vertical', spacing: 'xs', contents: [
            { type: 'text', text: x.k, size: 'xxs', color: TEXT_4, weight: 'bold' },
            { type: 'text', text: x.v, size: 'md', color: INK, weight: 'bold' },
          ],
        })) },
        { type: 'separator', margin: 'lg', color: LINE_1 },
        { type: 'box', layout: 'vertical', margin: 'lg', spacing: 'sm', contents: [
          label('拜訪重點'),
          ...highlights.slice(0, 3).map((h, i) => ({
            type: 'text', text: `${i + 1}. ${h}`, size: 'xs', color: TEXT_2, wrap: true,
          })),
        ] },
      ],
    },
    footer: {
      type: 'box', layout: 'vertical', paddingAll: '12px',
      contents: [uriButton('開啟客戶全貌', miniAppUrl(`customer/${c.account.id}`), true)],
    },
  }, `${c.account.name} YTD ${compactTwd(c.account.revenue_ytd)} pipeline ${compactTwd(c.pipeline_total)}`);
}

// --- 共用：工具執行結果 ---------------------------------------------------
/**
 * 工具類操作（辨識、建檔、寫入）的結果卡。
 *
 * 刻意跟 Bot 的對話回覆長得不一樣：頂部有一條 mono 標籤帶，
 * 內容是欄位表而不是句子 —— 讓使用者一眼分得出「這是系統做完的事」
 * 而不是「助理在跟我講話」。
 */
export interface ToolResultOptions {
  /** 頂部標籤，例：'RECEIPT · 已存進 DRAFT'。 */
  label: string;
  tone?: 'neutral' | 'action' | 'warn';
  title: string;
  subtitle?: string;
  fields?: Array<{ k: string; v: string }>;
  notes?: string[];
  primary?: { text: string; url: string };
  secondary?: { text: string; data: Record<string, unknown> };
  /** 需要在聊天室裡一鍵確認的寫入。給了就變成「取消 / 確認」兩顆。 */
  confirm?: { previewId: string; label: string };
}

/** 卡片本體。單張直接包成訊息，多張就併進 carousel —— 兩者版面完全一樣。 */
function toolResultBubble(opts: ToolResultOptions): Record<string, unknown> {
  const tone = opts.tone ?? 'neutral';
  const band = tone === 'action'
    ? { bg: ACTION_BG, fg: ACTION, border: ACTION_LINE }
    : tone === 'warn'
      ? { bg: WARN_BG, fg: WARN, border: WARN_LINE }
      : { bg: FILL, fg: TEXT_4, border: LINE_1 };

  const body: Box[] = [
    { type: 'text', text: opts.title, weight: 'bold', size: 'lg', color: INK, wrap: true },
  ];
  if (opts.subtitle) {
    body.push({ type: 'text', text: opts.subtitle, size: 'xs', color: TEXT_3, margin: 'xs', wrap: true });
  }
  if (opts.fields?.length) {
    body.push({ type: 'separator', margin: 'lg', color: LINE_1 });
    for (const f of opts.fields.slice(0, MAX_FIELDS)) body.push(kv(f.k, f.v));
  }
  for (const n of opts.notes ?? []) {
    body.push({ type: 'text', text: n, size: 'xxs', color: TEXT_3, margin: 'md', wrap: true });
  }

  const footer: Box[] = [];
  if (opts.confirm) {
    footer.push(postbackButton('取消', { action: 'cancel', preview_id: opts.confirm.previewId }));
    footer.push(postbackButton(opts.confirm.label, { action: 'confirm', preview_id: opts.confirm.previewId }, true));
  } else {
    if (opts.secondary) footer.push(postbackButton(opts.secondary.text, opts.secondary.data));
    if (opts.primary) footer.push(uriButton(opts.primary.text, opts.primary.url, true));
  }

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box', layout: 'vertical', paddingAll: '11px',
      backgroundColor: band.bg, borderWidth: '1px', borderColor: band.border,
      contents: [{
        type: 'text', text: opts.label, size: 'xxs', weight: 'bold',
        color: band.fg, wrap: true,
      }],
    },
    body: { type: 'box', layout: 'vertical', paddingAll: '14px', contents: body },
    ...(footer.length
      ? { footer: { type: 'box', layout: 'horizontal', spacing: 'sm', paddingAll: '12px', contents: footer } }
      : {}),
    styles: { header: { separator: true }, footer: { separator: true } },
  };
}

export function toolResultCard(opts: ToolResultOptions): LineMessage {
  return {
    type: 'flex',
    altText: `${opts.label}｜${opts.title}`.slice(0, 400),
    contents: toolResultBubble(opts),
  };
}

/**
 * 橫向滑動的多張卡。每個 bubble 就是單張時的那張卡，版面一字不改 ——
 * 使用者傳一張看到的長相，跟傳五張時滑到的長相完全一樣。
 *
 * LINE 的限制是整則 carousel 的 JSON 50KB、單個 bubble 10KB；
 * bubble 數量上限官方文件沒寫死，所以這裡自己收在 MAX_CAROUSEL 以內。
 * 標籤帶上的 n/total 會如實顯示總數，超出的張數使用者看得出來。
 */
export const MAX_CAROUSEL = 10;

export function toolResultCarousel(items: ToolResultOptions[], altText: string): LineMessage {
  const shown = items.slice(0, MAX_CAROUSEL);
  if (shown.length === 1) return toolResultCard(shown[0]);
  return {
    type: 'flex',
    altText: altText.slice(0, 400),
    contents: { type: 'carousel', contents: shown.map(toolResultBubble) },
  };
}

