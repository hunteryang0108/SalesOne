/**
 * 把 orchestrator 的結果組成 LINE 訊息。
 * 卡片內容一律來自 tool_calls 的回傳值與 preview payload —— 這一層不呼叫模型，也不改寫任何數字。
 */
import type { AssistantResult, ToolCallRecord } from '@/lib/ai/assistant';
import type { Suggestion } from '@/lib/ai/suggest';
import { EXPENSE_CATEGORY_TEXT, OBJECTION_TEXT, ORDER_STATUS_TAG, STAGE_TEXT } from '@/lib/ai/labels';
import type { OrderWithAccount } from '@/lib/db/repositories';
import { compactTwd, twd } from '@/lib/format';
import { dateOf, dayLabel, shortDate, timeRange } from '@/lib/time';
import type { Customer360 } from '@/types/domain';
import { miniAppUrl, type LineMessage } from './client';
import {
  MAX_CAROUSEL, contactPreviewCard, customerBriefCard, imageIntentCard, orderCard,
  toolResultCard, toolResultCarousel, type ContactPreviewCard,
} from './flex';

export interface QuickReply {
  /** 按下去等於送出的內容。 */
  text: string;
  /** 按鈕上的字。沒給就用 text —— chip 很窄，長問句要另外給短標籤。 */
  label?: string;
  /** 帶進下一輪的 context，例：{ account_id: 'acc_007' }。 */
  context?: Record<string, unknown>;
  /** 給了就是直接開連結（例如跳進 MINI App），不會再問 Bot 一次。 */
  uri?: string;
  /** 直接叫出相機，省掉「好，拍一張給我」那一輪。 */
  camera?: boolean;
}

export function textMessage(text: string, quickReplies: QuickReply[] = []): LineMessage {
  const msg: LineMessage = { type: 'text', text: text.slice(0, 4900) };
  if (quickReplies.length) {
    msg.quickReply = {
      items: quickReplies.slice(0, 13).map((qr) => ({
        type: 'action',
        action: qr.camera
          ? { type: 'camera', label: (qr.label ?? qr.text).slice(0, 20) }
          : qr.uri
          ? { type: 'uri', label: (qr.label ?? qr.text).slice(0, 20), uri: qr.uri }
          : {
              type: 'postback',
              label: (qr.label ?? qr.text).slice(0, 20),
              displayText: qr.text,
              data: JSON.stringify({ action: 'ask', text: qr.text, context: qr.context ?? {} }),
            },
      })),
    };
  }
  return msg;
}

/** 拜訪重點：完全由 get_customer_360 的資料推導，不經模型。 */
export function visitHighlights(c: Customer360): string[] {
  const out: string[] = [];
  const open = c.opportunities.filter((o) => !['WON', 'LOST'].includes(o.stage));

  const top = [...open].sort((a, b) => b.amount - a.amount)[0];
  if (top) {
    out.push(`${top.name}（${compactTwd(top.amount)}）${STAGE_TEXT[top.stage] ?? top.stage} ${top.probability}%，${top.close_date ? `${shortDate(top.close_date)} 前決策` : '尚未定結案日'}`);
  }
  const competitor = open.find((o) => o.competitor);
  if (competitor) out.push(`${competitor.competitor} 已進場，對手在 ${competitor.name} 提供比價`);
  if (c.ar.overdue_days > 0) out.push(`AR 逾期 ${c.ar.overdue_days} 天 ${twd(c.ar.balance)}，拜訪時一併確認付款計畫`);

  const lastMeeting = c.meetings.find((m) => (m.action_items ?? []).length > 0);
  if (lastMeeting) {
    const openItems = lastMeeting.action_items.filter((a) => a.status !== 'DONE').length;
    out.push(`${shortDate(lastMeeting.date)} 會議 ${lastMeeting.action_items.length} 項 action items，${openItems} 項未結`);
  }
  const late = c.orders.find((o) => o.status === 'DELAYED' || o.status === 'PARTIAL_SHIPPED');
  if (late) out.push(`${late.order_no} ${ORDER_STATUS_TAG[late.status] ?? late.status} ${late.shipped_percentage}%，交期 ${shortDate(late.delivery_date)}`);

  return out.slice(0, 3);
}

function findCall(result: AssistantResult, name: string): ToolCallRecord | undefined {
  return [...result.tool_calls].reverse().find((c) => c.name === name && c.ok);
}

/**
 * 待確認的寫入 → 對應的 Preview 卡片。
 * 欄位一律取自 preview payload（那才是真的會被寫進去的東西）；
 * 比對與判重資訊取自 read_business_card 的回傳值。
 */
function previewCard(result: AssistantResult): LineMessage | null {
  const preview = result.preview;
  if (!preview) return null;
  const p = preview.payload as Record<string, unknown>;

  if (preview.tool === 'create_contact') {
    const read = findCall(result, 'read_business_card')?.data as {
      matched_account?: ContactPreviewCard['matched_account'];
      new_account?: { name: string } | null;
      duplicate_candidates?: Array<{ name: string; reason: string }>;
      low_confidence_fields?: string[];
    } | undefined;

    return contactPreviewCard({
      proposed: {
        name: String(p.name ?? ''),
        title: (p.title ?? null) as string | null,
        email: (p.email ?? null) as string | null,
        phone: (p.phone ?? null) as string | null,
      },
      // 模型自己填了 account_id 卻沒經過 read_business_card 時，至少把 id 帶著讓確認頁查得到
      matched_account: read?.matched_account
        ?? (p.account_id ? { id: String(p.account_id), name: String(p.account_id), match_reason: 'model' } : null),
      // payload 的 new_account_name 優先 —— 那是真的會被寫進去的值
      new_account: p.new_account_name
        ? { name: String(p.new_account_name) }
        : read?.new_account ?? null,
      duplicate: read?.duplicate_candidates?.[0] ?? null,
      low_confidence_fields: read?.low_confidence_fields ?? [],
      needs_user_input: preview.needs_user_input,
    }, preview.id);
  }

  const expenseFields = () => [
    { k: '發票號碼', v: String(p.invoice_no || '—') },
    { k: '開立日期', v: String(p.date || '—') },
    { k: '費用類別', v: EXPENSE_CATEGORY_TEXT[String(p.category)] ?? String(p.category || '—') },
  ];

  if (preview.tool === 'create_expense') {
    return toolResultCard({
      label: '報銷憑證 · 尚未建立',
      tone: 'action',
      title: String(p.merchant || '未填寫'),
      subtitle: twd(Number(p.amount ?? 0)),
      fields: expenseFields(),
      primary: { text: '開啟報銷單', url: miniAppUrl(`expense/${preview.id}`) },
    });
  }

  // 送出是一次真正的狀態轉移，在聊天室裡直接確認，跟批次那張同一種操作
  if (preview.tool === 'submit_expense') {
    return toolResultCard({
      label: '報銷單 · 尚未提交',
      tone: 'action',
      title: String(p.merchant || '未填寫'),
      subtitle: twd(Number(p.amount ?? 0)),
      fields: expenseFields(),
      confirm: { previewId: preview.id, label: '確認提交' },
    });
  }

  if (preview.tool === 'submit_expense_documents') {
    const ids = (p.expense_ids as string[] | undefined) ?? [];
    return toolResultCard({
      label: '報銷單 · 尚未提交',
      tone: 'action',
      title: `${ids.length} 張報銷單`,
      confirm: { previewId: preview.id, label: '確認提交' },
    });
  }

  if (preview.tool === 'update_expense_document') {
    const changed = ['merchant', 'date', 'amount', 'category', 'account_id', 'note', 'invoice_no']
      .filter((k) => p[k] !== undefined && p[k] !== null);
    return toolResultCard({
      label: '報銷單 · 尚未修改',
      tone: 'action',
      title: String(p.merchant || '報銷單'),
      fields: changed.length ? [{ k: '會更動', v: `${changed.length} 個欄位` }] : [],
      confirm: { previewId: preview.id, label: '確認修改' },
    });
  }

  if (preview.tool === 'create_schedule' || preview.tool === 'update_schedule') {
    const starts = String(p.starts_at ?? '');
    const conflicts = (p.conflicts as Array<{ title: string; when: string }> | undefined) ?? [];
    const attendees = (p.attendees as string[] | undefined) ?? [];
    const create = preview.tool === 'create_schedule';

    return toolResultCard({
      label: create ? '日程 · 尚未建立' : '日程 · 尚未修改',
      tone: conflicts.length ? 'warn' : 'action',
      title: String(p.title ?? '日程'),
      subtitle: starts ? `${dayLabel(dateOf(starts))} ${timeRange(starts, (p.ends_at as string) ?? null)}` : undefined,
      fields: [
        ...(p.account_id ? [{ k: '客戶', v: String(p.account_name ?? p.account_id) }] : []),
        ...(p.location ? [{ k: '地點', v: String(p.location) }] : []),
        ...(attendees.length ? [{ k: '出席者', v: attendees.join('、') }] : []),
        // 撞期是系統判定的事實，直接列出來讓使用者決定要不要改時間
        ...conflicts.slice(0, 2).map((c) => ({ k: '已有安排', v: `${c.when} ${c.title}` })),
      ],
      confirm: { previewId: preview.id, label: create ? '確認建立' : '確認修改' },
    });
  }

  if (preview.tool === 'create_meeting_note') {
    const items = (p.action_items as unknown[] | undefined)?.length ?? 0;
    const updates = (p.opportunity_updates as unknown[] | undefined)?.length ?? 0;
    return toolResultCard({
      label: '會議紀錄 · 尚未寫入',
      tone: 'action',
      title: String(p.title ?? '會議紀錄'),
      subtitle: '確認後才會寫回 CRM',
      fields: [
        { k: 'ACTION ITEMS', v: `${items} 項` },
        { k: '商機更新', v: `${updates} 項` },
      ],
      primary: { text: '開啟會議紀錄', url: miniAppUrl(`preview/${preview.id}`) },
    });
  }

  return toolResultCard({
    label: '尚未寫入',
    tone: 'action',
    title: '待確認的寫入',
    subtitle: '確認後才會寫入',
    primary: { text: '開啟確認頁', url: miniAppUrl(`preview/${preview.id}`) },
  });
}

interface SalesCaseResult {
  cases: Array<{
    id: string; customer_name: string; customer_type: string | null; date: string;
    owner_rep: string | null; objection_type: string; objection_detail: string;
    approach: string; outcome: string; deal_value: number | null;
  }>;
  count: number;
}

/**
 * 案例查詢的結果卡。一張案例一個 bubble。
 *
 * 每格都印客戶名、日期、負責業務、金額 —— 這張卡的重點就是「出處」，
 * 讓人一眼看出是我們自己的案例。
 */
function salesCaseCarousel(r: SalesCaseResult): LineMessage {
  const bubbles = r.cases.slice(0, MAX_CAROUSEL).map((c, i) => ({
    label: `成功案例 · ${OBJECTION_TEXT[c.objection_type] ?? '異議處理'} · ${i + 1}/${Math.min(r.cases.length, MAX_CAROUSEL)}`,
    title: c.customer_name,
    subtitle: c.deal_value ? twd(c.deal_value) : undefined,
    fields: [
      { k: '日期', v: c.date },
      { k: '負責業務', v: c.owner_rep ?? '—' },
      { k: '客戶類型', v: c.customer_type ?? '—' },
      { k: '結果', v: c.outcome },
    ],
  }));
  return toolResultCarousel(bubbles, `${r.count} 則成功案例`);
}

interface ScheduleQueryResult {
  schedules: Array<{
    id: string; title: string; starts_at: string; ends_at: string | null;
    account_name: string | null; location: string | null;
  }>;
  count: number;
  from: string;
  to: string;
}

/**
 * 日程查詢的結果卡。
 * 超過 3 筆只列最近兩筆，其餘導向 MINI App —— 聊天室不適合捲長清單。
 */
function scheduleListCard(r: ScheduleQueryResult): LineMessage {
  const shown = r.schedules.slice(0, r.schedules.length > 3 ? 2 : 3);
  const single = r.from === r.to;
  return toolResultCard({
    label: `日程 · ${single ? dayLabel(r.from) : `${dayLabel(r.from)}–${dayLabel(r.to)}`}`,
    title: `${r.count} 件`,
    fields: shown.map((x) => ({
      k: timeRange(x.starts_at, x.ends_at),
      v: [x.title, x.account_name].filter(Boolean).join(' · '),
    })),
    ...(r.schedules.length > shown.length
      ? { notes: [`另外還有 ${r.schedules.length - shown.length} 件`] }
      : {}),
    primary: { text: '開啟日程', url: miniAppUrl(`schedule?view=${single ? 'day' : 'week'}&d=${r.from}`) },
  });
}

/** 沒有待確認寫入時，依這一輪查過的資料附一張卡。 */
function readCard(result: AssistantResult): LineMessage | null {
  const cases = findCall(result, 'search_sales_cases')?.data as SalesCaseResult | undefined;
  if (cases?.cases.length) return salesCaseCarousel(cases);

  const schedule = findCall(result, 'get_schedule')?.data as ScheduleQueryResult | undefined;
  if (schedule?.schedules.length) return scheduleListCard(schedule);

  const orders = findCall(result, 'search_orders')?.data as { orders: OrderWithAccount[] } | undefined;
  if (orders?.orders.length) return orderCard(orders.orders[0]);

  const c360 = findCall(result, 'get_customer_360')?.data as Customer360 | undefined;
  if (c360) return customerBriefCard(c360, visitHighlights(c360));

  return null;
}

/** 把生成出來的下一步掛到一則訊息上。LINE 只顯示最後一則的 Quick Reply。 */
export function withQuickReplies(message: LineMessage, suggestions: Suggestion[]): LineMessage {
  const qr = toQuickReplies(suggestions);
  return qr.length ? { ...message, quickReply: textMessage('', qr).quickReply } : message;
}

function toQuickReplies(suggestions: Suggestion[]): QuickReply[] {
  return suggestions.map((s) => (
    s.kind === 'camera'
      ? { text: s.label, label: s.label, camera: true }
      : { text: s.text || s.label, label: s.label }
  ));
}

/**
 * 完整的一則回覆：文字 + 卡片 + Quick Reply。
 * 附圖但模型沒動任何 tool（看不出是什麼）時，補一張選擇卡讓使用者一鍵指定。
 */
export function buildReply(
  result: AssistantResult,
  opts: {
    fallback?: { heroUrl: string | null; mediaKey: string };
    /** lib/ai/suggest 生成的下一步。沒給就不附 Quick Reply。 */
    suggestions?: Suggestion[];
  } = {},
): LineMessage[] {
  const messages: LineMessage[] = [textMessage(result.text)];

  if (result.unresolved_attachment && opts.fallback) {
    messages.push(imageIntentCard(opts.fallback));
    return messages;
  }

  const card = previewCard(result) ?? readCard(result);
  const qr = toQuickReplies(opts.suggestions ?? []);

  // LINE 只顯示最後一則訊息的 Quick Reply，有卡片就掛在卡片上
  if (card) {
    messages.push(qr.length ? { ...card, quickReply: textMessage('', qr).quickReply } : card);
  } else if (qr.length) {
    messages[0] = textMessage(result.text, qr);
  }
  return messages;
}
