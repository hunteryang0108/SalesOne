/**
 * Quick Reply 由模型生成，不是寫死的規則表。
 *
 * 為什麼另外呼叫一次而不是併進主回合：主回合掛著 tools，
 * 沒辦法同時要求結構化輸出。這一支輸入很小（使用者問句 + Bot 回覆 + tool 名稱），
 * 跑得快；失敗就回空陣列，聊天室裡少幾顆按鈕而已，不該讓整則回覆掛掉。
 */
import { quickReplySuggestions, type QuickReplySuggestions } from './schemas';
import { provider } from './provider';

export interface Suggestion {
  label: string;
  kind: 'ask' | 'camera';
  text: string;
}

const MAX = 3;

const PROMPT = [
  '你是 LINE 業務助理的介面設計者。看完這一輪對話，給使用者接下來最可能想做的 2–3 件事，',
  '會變成聊天室輸入框上方的 Quick Reply 按鈕。',
  '',
  '規則：',
  '- 繁體中文。label 是按鈕上的字，最多 8 個字，用動詞開頭。',
  '- kind=ask 時，text 是使用者按下去等於送出的**完整句子**，要能單獨成立（不能只寫「AR」）。',
  '',
  '**Quick Reply 是「你接下來也許想做這些」，不是「你必須做這個」。**',
  '- Bot 在**明確要求**使用者補資料時（說了少什麼、非給不可才能繼續），',
  '  **一顆按鈕都不要給** —— 那種場合的動作由卡片上的按鈕負責，這裡再放一次只是重複。',
  '- kind=camera 會直接叫出相機，**只在「建議」的場合給**：Bot 在介紹自己能做什麼、',
  '  或提到「也可以傳照片給我」這種可做可不做的時候。要求補件時不要給。',
  '- 只能用這一輪對話裡已經出現過的名詞（客戶名、單號、金額）。**不准自己編任何企業資料。**',
  '- 不要重複 Bot 剛講完的內容，要往下一步走。',
  '- 不要出現「好的」「知道了」這種沒有動作的按鈕。',
  '- 想不出有意義的下一步就回空陣列，寧可沒有按鈕也不要塞垃圾。',
].join('\n');

export async function suggestQuickReplies(input: {
  /** 使用者這一輪說了什麼。傳圖或按鈕觸發時可以留空。 */
  userText?: string;
  /** Bot 這一輪回了什麼（或剛完成了什麼）。 */
  replyText: string;
  /** 這一輪成功呼叫過的 tool 名稱。 */
  tools?: string[];
  /** 有待確認的寫入時給 tool 名稱。 */
  pendingWrite?: string;
}): Promise<Suggestion[]> {
  const tools = [...new Set(input.tools ?? [])];
  const context = [
    input.userText?.trim() ? `使用者說：${input.userText.trim().slice(0, 300)}` : '使用者沒有打字（傳了圖片或按了按鈕）。',
    `Bot 回覆：${input.replyText.slice(0, 600)}`,
    tools.length ? `這一輪查過：${tools.join('、')}` : '這一輪沒有查任何資料。',
    input.pendingWrite ? `有一筆待使用者確認的寫入：${input.pendingWrite}` : '',
  ].filter(Boolean).join('\n');

  try {
    const out = await (await provider()).structured<QuickReplySuggestions>({
      instructions: PROMPT,
      schemaName: 'quick_reply_suggestions',
      schema: quickReplySuggestions,
      reasoning: 'none',
      turns: [{ role: 'user', parts: [{ type: 'text', text: context }] }],
    });
    return (out.suggestions ?? [])
      .filter((s) => s.label?.trim())
      .slice(0, MAX)
      .map((s) => ({ label: s.label.trim(), kind: s.kind, text: (s.text ?? '').trim() }));
  } catch (err) {
    console.warn('[suggest] quick reply 生成失敗：', (err as Error).message);
    return [];
  }
}
