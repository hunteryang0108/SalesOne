import type { OrderStatus, OpportunityStage } from '@/types/domain';

/**
 * 狀態一律講人話。畫面與對話都不出現 PARTIAL_SHIPPED 這種欄位值 ——
 * 唯二的例外是訂單編號（SO-2026080018，那是業務單據）與 Pipeline 卡下方的 stage 圖例。
 */
export const ORDER_STATUS_TEXT: Record<OrderStatus, string> = {
  CONFIRMED: '已確認尚未出貨',
  PARTIAL_SHIPPED: '部分出貨',
  SHIPPED: '已出貨完成',
  DELAYED: '延遲',
  CANCELLED: '已取消',
};

/** 卡片上的短標籤，塞得進一格。 */
export const ORDER_STATUS_TAG: Record<string, string> = {
  CONFIRMED: '已確認',
  PARTIAL_SHIPPED: '部分出貨',
  SHIPPED: '已出貨',
  DELAYED: '延遲',
  CANCELLED: '已取消',
};

export const STAGE_ORDER: OpportunityStage[] = ['QUALIFY', 'PROPOSAL', 'NEGOTIATION', 'CLOSING'];

export const STAGE_TEXT: Record<string, string> = {
  QUALIFY: '評估中',
  PROPOSAL: '提案中',
  NEGOTIATION: '議價中',
  CLOSING: '結案中',
  WON: '已成交',
  LOST: '已失單',
};

/** 會議紀錄的狀態。PENDING_CONFIRM 是 preview 還沒確認。 */
export const MEETING_STATUS_TEXT: Record<string, string> = {
  PENDING_CONFIRM: '待確認',
  CONFIRMED: '已寫入',
};

export const EXPENSE_CATEGORY_TEXT: Record<string, string> = {
  MEAL: '客戶招待',
  TRANSPORT: '交通',
  GIFT: '禮品',
  OTHER: '其他',
};

/**
 * 報銷單的狀態用詞。
 *
 * 這個功能模擬的是「把單據拋進公司的財務報銷審批流程」，所以一律用那套詞彙：
 * 單據叫**報銷單**，還沒送出的叫**草稿**（不要再出現「待送出」這種同義詞），
 * 送出審批流程之後叫**審核中**，結果是**已核准**或**已退回**。
 */
export const EXPENSE_STATUS_TEXT: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '審核中',
  APPROVED: '已核准',
  REJECTED: '已退回',
};

/** 已經送出審批流程、等結果或已有結果的狀態。 */
export const REVIEWED_STATUSES = ['APPROVED', 'REJECTED'] as const;

export const EXPENSE_STATUS_TONE: Record<string, 'ink' | 'action' | 'warn'> = {
  DRAFT: 'warn',
  SUBMITTED: 'action',
  APPROVED: 'ink',
  REJECTED: 'warn',
};

/** 異議類型的中文說法。 */
export const OBJECTION_TEXT: Record<string, string> = {
  PRICE: '價格',
  LEAD_TIME: '交期',
  COMPLIANCE: '法遵文件',
  SWITCHING_COST: '換品牌成本',
  TERMS: '付款條件',
};
