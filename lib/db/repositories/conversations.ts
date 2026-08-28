import { q } from '@/lib/db/client';

// 給模型的對話脈絡不在這裡組 —— 見 lib/ai/context.ts（焦點 + 最近幾輪原文）。

export interface ConversationMessage {
  id: number;
  user_id: string;
  role: 'user' | 'assistant' | 'system';
  message_type: 'text' | 'image' | 'audio' | 'postback';
  content: Record<string, unknown>;
  created_at: string;
}

export async function appendMessage(m: {
  user_id: string; role: ConversationMessage['role'];
  message_type: ConversationMessage['message_type']; content: Record<string, unknown>;
}): Promise<number> {
  const rows = await q<{ id: number }>(
    'insert into conversation_messages (user_id, role, message_type, content) values ($1,$2,$3,$4) returning id',
    [m.user_id, m.role, m.message_type, JSON.stringify(m.content)],
  );
  return rows[0].id;
}


/** 併入 content 的部分欄位（用來標記圖片的 intent 狀態）。 */
export async function updateMessageContent(id: number, patch: Record<string, unknown>): Promise<void> {
  await q('update conversation_messages set content = content || $2::jsonb where id = $1', [id, JSON.stringify(patch)]);
}

/**
 * 找這個使用者最近一張還在等待用途的圖片。
 * status: 'awaiting_intent'（還沒選）| 'awaiting_question'（選了「問問題」，等下一句話）
 */
export async function findPendingImage(
  userId: string,
  status: 'awaiting_intent' | 'awaiting_question',
  withinMinutes = 30,
): Promise<ConversationMessage | null> {
  const rows = await q<ConversationMessage>(
    `select * from conversation_messages
     where user_id = $1 and message_type = 'image' and content->>'status' = $2
       and created_at > now() - ($3 || ' minutes')::interval
     order by id desc limit 1`,
    [userId, status, String(withinMinutes)],
  );
  return rows[0] ?? null;
}

/** 用 media key 精準取回那一則圖片訊息（postback 一定會帶 key）。 */
export async function findImageByKey(userId: string, key: string): Promise<ConversationMessage | null> {
  const rows = await q<ConversationMessage>(
    `select * from conversation_messages
     where user_id = $1 and message_type = 'image' and content->>'key' = $2
     order by id desc limit 1`,
    [userId, key],
  );
  return rows[0] ?? null;
}

/** 同一次多選上傳的所有圖片。LINE 會在每張圖上帶同一個 imageSet.id。 */
export async function findImagesByImageSet(userId: string, imageSetId: string): Promise<ConversationMessage[]> {
  return q<ConversationMessage>(
    `select * from conversation_messages
     where user_id = $1 and message_type = 'image' and content->>'image_set_id' = $2
     order by id asc`,
    [userId, imageSetId],
  );
}
