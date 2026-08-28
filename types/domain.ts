// 企業資料的正規型別。所有欄位命名對齊 SPEC.md §5 的 DDL。
// 金額一律整數（TWD 元），日期一律 'YYYY-MM-DD'，時區 Asia/Taipei。

export type Tier = 'A' | 'B' | 'C';
export type OpportunityStage = 'QUALIFY' | 'PROPOSAL' | 'NEGOTIATION' | 'CLOSING' | 'WON' | 'LOST';
export type OrderStatus = 'CONFIRMED' | 'PARTIAL_SHIPPED' | 'SHIPPED' | 'DELAYED' | 'CANCELLED';
export type ExpenseStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type ExpenseCategory = 'MEAL' | 'TRANSPORT' | 'GIFT' | 'OTHER';
export type TaskStatus = 'OPEN' | 'DONE';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type PreviewStatus = 'DRAFT' | 'PENDING_CONFIRM' | 'COMMITTED' | 'DISCARDED';
export type KnowledgeType = 'CASE' | 'PRODUCT' | 'FAQ' | 'BATTLE_CARD';

export interface SalesRep {
  id: string;
  name: string;
  line_user_id: string | null;
  role: string | null;
}

export interface Account {
  id: string;
  name: string;
  industry: string | null;
  tier: Tier | null;
  owner_id: string | null;
  revenue_ytd: number;
  ar_balance: number;
  ar_overdue_days: number;
}

export interface Contact {
  id: string;
  account_id: string;
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  /** 'decision maker' 等角色註記（schema.sql 的 §5 外追加欄位）。 */
  role_note: string | null;
  created_at: string;
}

export interface Opportunity {
  id: string;
  account_id: string;
  name: string;
  amount: number;
  stage: OpportunityStage;
  probability: number;
  close_date: string | null;
  competitor: string | null;
  risk: RiskLevel | null;
}

export interface Order {
  id: string;
  account_id: string;
  order_no: string;
  amount: number;
  status: OrderStatus;
  delivery_date: string | null;
  shipped_percentage: number;
}

export interface ActionItem {
  title: string;
  owner: 'me' | 'customer';
  due_date: string | null;
  status?: TaskStatus;
}

export type MeetingStatus = 'SCHEDULED' | 'PENDING_CONFIRM' | 'CONFIRMED';

export interface Meeting {
  id: string;
  account_id: string;
  date: string;
  summary: string | null;
  transcript: string | null;
  action_items: ActionItem[];
  /** 以下為 schema.sql 的 §5 外追加欄位。 */
  title: string | null;
  start_time: string | null;
  duration_min: number | null;
  attendees: string[];
  status: MeetingStatus;
}

export type ScheduleKind = 'VISIT' | 'ONLINE' | 'INTERNAL' | 'TASK';
/** 這筆事件怎麼進到行事曆的。CALENDAR＝行事曆上原本就有的邀請，organizer 是對方。 */
export type ScheduleOrigin = 'LINE' | 'MINI_APP' | 'CALENDAR';

/**
 * 公司行事曆上的一筆事件。
 *
 * 沒有「同步」的概念 —— 這張表就是行事曆本身（MVP 以 Mock 實作），
 * 所以不會有 sync_status / synced_at 這種欄位。見 SPEC.md §1「日程規則」。
 */
export interface Schedule {
  id: string;
  owner_id: string;
  title: string;
  kind: ScheduleKind;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  account_id: string | null;
  opportunity_id: string | null;
  /** 這場拜訪產生的報銷單／會議紀錄，由 bot 建立時回填。 */
  expense_id: string | null;
  meeting_id: string | null;
  attendees: string[];
  calendar_id: string | null;
  external_id: string | null;
  /** 會議發起人。CALENDAR 來源時是對方的名字。 */
  organizer: string | null;
  note: string | null;
  created_via: ScheduleOrigin;
}

export interface Expense {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  account_id: string | null;
  contact_id: string | null;
  status: ExpenseStatus;
  receipt_url: string | null;
  /** 以下為 schema.sql 的 §5 外追加欄位。 */
  note: string | null;
  inference_basis: string | null;
  /** 台灣統一發票欄位。辨識得到就填，讀不到留白讓人在 Draft 補。 */
  invoice_no: string | null;
  invoice_period: string | null;
  buyer_tax_id: string | null;
  seller_tax_id: string | null;
  /** 報銷審核（模擬與外部審批流程連動）。 */
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewer: string | null;
  review_note: string | null;
}

export interface Task {
  id: string;
  owner_id: string;
  account_id: string | null;
  title: string;
  due_date: string | null;
  status: TaskStatus;
}

export interface KnowledgeDoc {
  id: string;
  type: KnowledgeType;
  industry: string | null;
  product: string | null;
  title: string;
  content: string;
  tags: string[];
}

export type ObjectionType = 'PRICE' | 'LEAD_TIME' | 'COMPLIANCE' | 'SWITCHING_COST' | 'TERMS';

/**
 * 銷售成功案例（異議處理）。
 *
 * 每個欄位都是結構化的，因為查詢結果必須帶出處 —— 客戶名、日期、負責業務、
 * 結果數字都要能原樣引用，不能讓模型從一段敘述裡自己挖。
 */
export interface SalesCase {
  id: string;
  customer_name: string;
  customer_type: string | null;
  date: string;
  owner_rep: string | null;
  objection_type: ObjectionType;
  objection_detail: string;
  approach: string;
  outcome: string;
  /** 年營收或合約金額（TWD 整數）。案例沒講就是 null，不要補一個數字上去。 */
  deal_value: number | null;
  keywords: string[];
  /** 全部是模擬資料。只標在資料層，畫面不顯示。 */
  is_mock: boolean;
}

export interface Preview {
  id: string;
  user_id: string;
  tool: string;
  payload: Record<string, unknown>;
  needs_user_input: string[];
  status: PreviewStatus;
  expires_at: string;
  created_at: string;
}

export interface DemoEvent {
  id: number;
  tool: string;
  target: string | null;
  source: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

/** get_customer_360 與 GET /api/customer/:id 共用的回傳形狀。 */
export interface Customer360 {
  account: Account;
  owner: SalesRep | null;
  contacts: Contact[];
  opportunities: Opportunity[];
  orders: Order[];
  meetings: Meeting[];
  ar: { balance: number; overdue_days: number; overdue_amount: number };
  pipeline_total: number;
}

export type AlertKind = 'AR_OVERDUE' | 'ORDER_DELAYED' | 'OPP_RISK' | 'EXPENSE_DRAFT';

export interface Alert {
  kind: AlertKind;
  account_id: string;
  account_name: string;
  title: string;
  /** 卡片右側的關鍵數字，例：'42 天'、'70%'。 */
  metric: string;
  detail: string;
}

export interface TodayBrief {
  date: string;
  rep: SalesRep | null;
  /** 當天的行事曆。看板時間軸與日程頁讀的是同一份 `schedules`。 */
  schedule: Array<{
    id: string;
    time: string;
    ends: string | null;
    kind: ScheduleKind;
    account_id: string | null;
    account_name: string | null;
    title: string;
    location: string | null;
    meeting_id: string | null;
    organizer: string | null;
  }>;
  tasks: Task[];
  alerts: Alert[];
}
