/**
 * line_event job：解析 LINE event → 下載媒體 → 交給 orchestrator → push message。
 * webhook 已經回過 200，這裡可以慢慢做。
 *
 * 單一入口：文字、圖片、音檔都變成同一次 runAssistant 的輸入。
 * 程式不判斷「這張圖是名片還是收據」—— 模型看得到圖，自己決定呼叫哪支 tool。
 */
import { runAssistant, type Attachment, type ToolCallRecord } from '@/lib/ai/assistant';
import { EXPENSE_CATEGORY_TEXT } from '@/lib/ai/labels';
import { confirmPreview, discardPreview } from '@/lib/confirm';
import {
  appendMessage, createPreview, findImageByKey, findImagesByImageSet, findPendingImage, getCustomer360,
  getExpense, getExpensesByIds, getLineUser, getPreview,
  profileIsStale, updateMessageContent, upsertLineUser,
} from '@/lib/db/repositories';
import { twd } from '@/lib/format';
import { dateOf, dayLabel, timeRange } from '@/lib/time';
import { CAMERA_URL, getMessageContent, getProfile, miniAppUrl, push, showLoading, type LineMessage } from '@/lib/line/client';
import { toolResultCard, toolResultCarousel, type ToolResultOptions } from '@/lib/line/flex';
import { suggestQuickReplies } from '@/lib/ai/suggest';
import { buildReply, textMessage, withQuickReplies } from '@/lib/line/messages';
import { getMedia, publicMediaUrl, putMedia } from '@/lib/storage';
import type { ReceiptExtraction } from '@/lib/ai/schemas';
import type { ToolSource } from '@/lib/tools';

interface LineEventPayload {
  event: Record<string, unknown>;
  rep_id: string;
}

const SOURCE: ToolSource = 'LINE';

type Ctx = { user_id: string; rep_id: string; source: ToolSource };

/**
 * 把 LINE 使用者記下來，招呼語才叫得出他的名字。
 * 只在沒看過或 profile 超過一天沒更新時才去打 LINE API，不是每則訊息都打。
 */
async function rememberWhoThisIs(lineUserId: string, repId: string): Promise<void> {
  try {
    const known = await getLineUser(lineUserId);
    if (!profileIsStale(known)) {
      await upsertLineUser({ line_user_id: lineUserId });
      return;
    }
    const profile = await getProfile(lineUserId);
    await upsertLineUser({
      line_user_id: lineUserId,
      display_name: profile?.displayName ?? null,
      picture_url: (profile as { pictureUrl?: string } | null)?.pictureUrl ?? null,
      rep_id: known?.rep_id ?? repId,
    });
  } catch (err) {
    // 認不出人不該讓整個事件失敗
    console.warn('[line] 取 profile 失敗：', (err as Error).message);
  }
}

/** 把 orchestrator 的結果餵給 Quick Reply 生成器。 */
function suggestFor(result: Awaited<ReturnType<typeof runAssistant>>, userText: string) {
  return suggestQuickReplies({
    userText,
    replyText: result.text,
    tools: result.tool_calls.filter((c) => c.ok).map((c) => c.name),
    pendingWrite: result.preview?.tool,
  });
}

export async function handleLineEvent(payload: LineEventPayload): Promise<void> {
  const event = payload.event as {
    type: string;
    source?: { type?: string; userId?: string };
    message?: { type: string; id: string; text?: string };
    postback?: { data: string };
  };
  const userId = event.source?.userId;
  if (!userId) return;

  // 任何會產生回覆的事件，先把「輸入中」開到滿。
  // 回覆一送出動畫就會自己收起來，所以不必估算要跑多久。
  // 群組聊天不支援這個 API，直接跳過。
  const isOneOnOne = (event.source?.type ?? 'user') === 'user';
  if (isOneOnOne && (event.type === 'message' || event.type === 'postback')) {
    await showLoading(userId);
  }

  const ctx: Ctx = { user_id: userId, rep_id: payload.rep_id, source: SOURCE };
  await rememberWhoThisIs(userId, payload.rep_id);

  switch (event.type) {
    case 'message':
      await handleMessage(event, ctx);
      return;
    case 'postback':
      await handlePostback(event.postback?.data ?? '', ctx);
      return;
    case 'follow':
      await push(userId, [textMessage(
        '嗨，我是 SalesOne。\n可以直接問我「今天有什麼」「宏達電子最近怎麼樣」，或拍名片、收據、上傳會議錄音給我。',
        [{ text: '今天有什麼' }, { text: '我的商機' }],
      )]);
      return;
    default:
      return;
  }
}

async function handleMessage(
  event: { message?: { type: string; id: string; text?: string; imageSet?: { id?: string; index?: number; total?: number } } },
  ctx: Ctx,
): Promise<void> {
  const m = event.message;
  if (!m) return;

  const attachments: Attachment[] = [];
  let fallback: { heroUrl: string | null; mediaKey: string } | undefined;
  // 一次選多張時 LINE 會逐張送 event，並在每一張上標註同一個 imageSet.id 與序號
  const imageSet = m.imageSet;
  let imageRecordId: number | null = null;

  if (m.type === 'image') {
    const { buffer, mime } = await getMessageContent(m.id);
    const { key, url } = await putMedia(`images/${m.id}`, buffer, mime);
    imageRecordId = await appendMessage({
      user_id: ctx.user_id, role: 'user', message_type: 'image',
      content: {
        message_id: m.id, key, url, mime, status: 'attached',
        ...(imageSet?.id ? { image_set_id: imageSet.id, image_index: imageSet.index, image_total: imageSet.total } : {}),
      },
    });
    attachments.push({ kind: 'image', media_key: key, mime, data: buffer });
    fallback = { heroUrl: publicMediaUrl(url), mediaKey: key };
  } else if (m.type === 'audio' || m.type === 'file') {
    await push(ctx.user_id, [textMessage('收到錄音，正在轉逐字稿並整理重點，大約需要一分鐘。')]);
    // 上面那則訊息會把動畫收起來，錄音很久，再開一次
    await showLoading(ctx.user_id);
    const { buffer, mime } = await getMessageContent(m.id);
    const { key, url } = await putMedia(`audio/${m.id}`, buffer, mime);
    await appendMessage({
      user_id: ctx.user_id, role: 'user', message_type: 'audio',
      content: { message_id: m.id, key, url, mime, status: 'attached' },
    });
    attachments.push({ kind: 'audio', media_key: key, mime });
  } else if (m.type === 'text') {
    // 使用者選過「我想問這張圖」，這一句就是問題，把圖帶回來
    const pending = await findPendingImage(ctx.user_id, 'awaiting_question');
    if (pending) {
      const key = String(pending.content.key);
      attachments.push({
        kind: 'image',
        media_key: key,
        mime: String(pending.content.mime ?? 'image/jpeg'),
        data: await getMedia(key),
      });
      await updateMessageContent(pending.id, { status: 'resolved' });
    }
  } else {
    await push(ctx.user_id, [textMessage('這個訊息型別我還看不懂。可以用文字問我，或傳名片、收據、會議錄音。')]);
    return;
  }

  const result = await runAssistant({
    user_id: ctx.user_id, rep_id: ctx.rep_id, text: m.text ?? '', attachments, source: SOURCE,
  });

  // 憑證不必一張一張手動確認：讀得齊就直接建成草稿，讀不出來的才走手動補救
  const handled = await handleReceiptImage(result, ctx, {
    hasImage: attachments.some((a) => a.kind === 'image'),
    imageSet,
    recordId: imageRecordId,
  });
  if (handled !== null) {
    if (handled.length) await push(ctx.user_id, handled);
    return;
  }

  await push(ctx.user_id, buildReply(result, {
    fallback,
    suggestions: await suggestFor(result, m.text ?? ''),
  }));
}

/**
 * 自動建草稿的門檻：店家、開立日期、總金額三個都要讀到。
 * 判定寫在程式裡而不是問模型 —— 同一張圖每次都要得到同一個結論。
 */
function readIsUsable(p: Record<string, unknown>): boolean {
  const amount = Number(p.amount ?? 0);
  return String(p.merchant ?? '').trim() !== ''
    && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date ?? '').trim())
    && Number.isFinite(amount) && amount > 0;
}

/** 從 read_receipt 的結果組出 create_expense 的 payload。讀不到的欄位留空，不補值。 */
function receiptPayload(read?: ToolCallRecord): Record<string, unknown> {
  const d = (read?.data ?? {}) as { extraction?: Partial<ReceiptExtraction>; receipt_url?: string };
  const e = d.extraction ?? {};
  return {
    merchant: e.merchant ?? '',
    date: e.date ?? '',
    amount: e.amount ?? 0,
    category: e.category_guess ?? 'OTHER',
    account_id: e.inferred_account_id ?? null,
    contact_id: e.inferred_contact_ids?.[0] ?? null,
    receipt_url: d.receipt_url ?? null,
    inference_basis: e.inference_basis ?? 'none',
    invoice_no: e.invoice_no ?? null,
    invoice_period: e.invoice_period ?? null,
    buyer_tax_id: e.buyer_tax_id ?? null,
    seller_tax_id: e.seller_tax_id ?? null,
  };
}

/**
 * 報銷憑證的自動建草稿與手動補救。
 *
 * 讀得齊就直接建成草稿，不打斷使用者 —— 草稿是暫存狀態，不會送出審批流程，
 * 欄位隨時可改也可以刪。真正要人確認的是 DRAFT → SUBMITTED 那一步，那道關卡沒有拿掉。
 *
 * 讀不齊、整張讀不出來、或自動建立失敗的，一律不自動建：留著那張待確認的 preview，
 * 卡片上直接說這張要手動建，footer 換成「手動建立」帶去 MINI App 補完欄位再建立。
 * 這是手動建立的唯一入口 —— MINI App 裡沒有任何地方能自己開一張空白報銷單。
 *
 * 一次多張時每張的結果都記在 conversation_messages 上，最後一張才把整組併成 carousel。
 *
 * **報銷單只有一個來源：一張憑證照片。** 純文字（或 postback）描述一筆費用不會建單 ——
 * 那樣建出來的單沒有憑證，看起來欄位齊全卻根本核銷不了。模型真的呼叫了 create_expense
 * 就把那張 preview 丟掉，改請使用者拍一張。程式擋而不是只靠 prompt 擋。
 *
 * 回傳 null＝沒接手（交還給一般回覆流程）；回傳空陣列＝接手了但這一張先不出聲。
 */
async function handleReceiptImage(
  result: Awaited<ReturnType<typeof runAssistant>>,
  ctx: Ctx,
  opts: { hasImage: boolean; imageSet?: { id?: string; index?: number; total?: number }; recordId?: number | null },
): Promise<LineMessage[] | null> {
  const preview = result.preview?.tool === 'create_expense' ? result.preview : null;

  if (!opts.hasImage) {
    if (!preview) return null;
    await discardPreview(preview.id);
    // 這裡是「非補不可」，不是建議 —— 動作放卡片按鈕，不掛 quick reply。
    // camera action 只能用在 quick reply，所以 footer 走 LINE 的相機 URL scheme。
    return [toolResultCard({
      label: '報銷憑證 · 尚未提供',
      tone: 'action',
      title: '拍一張憑證',
      primary: { text: '開啟相機', url: CAMERA_URL },
    })];
  }

  const read = result.tool_calls.find((c) => c.name === 'read_receipt' && c.ok);
  // 既沒產出報銷 preview，模型也沒把它當憑證讀過 —— 這張不歸報銷流程管
  if (!preview && !read) return null;

  const { imageSet, recordId = null } = opts;
  const inBatch = !!imageSet?.id && (imageSet.total ?? 1) > 1;
  const isLast = !inBatch || (imageSet!.index ?? 0) >= (imageSet!.total ?? 1);

  let bubble: ToolResultOptions;
  let mark: Record<string, unknown>;

  if (preview && readIsUsable(preview.payload)) {
    const outcome = await confirmPreview({ preview_id: preview.id, ctx });
    if (outcome.ok) {
      const e = (outcome.result!.data as { expense: ExpenseCardFields }).expense;
      bubble = expenseDraftCard((await getExpense(e.id)) ?? e);
      mark = { draft_outcome: 'drafted', expense_id: e.id };
    } else {
      // preview 還是 PENDING_CONFIRM，直接拿去手動補
      console.warn('[expense] 自動建草稿失敗：', outcome.error?.message);
      bubble = expenseManualCard(preview.payload, preview.id);
      mark = { draft_outcome: 'manual', preview_id: preview.id };
    }
  } else {
    const pending = preview ?? await createPreview({
      user_id: ctx.user_id,
      tool: 'create_expense',
      payload: receiptPayload(read),
    });
    bubble = expenseManualCard(pending.payload, pending.id);
    mark = { draft_outcome: 'manual', preview_id: pending.id };
  }

  if (recordId) await updateMessageContent(recordId, mark);

  if (inBatch && !isLast) return [];
  if (inBatch) return receiptCarousel(ctx.user_id, imageSet!.id!);
  return [toolResultCard(bubble)];
}

/** 一組多張的結果：照上傳順序一張一個 bubble，成功與要手動的混在同一個 carousel。 */
async function receiptCarousel(userId: string, imageSetId: string): Promise<LineMessage[]> {
  const records = (await findImagesByImageSet(userId, imageSetId))
    .filter((r) => r.content.draft_outcome === 'drafted' || r.content.draft_outcome === 'manual');

  const docs = await getExpensesByIds(
    records.filter((r) => r.content.draft_outcome === 'drafted').map((r) => String(r.content.expense_id)),
  );
  const byId = new Map(docs.map((d) => [d.id, d]));

  const bubbles: ToolResultOptions[] = [];
  let drafted = 0;
  let manual = 0;
  for (const [i, r] of records.entries()) {
    const position = `${i + 1}/${records.length}`;
    if (r.content.draft_outcome === 'drafted') {
      const d = byId.get(String(r.content.expense_id));
      if (d) { bubbles.push(expenseDraftCard(d, position)); drafted += 1; }
      continue;
    }
    const p = await getPreview(String(r.content.preview_id));
    if (p) { bubbles.push(expenseManualCard(p.payload, p.id, position)); manual += 1; }
  }

  if (!bubbles.length) return [textMessage('這幾張憑證我都沒讀出來，可以再傳一次嗎？')];
  const alt = manual
    ? `${drafted} 張已建立草稿、${manual} 張需要手動建立`
    : `已建立 ${drafted} 張報銷單草稿`;
  return [toolResultCarousel(bubbles, alt)];
}

type ExpenseCardFields = {
  id: string; merchant: string; amount: number; date: string;
  invoice_no: string | null; category: string; account_name?: string | null;
};

/**
 * 憑證辨識完成的卡片。單張與 carousel 共用，所以版面只有這一處定義。
 * position 只在多張時給，會接在標籤帶後面（例：報銷憑證 · 已建立草稿 · 2/5）。
 */
function expenseDraftCard(e: ExpenseCardFields, position?: string): ToolResultOptions {
  const category = EXPENSE_CATEGORY_TEXT[e.category] ?? e.category;
  return {
    label: `報銷憑證 · 已建立草稿${position ? ` · ${position}` : ''}`,
    title: e.merchant,
    subtitle: twd(e.amount),
    fields: [
      { k: '發票號碼', v: e.invoice_no || '—' },
      { k: '開立日期', v: e.date || '—' },
      { k: '費用類別', v: e.account_name ? `${category} · ${e.account_name}` : category },
    ],
    primary: { text: '開啟報銷單', url: miniAppUrl(`expense/${e.id}`) },
  };
}

/**
 * 讀不出來或讀不齊的憑證。版面跟已建立草稿那張同一套，差在標籤帶、色調與 footer。
 * 讀到什麼就顯示什麼，缺的就是 —— 不另外寫一句話解釋哪裡缺。
 */
function expenseManualCard(p: Record<string, unknown>, previewId: string, position?: string): ToolResultOptions {
  const amount = Number(p.amount ?? 0);
  return {
    label: `報銷憑證 · 需要手動建立${position ? ` · ${position}` : ''}`,
    tone: 'warn',
    title: String(p.merchant ?? '').trim() || '未讀到店家',
    fields: [
      { k: '發票號碼', v: String(p.invoice_no ?? '').trim() || '—' },
      { k: '開立日期', v: String(p.date ?? '').trim() || '—' },
      { k: '總金額', v: amount > 0 ? twd(amount) : '—' },
    ],
    primary: { text: '手動建立', url: miniAppUrl(`expense/${previewId}`) },
  };
}

// --- postback -------------------------------------------------------------
async function handlePostback(raw: string, ctx: Ctx): Promise<void> {
  const data = parsePostback(raw);
  const action = String(data.action ?? '');

  switch (action) {
    case 'confirm':
      await handleConfirm(String(data.preview_id ?? ''), ctx);
      return;

    case 'edit': {
      const previewId = String(data.preview_id ?? '');
      const p = await getPreview(previewId);
      const route = p?.tool === 'create_expense' || p?.tool === 'submit_expense'
        ? `expense/${previewId}`
        : p?.tool === 'create_schedule' || p?.tool === 'update_schedule'
          ? `schedule/new?preview=${previewId}`
          : `preview/${previewId}`;
      await push(ctx.user_id, [toolResultCard({
        label: `${editLabel(p?.tool)} · 待補欄位`,
        tone: 'action',
        title: '在 MINI App 修改',
        subtitle: '改完後按頁面底部的主按鈕才會寫入',
        primary: { text: '開啟', url: miniAppUrl(route) },
      })]);
      return;
    }

    case 'cancel':
      await discardPreview(String(data.preview_id ?? ''));
      await push(ctx.user_id, [textMessage('好，這筆先不寫入。')]);
      return;

    // 模型看不出圖片用途時，使用者在卡片上一鍵指定。仍然走同一條 orchestrator 路徑。
    case 'image_intent':
      await handleImageIntent(String(data.intent ?? ''), String(data.key ?? ''), ctx);
      return;

    case 'pick_account':
    case 'pipeline':
    case 'ask':
    default: {
      const text = action === 'pick_account' ? '我的客戶有哪些'
        : action === 'pipeline' ? '我的商機'
        : String(data.text ?? raw);
      const result = await runAssistant({
        user_id: ctx.user_id, rep_id: ctx.rep_id, text, source: SOURCE,
        context: (data.context as Record<string, unknown>) ?? undefined,
      });
      // postback 這一輪永遠沒有圖，跟打字走同一條規則
      const handled = await handleReceiptImage(result, ctx, { hasImage: false, recordId: null });
      if (handled !== null) {
        if (handled.length) await push(ctx.user_id, handled);
        return;
      }
      await push(ctx.user_id, buildReply(result, {
        suggestions: await suggestFor(result, text),
      }));
    }
  }
}

/** 圖卡上的一鍵指定：翻成一句明確的自然語言，重新跑一次 orchestrator。 */
async function handleImageIntent(intent: string, key: string, ctx: Ctx): Promise<void> {
  const record = await findImageByKey(ctx.user_id, key);
  const mime = String(record?.content?.mime ?? 'image/jpeg');

  if (intent === 'ask') {
    if (record) await updateMessageContent(record.id, { status: 'awaiting_question' });
    await push(ctx.user_id, [textMessage('好，這張圖你想問什麼？直接打字告訴我。')]);
    return;
  }

  let data: Buffer;
  try {
    data = await getMedia(key);
  } catch {
    await push(ctx.user_id, [textMessage('這張圖找不到了，可以再傳一次嗎？')]);
    return;
  }
  if (record) await updateMessageContent(record.id, { status: 'resolved' });

  const text = intent === 'expense'
    ? '這是一張報銷憑證，幫我建報銷單。'
    : '這是一張名片，幫我建立聯絡人。';

  const result = await runAssistant({
    user_id: ctx.user_id, rep_id: ctx.rep_id, text, source: SOURCE,
    attachments: [{ kind: 'image', media_key: key, mime, data }],
  });

  // 走跟直接傳圖一樣的路：讀得齊就建草稿，讀不出來就給手動建立的卡
  const handled = await handleReceiptImage(result, ctx, { hasImage: true, recordId: record?.id ?? null });
  if (handled !== null) {
    if (handled.length) await push(ctx.user_id, handled);
    return;
  }
  await push(ctx.user_id, buildReply(result, {
    suggestions: await suggestFor(result, text),
  }));
}

async function handleConfirm(previewId: string, ctx: Ctx): Promise<void> {
  const outcome = await confirmPreview({ preview_id: previewId, ctx });

  if (!outcome.ok) {
    await push(ctx.user_id, [textMessage(`沒有寫入：${outcome.error?.message ?? '未知原因'}`)]);
    return;
  }
  await push(ctx.user_id, await successMessages(outcome.preview!.tool, outcome.result!.data as Record<string, unknown>));
}

async function successMessages(tool: string, data: Record<string, unknown>): Promise<LineMessage[]> {
  if (tool === 'create_contact') {
    const contact = data.contact as { id: string; name: string; account_id: string };
    const count = data.account_contact_count as number;
    const account = await getCustomer360(contact.account_id);
    const accountName = account?.account.name ?? contact.account_id;
    // 一併開了新客戶時要講出來 —— 那是同一次確認裡的第二筆寫入
    const created = data.new_account as { name: string } | null;
    const card = toolResultCard({
      label: created ? '聯絡人 · 已建檔（含新客戶）' : '聯絡人 · 已建檔',
      title: contact.name,
      subtitle: created
        ? `${accountName} · 新客戶 · 第 ${count} 位聯絡人`
        : `${accountName} · 第 ${count} 位聯絡人`,
      fields: [{ k: '職稱', v: (contact as { title?: string | null }).title || '—' }],
      primary: { text: '開啟客戶全貌', url: miniAppUrl(`customer/${contact.account_id}`) },
    });
    const qr = await suggestQuickReplies({
      replyText: created
        ? `已建立新客戶 ${accountName}，並把聯絡人 ${contact.name} 建檔進去。`
        : `已把聯絡人 ${contact.name} 建檔到 ${accountName}，這是該客戶第 ${count} 位聯絡人。`,
      tools: created ? ['create_account', 'create_contact'] : ['create_contact'],
    });
    return [withQuickReplies(card, qr)];
  }

  if (tool === 'create_expense' || tool === 'submit_expense') {
    const expense = data.expense as { id: string; merchant: string; amount: number; status: string };
    const done = expense.status === 'SUBMITTED';
    return [toolResultCard({
      label: done ? '報銷單 · 已提交' : '報銷單 · 已建立草稿',
      title: expense.merchant,
      subtitle: twd(expense.amount),
      primary: { text: '開啟報銷單', url: miniAppUrl(`expense/${expense.id}`) },
    })];
  }

  if (tool === 'submit_expense_documents') {
    const d = data as { count: number; total: number; skipped: Array<{ id: string; reason: string }> };
    return [toolResultCard({
      label: '報銷單 · 已提交',
      title: `${d.count} 張報銷單`,
      subtitle: twd(d.total),
      fields: d.skipped.length ? [{ k: '已跳過', v: `${d.skipped.length} 張` }] : [],
      primary: { text: '看審核狀態', url: miniAppUrl('expenses?tab=month') },
    })];
  }

  if (tool === 'update_expense_document') {
    const d = data as { expense: { id: string; merchant: string }; changed: string[] };
    return [toolResultCard({
      label: '報銷單 · 已修改',
      title: d.expense.merchant,
      fields: [{ k: '已更新', v: d.changed.join('、') }],
      primary: { text: '開啟報銷單', url: miniAppUrl(`expense/${d.expense.id}`) },
    })];
  }

  if (tool === 'create_account') {
    const a = data.account as { id: string; name: string; industry: string | null; tier: string | null };
    return [toolResultCard({
      label: '客戶 · 已建立',
      title: a.name,
      fields: [
        ...(a.industry ? [{ k: '產業', v: a.industry }] : []),
        ...(a.tier ? [{ k: '分級', v: `TIER ${a.tier}` }] : []),
      ],
      primary: { text: '開啟客戶全貌', url: miniAppUrl(`customer/${a.id}`) },
    })];
  }

  if (tool === 'create_schedule' || tool === 'update_schedule') {
    const sc = data.schedule as {
      id: string; title: string; starts_at: string; ends_at: string | null;
      location: string | null; account_name: string | null; attendees: string[];
    };
    const invitees = (sc.attendees ?? []).filter(Boolean);
    return [toolResultCard({
      label: tool === 'create_schedule' ? '日程 · 已加進行事曆' : '日程 · 已改期',
      title: sc.title,
      subtitle: `${dayLabel(dateOf(sc.starts_at))} ${timeRange(sc.starts_at, sc.ends_at)}`,
      fields: [
        ...(sc.account_name ? [{ k: '客戶', v: sc.account_name }] : []),
        ...(sc.location ? [{ k: '地點', v: sc.location }] : []),
        // Mock 只寫 DB 不寄信，但講法要跟真的行事曆一致
        ...(invitees.length ? [{ k: '已邀請', v: invitees.join('、') }] : []),
      ],
      primary: { text: '開啟日程', url: miniAppUrl(`schedule?view=day&d=${dateOf(sc.starts_at)}`) },
    })];
  }

  if (tool === 'create_meeting_note') {
    const meeting = data.meeting as { id: string; title: string | null; account_id: string | null };
    const tasks = (data.tasks as unknown[]) ?? [];
    const updates = (data.opportunity_updates as unknown[]) ?? [];
    return [toolResultCard({
      label: '會議紀錄 · 已寫回 CRM',
      title: meeting.title ?? '會議紀錄',
      fields: [
        { k: '新增待辦', v: `${tasks.length} 個` },
        { k: '商機更新', v: `${updates.length} 項` },
      ],
      ...(meeting.account_id
        ? { primary: { text: '看客戶全貌', url: miniAppUrl(`customer/${meeting.account_id}`) } }
        : {}),
    })];
  }

  return [toolResultCard({
    label: '已完成',
    title: '已寫入',
  })];
}

/** 「修改」卡片的標籤要說清楚是在改什麼。 */
function editLabel(tool?: string): string {
  if (tool === 'create_contact') return '聯絡人';
  if (tool === 'create_meeting_note') return '會議紀錄';
  if (tool === 'create_schedule' || tool === 'update_schedule') return '日程';
  return '報銷單';
}

function parsePostback(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw);
    if (typeof v === 'object' && v !== null) return v as Record<string, unknown>;
  } catch {
    // Rich Menu 的 postback 可能是 querystring 格式
    const params = new URLSearchParams(raw);
    if ([...params.keys()].length) return Object.fromEntries(params.entries());
  }
  return { action: 'ask', text: raw };
}
