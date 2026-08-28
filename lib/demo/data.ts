/**
 * Mock 企業世界的固定資料。
 *
 * SPEC.md §7 指定的數字（acc_007 / acc_003 / 群豐、opp_015、SO-2026080018、rep 陳志豪、
 * 示範日 2026-08-19）必須照抄，Demo 講稿與設計稿截圖都對得上。改動前先確認講稿。
 */
import type {
  Account, Contact, Expense, Meeting, Opportunity, Order, SalesRep, Schedule, Task,
} from '@/types/domain';

export const DEMO_DATE = '2026-08-19';
export const DEMO_REP_ID = 'rep_001';

export type ScenarioKey =
  | 'normal_day'
  | 'high_risk_pipeline'
  | 'delayed_order'
  | 'before_customer_visit'
  | 'month_end_closing';

export const SCENARIOS: Array<{ key: ScenarioKey; name: string }> = [
  { key: 'normal_day', name: 'Normal Day' },
  { key: 'high_risk_pipeline', name: 'High-risk Pipeline' },
  { key: 'delayed_order', name: 'Delayed Order' },
  { key: 'before_customer_visit', name: 'Before Customer Visit' },
  { key: 'month_end_closing', name: 'Month-end Closing' },
];

export const salesReps: SalesRep[] = [
  { id: 'rep_001', name: '陳志豪', line_user_id: process.env.DEMO_LINE_USER_ID ?? null, role: 'Account Executive' },
  { id: 'rep_002', name: '楊淑婷', line_user_id: null, role: 'Account Executive' },
];

export const accounts: Account[] = [
  { id: 'acc_001', name: '群豐工業', industry: '金屬加工', tier: 'B', owner_id: 'rep_001', revenue_ytd: 9_600_000, ar_balance: 1_240_000, ar_overdue_days: 42 },
  { id: 'acc_002', name: '永信化工', industry: '化工', tier: 'B', owner_id: 'rep_001', revenue_ytd: 7_300_000, ar_balance: 850_000, ar_overdue_days: 0 },
  { id: 'acc_003', name: '台達精密', industry: '精密機械', tier: 'A', owner_id: 'rep_001', revenue_ytd: 24_200_000, ar_balance: 3_600_000, ar_overdue_days: 0 },
  { id: 'acc_004', name: '中鋼機械', industry: '鋼鐵', tier: 'A', owner_id: 'rep_001', revenue_ytd: 31_500_000, ar_balance: 5_200_000, ar_overdue_days: 12 },
  { id: 'acc_005', name: '順昌紡織', industry: '紡織', tier: 'C', owner_id: 'rep_002', revenue_ytd: 3_200_000, ar_balance: 420_000, ar_overdue_days: 0 },
  { id: 'acc_006', name: '元大食品', industry: '食品', tier: 'C', owner_id: 'rep_001', revenue_ytd: 4_800_000, ar_balance: 610_000, ar_overdue_days: 5 },
  { id: 'acc_007', name: '宏達電子', industry: '電子製造', tier: 'A', owner_id: 'rep_001', revenue_ytd: 18_400_000, ar_balance: 2_100_000, ar_overdue_days: 0 },
  { id: 'acc_008', name: '昇陽光電', industry: '光電', tier: 'B', owner_id: 'rep_001', revenue_ytd: 12_900_000, ar_balance: 1_750_000, ar_overdue_days: 0 },
];

type SeedContact = Omit<Contact, 'created_at'> & { created_at?: string };

/** 18 筆。acc_007 只有 3 筆 —— Flow B 建檔後才會變成「第 4 位聯絡人」。 */
export const contacts: SeedContact[] = [
  { id: 'con_001', account_id: 'acc_001', name: '林振傑', title: '廠長', email: 'cj.lin@qunfeng.com.tw', phone: '03-3567-118', source: 'seed', role_note: '決策者' },
  { id: 'con_002', account_id: 'acc_001', name: '黃淑芬', title: '會計主任', email: 'sf.huang@qunfeng.com.tw', phone: '03-3567-124', source: 'seed', role_note: null },
  { id: 'con_005', account_id: 'acc_002', name: '鄭偉倫', title: '製程工程師', email: 'wl.cheng@yongxin-chem.com', phone: '04-2681-330', source: 'seed', role_note: null },
  { id: 'con_006', account_id: 'acc_002', name: '許雅雯', title: '採購專員', email: 'yw.hsu@yongxin-chem.com', phone: '04-2681-335', source: 'seed', role_note: null },
  { id: 'con_010', account_id: 'acc_003', name: '林建良', title: '採購課長', email: 'jl.lin@delta-precision.com', phone: '03-4521-770', source: 'seed', role_note: '決策者' },
  { id: 'con_011', account_id: 'acc_003', name: '吳美慧', title: '生管副理', email: 'mh.wu@delta-precision.com', phone: '03-4521-778', source: 'seed', role_note: null },
  { id: 'con_012', account_id: 'acc_003', name: '張哲瑋', title: '廠務工程師', email: 'cw.chang@delta-precision.com', phone: '03-4521-791', source: 'seed', role_note: null },
  { id: 'con_015', account_id: 'acc_004', name: '蔡明憲', title: '設備部經理', email: 'mh.tsai@csmachinery.com.tw', phone: '07-3312-450', source: 'seed', role_note: '決策者' },
  { id: 'con_016', account_id: 'acc_004', name: '周佳穎', title: '採購主管', email: 'jy.chou@csmachinery.com.tw', phone: '07-3312-455', source: 'seed', role_note: null },
  { id: 'con_017', account_id: 'acc_004', name: '劉建宏', title: '自動化課長', email: 'jh.liu@csmachinery.com.tw', phone: '07-3312-462', source: 'seed', role_note: null },
  { id: 'con_020', account_id: 'acc_005', name: '謝宗翰', title: '廠務經理', email: 'ch.hsieh@shunchang-tex.com', phone: '05-5573-200', source: 'seed', role_note: '決策者' },
  { id: 'con_021', account_id: 'acc_005', name: '范姜怡君', title: '品保工程師', email: 'yc.fan@shunchang-tex.com', phone: '05-5573-214', source: 'seed', role_note: null },
  { id: 'con_025', account_id: 'acc_006', name: '洪世昌', title: '營運副總', email: 'sc.hung@yuanda-food.com', phone: '06-2298-160', source: 'seed', role_note: '決策者' },
  { id: 'con_030', account_id: 'acc_007', name: '王品瑄', title: '採購經理', email: 'px.wang@hongda-elec.com', phone: '02-2795-6120', source: 'seed', role_note: '決策者' },
  { id: 'con_031', account_id: 'acc_007', name: '陳文彥', title: '生產技術課 課長', email: 'wy.chen@hongda-elec.com', phone: '02-2795-6188', source: 'seed(2025)', role_note: null },
  { id: 'con_032', account_id: 'acc_007', name: '李佳蓉', title: '財務專員', email: 'jr.li@hongda-elec.com', phone: '02-2795-6133', source: 'seed', role_note: null },
  { id: 'con_035', account_id: 'acc_008', name: '簡志明', title: '廠長', email: 'cm.chien@sunrise-pv.com', phone: '03-5981-440', source: 'seed', role_note: '決策者' },
  { id: 'con_036', account_id: 'acc_008', name: '柯文琪', title: '能源管理師', email: 'wq.ko@sunrise-pv.com', phone: '03-5981-452', source: 'seed', role_note: null },
];

/** 10 筆，合計 NT$ 42.8M、3 筆 HIGH risk —— 對應 Today 的 Pipeline 卡片。 */
export const opportunities: Opportunity[] = [
  { id: 'opp_001', account_id: 'acc_001', name: '產線續約 2026', amount: 4_200_000, stage: 'NEGOTIATION', probability: 55, close_date: '2026-09-15', competitor: '競品 B', risk: 'HIGH' },
  { id: 'opp_002', account_id: 'acc_003', name: '精密量測系統擴充', amount: 6_500_000, stage: 'CLOSING', probability: 80, close_date: '2026-08-29', competitor: null, risk: 'LOW' },
  { id: 'opp_003', account_id: 'acc_003', name: '二廠 AGV 導入', amount: 5_400_000, stage: 'PROPOSAL', probability: 45, close_date: '2026-10-31', competitor: '競品 C', risk: 'MEDIUM' },
  { id: 'opp_004', account_id: 'acc_004', name: '熱處理監控平台', amount: 8_900_000, stage: 'QUALIFY', probability: 20, close_date: '2026-12-20', competitor: null, risk: 'MEDIUM' },
  { id: 'opp_005', account_id: 'acc_004', name: '設備聯網改造', amount: 3_600_000, stage: 'PROPOSAL', probability: 50, close_date: '2026-10-15', competitor: '競品 A', risk: 'HIGH' },
  { id: 'opp_006', account_id: 'acc_008', name: '產線能耗管理', amount: 4_100_000, stage: 'NEGOTIATION', probability: 65, close_date: '2026-09-22', competitor: null, risk: 'MEDIUM' },
  { id: 'opp_007', account_id: 'acc_002', name: '反應槽感測升級', amount: 2_700_000, stage: 'QUALIFY', probability: 30, close_date: '2026-11-30', competitor: null, risk: 'LOW' },
  { id: 'opp_008', account_id: 'acc_006', name: '冷鏈追蹤系統', amount: 2_400_000, stage: 'PROPOSAL', probability: 40, close_date: '2026-10-08', competitor: null, risk: 'LOW' },
  { id: 'opp_015', account_id: 'acc_007', name: '產線視覺檢測二期', amount: 3_200_000, stage: 'PROPOSAL', probability: 60, close_date: '2026-09-30', competitor: '競品 A', risk: 'HIGH' },
  { id: 'opp_016', account_id: 'acc_007', name: '倉儲自動化評估', amount: 1_800_000, stage: 'QUALIFY', probability: 25, close_date: '2026-11-15', competitor: null, risk: 'LOW' },
];

/** 15 筆。SO-2026080018 是 Hero Flow A 的主角。 */
export const orders: Order[] = [
  { id: 'ord_001', account_id: 'acc_001', order_no: 'SO-2026060003', amount: 2_150_000, status: 'SHIPPED', delivery_date: '2026-06-20', shipped_percentage: 100 },
  { id: 'ord_002', account_id: 'acc_001', order_no: 'SO-2026080007', amount: 1_240_000, status: 'PARTIAL_SHIPPED', delivery_date: '2026-09-15', shipped_percentage: 30 },
  { id: 'ord_003', account_id: 'acc_002', order_no: 'SO-2026070025', amount: 680_000, status: 'SHIPPED', delivery_date: '2026-07-18', shipped_percentage: 100 },
  { id: 'ord_004', account_id: 'acc_002', order_no: 'SO-2026080052', amount: 940_000, status: 'CONFIRMED', delivery_date: '2026-09-10', shipped_percentage: 0 },
  { id: 'ord_005', account_id: 'acc_003', order_no: 'SO-2026080018', amount: 1_800_000, status: 'PARTIAL_SHIPPED', delivery_date: '2026-08-22', shipped_percentage: 70 },
  { id: 'ord_006', account_id: 'acc_003', order_no: 'SO-2026070011', amount: 3_400_000, status: 'SHIPPED', delivery_date: '2026-07-25', shipped_percentage: 100 },
  { id: 'ord_007', account_id: 'acc_003', order_no: 'SO-2026080044', amount: 980_000, status: 'CONFIRMED', delivery_date: '2026-09-12', shipped_percentage: 0 },
  { id: 'ord_008', account_id: 'acc_004', order_no: 'SO-2026070033', amount: 5_600_000, status: 'SHIPPED', delivery_date: '2026-07-30', shipped_percentage: 100 },
  { id: 'ord_009', account_id: 'acc_004', order_no: 'SO-2026080061', amount: 4_100_000, status: 'PARTIAL_SHIPPED', delivery_date: '2026-08-28', shipped_percentage: 45 },
  { id: 'ord_010', account_id: 'acc_007', order_no: 'SO-2026060018', amount: 1_120_000, status: 'SHIPPED', delivery_date: '2026-06-30', shipped_percentage: 100 },
  { id: 'ord_011', account_id: 'acc_006', order_no: 'SO-2026080029', amount: 1_060_000, status: 'CONFIRMED', delivery_date: '2026-09-03', shipped_percentage: 0 },
  { id: 'ord_012', account_id: 'acc_008', order_no: 'SO-2026070008', amount: 2_480_000, status: 'SHIPPED', delivery_date: '2026-07-15', shipped_percentage: 100 },
  { id: 'ord_013', account_id: 'acc_008', order_no: 'SO-2026080071', amount: 1_930_000, status: 'CONFIRMED', delivery_date: '2026-09-18', shipped_percentage: 0 },
  { id: 'ord_014', account_id: 'acc_007', order_no: 'SO-2026080031', amount: 1_450_000, status: 'CONFIRMED', delivery_date: '2026-09-05', shipped_percentage: 0 },
  { id: 'ord_015', account_id: 'acc_007', order_no: 'SO-2026070042', amount: 2_860_000, status: 'SHIPPED', delivery_date: '2026-07-28', shipped_percentage: 100 },
];

type SeedMeeting = Omit<Meeting, 'title'> & { title: string };

const MTG_118_TRANSCRIPT = [
  '10:32 陳志豪：今天想先跟兩位確認二期的範圍，還有九月董事會前需要哪些資料。',
  '10:34 王品瑄：三條產線都要納入，但預算要等董事會，九月中才會有結論。',
  '10:38 陳志豪：如果三條一起導入，我們可以用同一套控制器，整體成本會比分批低。',
  '10:41 陳文彥：維護成本是我們最在意的部分，競品 A 的 POC 報價把三年維護算得比較低。',
  '10:45 陳志豪：那我這邊補一份三年 TCO 對照，把備品與停機損失也算進去。',
  '10:49 王品瑄：另外想看同業有沒有做過類似規模的，兩個案例就夠。',
  '10:53 陳文彥：產線停機窗口我們內部要再確認，最快下週三給你。',
  '11:02 陳志豪：好，我八月二十二號前給 TCO，二十三號給案例，停機窗口就等你們回覆。',
].join('\n');

export type SeedSchedule = Omit<Schedule, 'calendar_id' | 'external_id'>;

/** 台北時間寫死成帶時區的字串，讀出來才不會被伺服器時區位移。 */
const tpe = (date: string, time: string) => `${date}T${time}:00+08:00`;

/**
 * 公司行事曆。17 筆、跨兩週（8/17–8/28，只排平日），其中 7 筆 created_via='CALENDAR'
 * —— 那是行事曆上原本就有、別人發出的邀請，organizer 是對方。
 *
 * sch_318 是示範日的主角：10:30 產線導入複盤，同時關聯 mtg_118（錄音）與 exp_204（報銷）。
 * 8/25 10:00 刻意留空，Demo 用 LINE 說「下週二早上跟宏達電子約二期報價回覆」時不會撞期。
 */
export const schedules: SeedSchedule[] = [
  // ── 上半週 ──────────────────────────────────────────────────────────
  { id: 'sch_311', owner_id: DEMO_REP_ID, title: '業務部週會', kind: 'INTERNAL', starts_at: tpe('2026-08-17', '09:30'), ends_at: tpe('2026-08-17', '10:30'), location: '總部 3F 會議室', account_id: null, opportunity_id: null, expense_id: null, meeting_id: null, attendees: ['業務部'], organizer: '業務部', note: null, created_via: 'CALENDAR' },
  { id: 'sch_312', owner_id: DEMO_REP_ID, title: '昇陽光電 能耗案保固條件確認', kind: 'VISIT', starts_at: tpe('2026-08-17', '14:00'), ends_at: tpe('2026-08-17', '15:30'), location: '新竹廠', account_id: 'acc_008', opportunity_id: 'opp_006', expense_id: null, meeting_id: null, attendees: ['簡志明', '柯文琪'], organizer: null, note: null, created_via: 'MINI_APP' },
  { id: 'sch_313', owner_id: DEMO_REP_ID, title: '永信化工 年度採購說明', kind: 'VISIT', starts_at: tpe('2026-08-18', '10:00'), ends_at: tpe('2026-08-18', '11:00'), location: '台中廠', account_id: 'acc_002', opportunity_id: 'opp_007', expense_id: null, meeting_id: null, attendees: ['鄭偉倫', '許雅雯'], organizer: '許雅雯', note: null, created_via: 'CALENDAR' },
  { id: 'sch_314', owner_id: DEMO_REP_ID, title: '元大食品 冷鏈新品導入討論', kind: 'ONLINE', starts_at: tpe('2026-08-18', '15:30'), ends_at: tpe('2026-08-18', '16:30'), location: '線上會議', account_id: 'acc_006', opportunity_id: 'opp_008', expense_id: null, meeting_id: null, attendees: ['洪世昌'], organizer: null, note: null, created_via: 'LINE' },

  // ── 示範日 8/19 ─────────────────────────────────────────────────────
  { id: 'sch_318', owner_id: DEMO_REP_ID, title: '產線導入複盤', kind: 'VISIT', starts_at: tpe(DEMO_DATE, '10:30'), ends_at: tpe(DEMO_DATE, '11:30'), location: '宏達電子 內湖總部', account_id: 'acc_007', opportunity_id: 'opp_015', expense_id: 'exp_204', meeting_id: 'mtg_118', attendees: ['王品瑄', '陳文彥'], organizer: '王品瑄', note: null, created_via: 'CALENDAR' },
  { id: 'sch_319', owner_id: DEMO_REP_ID, title: '群豐工業 對帳與續約', kind: 'VISIT', starts_at: tpe(DEMO_DATE, '14:00'), ends_at: tpe(DEMO_DATE, '15:00'), location: '群豐工業 桃園廠', account_id: 'acc_001', opportunity_id: 'opp_001', expense_id: null, meeting_id: 'mtg_119', attendees: ['林振傑', '黃淑芬'], organizer: null, note: '對帳前先看 AR 逾期 42 天', created_via: 'MINI_APP' },
  { id: 'sch_320', owner_id: DEMO_REP_ID, title: '月結費用送出', kind: 'TASK', starts_at: tpe(DEMO_DATE, '17:00'), ends_at: tpe(DEMO_DATE, '17:30'), location: null, account_id: null, opportunity_id: null, expense_id: null, meeting_id: 'mtg_120', attendees: [], organizer: null, note: null, created_via: 'MINI_APP' },

  // ── 下半週 ──────────────────────────────────────────────────────────
  { id: 'sch_321', owner_id: DEMO_REP_ID, title: '台達精密 出貨進度確認', kind: 'ONLINE', starts_at: tpe('2026-08-20', '09:30'), ends_at: tpe('2026-08-20', '10:00'), location: '線上會議', account_id: 'acc_003', opportunity_id: 'opp_002', expense_id: null, meeting_id: null, attendees: ['吳美慧'], organizer: null, note: 'SO-2026080018 出貨排程', created_via: 'LINE' },
  { id: 'sch_322', owner_id: DEMO_REP_ID, title: '內部週會', kind: 'INTERNAL', starts_at: tpe('2026-08-20', '15:00'), ends_at: tpe('2026-08-20', '16:00'), location: '總部 3F 會議室', account_id: null, opportunity_id: null, expense_id: null, meeting_id: null, attendees: ['業務部'], organizer: null, note: null, created_via: 'MINI_APP' },
  { id: 'sch_323', owner_id: DEMO_REP_ID, title: '中鋼機械 設備聯網改造說明', kind: 'VISIT', starts_at: tpe('2026-08-21', '11:00'), ends_at: tpe('2026-08-21', '12:00'), location: '中鋼機械 高雄廠', account_id: 'acc_004', opportunity_id: 'opp_005', expense_id: null, meeting_id: null, attendees: ['蔡明憲', '劉建宏'], organizer: null, note: null, created_via: 'MINI_APP' },
  { id: 'sch_324', owner_id: DEMO_REP_ID, title: '整理本週拜訪紀錄', kind: 'TASK', starts_at: tpe('2026-08-21', '16:30'), ends_at: tpe('2026-08-21', '17:30'), location: null, account_id: null, opportunity_id: null, expense_id: null, meeting_id: null, attendees: [], organizer: null, note: null, created_via: 'MINI_APP' },

  // ── 次週 ────────────────────────────────────────────────────────────
  { id: 'sch_325', owner_id: DEMO_REP_ID, title: '昇陽光電 能耗案報價回覆', kind: 'ONLINE', starts_at: tpe('2026-08-24', '10:00'), ends_at: tpe('2026-08-24', '11:00'), location: '線上會議', account_id: 'acc_008', opportunity_id: 'opp_006', expense_id: null, meeting_id: null, attendees: ['柯文琪'], organizer: '柯文琪', note: null, created_via: 'CALENDAR' },
  { id: 'sch_326', owner_id: DEMO_REP_ID, title: '群豐工業 競品比較表回覆', kind: 'VISIT', starts_at: tpe('2026-08-25', '14:00'), ends_at: tpe('2026-08-25', '15:00'), location: '群豐工業 桃園廠', account_id: 'acc_001', opportunity_id: 'opp_001', expense_id: null, meeting_id: null, attendees: ['林振傑'], organizer: null, note: null, created_via: 'MINI_APP' },
  { id: 'sch_327', owner_id: DEMO_REP_ID, title: '台達精密 AGV 導入 POC 時程', kind: 'VISIT', starts_at: tpe('2026-08-26', '10:30'), ends_at: tpe('2026-08-26', '12:00'), location: '台達精密 平鎮二廠', account_id: 'acc_003', opportunity_id: 'opp_003', expense_id: null, meeting_id: null, attendees: ['林建良', '張哲瑋'], organizer: '林建良', note: null, created_via: 'CALENDAR' },
  { id: 'sch_328', owner_id: DEMO_REP_ID, title: '視覺檢測產品訓練', kind: 'INTERNAL', starts_at: tpe('2026-08-26', '15:00'), ends_at: tpe('2026-08-26', '17:00'), location: '總部 5F 教室', account_id: null, opportunity_id: null, expense_id: null, meeting_id: null, attendees: ['業務部', '技術部'], organizer: '技術部', note: null, created_via: 'CALENDAR' },
  { id: 'sch_329', owner_id: DEMO_REP_ID, title: '中鋼機械 熱處理 PoC 建議書提交', kind: 'VISIT', starts_at: tpe('2026-08-27', '14:00'), ends_at: tpe('2026-08-27', '15:30'), location: '中鋼機械 高雄廠', account_id: 'acc_004', opportunity_id: 'opp_004', expense_id: null, meeting_id: null, attendees: ['蔡明憲', '周佳穎'], organizer: null, note: null, created_via: 'MINI_APP' },
  { id: 'sch_330', owner_id: DEMO_REP_ID, title: '八月業績月會', kind: 'INTERNAL', starts_at: tpe('2026-08-28', '09:00'), ends_at: tpe('2026-08-28', '11:00'), location: '總部 3F 會議室', account_id: null, opportunity_id: null, expense_id: null, meeting_id: null, attendees: ['業務部'], organizer: '業務部', note: null, created_via: 'CALENDAR' },
];

/** 10 筆。mtg_118 是今天 10:30 的錄音，處於 PENDING_CONFIRM，是 Meeting Review 的落地資料。 */
export const meetings: SeedMeeting[] = [
  {
    id: 'mtg_118', account_id: 'acc_007', date: DEMO_DATE, title: '產線導入複盤',
    start_time: '10:30', duration_min: 42, attendees: ['王品瑄', '陳文彥'], status: 'PENDING_CONFIRM',
    summary: '客戶確認二期範圍包含三條產線，預算需在 9 月董事會前定案。對競品 A 的 POC 有疑慮，主要在維護成本。要求補充同業導入案例與三年 TCO。',
    transcript: MTG_118_TRANSCRIPT,
    action_items: [
      { title: '補三年 TCO 對照表', owner: 'me', due_date: '2026-08-22', status: 'OPEN' },
      { title: '整理電子製造同業案例 2 則', owner: 'me', due_date: '2026-08-23', status: 'OPEN' },
      { title: '客戶內部確認產線停機窗口', owner: 'customer', due_date: '2026-08-26', status: 'OPEN' },
    ],
  },
  {
    id: 'mtg_119', account_id: 'acc_001', date: DEMO_DATE, title: '對帳與續約',
    start_time: '14:00', duration_min: 60, attendees: ['林振傑', '黃淑芬'], status: 'SCHEDULED',
    summary: null, transcript: null, action_items: [],
  },
  {
    id: 'mtg_120', account_id: null as unknown as string, date: DEMO_DATE, title: '月結報銷單提交審核',
    start_time: '17:00', duration_min: 30, attendees: [], status: 'SCHEDULED',
    summary: null, transcript: null, action_items: [],
  },
  {
    id: 'mtg_105', account_id: 'acc_007', date: '2026-08-05', title: '產線導入 kick-off',
    start_time: '14:00', duration_min: 75, attendees: ['王品瑄', '李佳蓉'], status: 'CONFIRMED',
    summary: '確認一期驗收結論，客戶提出二期需求：三條產線的視覺檢測。已同意提供二期報價，決策時程壓在 9 月董事會。',
    transcript: '（節錄）王品瑄：一期驗收沒問題…陳志豪：二期我們兩週內給報價…',
    action_items: [
      { title: '提供二期報價', owner: 'me', due_date: '2026-08-12', status: 'DONE' },
      { title: '安排一期教育訓練', owner: 'me', due_date: '2026-08-15', status: 'DONE' },
      { title: '補齊宏達電子第二階段報價明細', owner: 'me', due_date: DEMO_DATE, status: 'OPEN' },
    ],
  },
  {
    id: 'mtg_101', account_id: 'acc_001', date: '2026-07-22', title: '續約條件初談',
    start_time: '10:00', duration_min: 60, attendees: ['林振傑'], status: 'CONFIRMED',
    summary: '客戶對續約價格有意見，競品 B 報價低 12%。需準備競品比較表。',
    transcript: '（節錄）林振傑：價格要再談…', action_items: [{ title: '回覆群豐工業競品比較表', owner: 'me', due_date: '2026-08-21', status: 'OPEN' }],
  },
  {
    id: 'mtg_102', account_id: 'acc_003', date: '2026-08-11', title: 'AGV 導入需求訪談',
    start_time: '09:30', duration_min: 90, attendees: ['林建良', '張哲瑋'], status: 'CONFIRMED',
    summary: '二廠動線盤點完成，AGV 需求聚焦在夜班無人搬運。客戶要求 10 月底前完成 POC。',
    transcript: '（節錄）林建良：夜班人力最缺…', action_items: [{ title: '排定 AGV POC 時程', owner: 'me', due_date: '2026-08-25', status: 'OPEN' }],
  },
  {
    id: 'mtg_103', account_id: 'acc_004', date: '2026-08-13', title: '熱處理監控需求說明',
    start_time: '13:30', duration_min: 60, attendees: ['蔡明憲', '劉建宏'], status: 'CONFIRMED',
    summary: '客戶希望先做單線 PoC 再擴大，預算年底前編列。', transcript: '（節錄）蔡明憲：先單線…', action_items: [],
  },
  {
    id: 'mtg_104', account_id: 'acc_008', date: '2026-08-08', title: '能耗管理系統議價',
    start_time: '15:00', duration_min: 45, attendees: ['簡志明', '柯文琪'], status: 'CONFIRMED',
    summary: '價格差距約 8%，客戶要求增加一年保固作為條件。', transcript: '（節錄）簡志明：保固再加一年…', action_items: [],
  },
  {
    id: 'mtg_106', account_id: 'acc_002', date: '2026-07-30', title: '感測升級可行性',
    start_time: '11:00', duration_min: 45, attendees: ['鄭偉倫'], status: 'CONFIRMED',
    summary: '反應槽環境嚴苛，需確認感測器防蝕規格。', transcript: '（節錄）鄭偉倫：防蝕是關鍵…', action_items: [],
  },
  {
    id: 'mtg_107', account_id: 'acc_006', date: '2026-08-06', title: '冷鏈追蹤試導入檢討',
    start_time: '16:00', duration_min: 40, attendees: ['洪世昌'], status: 'CONFIRMED',
    summary: '試導入兩條配送路線，溫度異常通報準確率達標。客戶考慮擴大到全部路線。',
    transcript: '（節錄）洪世昌：通報準確率可以…', action_items: [],
  },
];

type SeedExpense = Expense;

const REVIEWER = '財務部 林佩儀';
const ts = (d: string, h = '11:20') => `${d}T${h}:00+08:00`;

/**
 * 17 筆，鋪在 2026-06 ~ 2026-08 三個月，讓費用頁的月份切換有東西可看。
 * 8 月的 3 筆 DRAFT 合計 NT$ 8,640 —— 對應 Today 的「17:00 月結費用送出」。
 * 審核狀態模擬與外部審批流程連動：SUBMITTED 是審核中，APPROVED/REJECTED 已有結果。
 */
export const expenses: SeedExpense[] = [
  // ── 8 月：草稿 ─────────────────────────────────────────────────────────
  { id: 'exp_204', date: DEMO_DATE, merchant: '明水緣素食餐廳', amount: 3_850, category: 'MEAL', account_id: 'acc_007', contact_id: 'con_030', invoice_no: 'AB-45678901', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '54321098', status: 'DRAFT', receipt_url: '/demo/receipt-exp204.jpg', note: '二期報價討論午餐', inference_basis: 'today_meeting', submitted_at: null, reviewed_at: null, reviewer: null, review_note: null },
  { id: 'exp_205', date: DEMO_DATE, merchant: '台灣高鐵', amount: 2_940, category: 'TRANSPORT', account_id: 'acc_004', contact_id: null, invoice_no: 'CT-22633920', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '69081935', status: 'DRAFT', receipt_url: null, note: '南下拜訪中鋼機械', inference_basis: 'none', submitted_at: null, reviewed_at: null, reviewer: null, review_note: null },
  { id: 'exp_206', date: '2026-08-18', merchant: '茶山房禮盒', amount: 1_850, category: 'GIFT', account_id: 'acc_001', contact_id: 'con_001', invoice_no: 'UB-78106871', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '48816302', status: 'DRAFT', receipt_url: null, note: '對帳會議伴手禮', inference_basis: 'none', submitted_at: null, reviewed_at: null, reviewer: null, review_note: null },

  // ── 8 月：審核中 ───────────────────────────────────────────────────────
  { id: 'exp_201', date: '2026-08-15', merchant: '晶湯匙泰式餐廳', amount: 4_200, category: 'MEAL', account_id: 'acc_003', contact_id: 'con_010', invoice_no: 'BC-68202938', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '76126116', status: 'SUBMITTED', receipt_url: null, note: 'AGV 需求討論', inference_basis: 'today_meeting', submitted_at: ts('2026-08-16', '09:12'), reviewed_at: null, reviewer: null, review_note: null },
  { id: 'exp_202', date: '2026-08-14', merchant: '台灣大車隊', amount: 480, category: 'TRANSPORT', account_id: 'acc_007', contact_id: null, invoice_no: 'CH-22175294', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '76978001', status: 'SUBMITTED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-08-16', '09:12'), reviewed_at: null, reviewer: null, review_note: null },

  // ── 8 月：已核准 ───────────────────────────────────────────────────────
  { id: 'exp_198', date: '2026-08-13', merchant: '福華飯店', amount: 6_800, category: 'MEAL', account_id: 'acc_004', contact_id: 'con_015', invoice_no: 'BU-26616417', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '49962626', status: 'APPROVED', receipt_url: null, note: '熱處理專案午宴', inference_basis: 'today_meeting', submitted_at: ts('2026-08-14'), reviewed_at: ts('2026-08-15', '16:40'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_199', date: '2026-08-12', merchant: '台灣高鐵', amount: 2_940, category: 'TRANSPORT', account_id: 'acc_004', contact_id: null, invoice_no: 'WW-88248519', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '28302983', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-08-14'), reviewed_at: ts('2026-08-15', '16:40'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_200', date: '2026-08-11', merchant: '路易莎咖啡', amount: 320, category: 'MEAL', account_id: 'acc_003', contact_id: null, invoice_no: 'UU-63241552', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '26655764', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-08-14'), reviewed_at: ts('2026-08-15', '16:40'), reviewer: REVIEWER, review_note: null },

  // ── 7 月 ──────────────────────────────────────────────────────────────
  { id: 'exp_195', date: '2026-07-28', merchant: '欣葉台菜', amount: 5_600, category: 'MEAL', account_id: 'acc_008', contact_id: 'con_035', invoice_no: 'HB-84714297', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '37874421', status: 'APPROVED', receipt_url: null, note: '議價後餐敘', inference_basis: 'today_meeting', submitted_at: ts('2026-07-31'), reviewed_at: ts('2026-08-03', '10:05'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_196', date: '2026-07-24', merchant: '中油自助加油', amount: 1_200, category: 'TRANSPORT', account_id: null, contact_id: null, invoice_no: 'KP-29361589', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '35809806', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-07-31'), reviewed_at: ts('2026-08-03', '10:05'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_197', date: '2026-07-22', merchant: '大苑子', amount: 640, category: 'MEAL', account_id: null, contact_id: null, invoice_no: 'UK-85196458', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '44256684', status: 'REJECTED', receipt_url: null, note: '會議飲料', inference_basis: 'none', submitted_at: ts('2026-07-31'), reviewed_at: ts('2026-08-03', '10:12'), reviewer: REVIEWER, review_note: '未填客戶與招待對象，請補齊後重新送出' },
  { id: 'exp_193', date: '2026-07-18', merchant: '瓦城泰統', amount: 3_100, category: 'MEAL', account_id: 'acc_007', contact_id: 'con_030', invoice_no: 'DU-86665755', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '45215622', status: 'APPROVED', receipt_url: null, note: 'kick-off 餐敘', inference_basis: 'today_meeting', submitted_at: ts('2026-07-24'), reviewed_at: ts('2026-07-26', '14:30'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_194', date: '2026-07-10', merchant: '台灣鐵路', amount: 760, category: 'TRANSPORT', account_id: 'acc_005', contact_id: null, invoice_no: 'MD-83517017', invoice_period: '115年07-08月', buyer_tax_id: '86513247', seller_tax_id: '28427393', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-07-24'), reviewed_at: ts('2026-07-26', '14:30'), reviewer: REVIEWER, review_note: null },

  // ── 6 月 ──────────────────────────────────────────────────────────────
  { id: 'exp_190', date: '2026-06-26', merchant: '新光三越禮券', amount: 2_000, category: 'GIFT', account_id: 'acc_003', contact_id: 'con_010', invoice_no: 'UB-93082061', invoice_period: '115年05-06月', buyer_tax_id: '86513247', seller_tax_id: '47643310', status: 'APPROVED', receipt_url: null, note: '端午節伴手禮', inference_basis: 'none', submitted_at: ts('2026-06-30'), reviewed_at: ts('2026-07-02', '11:00'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_191', date: '2026-06-18', merchant: '添好運', amount: 2_480, category: 'MEAL', account_id: 'acc_002', contact_id: 'con_005', invoice_no: 'RX-81366283', invoice_period: '115年05-06月', buyer_tax_id: '86513247', seller_tax_id: '77390467', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-06-30'), reviewed_at: ts('2026-07-02', '11:00'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_192', date: '2026-06-12', merchant: 'Uber', amount: 390, category: 'TRANSPORT', account_id: 'acc_008', contact_id: null, invoice_no: 'LQ-88592782', invoice_period: '115年05-06月', buyer_tax_id: '86513247', seller_tax_id: '80825377', status: 'APPROVED', receipt_url: null, note: null, inference_basis: 'none', submitted_at: ts('2026-06-30'), reviewed_at: ts('2026-07-02', '11:00'), reviewer: REVIEWER, review_note: null },
  { id: 'exp_203', date: '2026-06-05', merchant: '鼎泰豐', amount: 4_650, category: 'MEAL', account_id: 'acc_001', contact_id: 'con_001', invoice_no: 'MK-43343251', invoice_period: '115年05-06月', buyer_tax_id: '86513247', seller_tax_id: '44127884', status: 'APPROVED', receipt_url: null, note: '續約初談午餐', inference_basis: 'today_meeting', submitted_at: ts('2026-06-30'), reviewed_at: ts('2026-07-02', '11:00'), reviewer: REVIEWER, review_note: null },
];

export const tasks: Task[] = [
  { id: 'tsk_001', owner_id: 'rep_001', account_id: 'acc_007', title: '補齊宏達電子第二階段報價', due_date: DEMO_DATE, status: 'OPEN' },
  { id: 'tsk_002', owner_id: 'rep_001', account_id: 'acc_001', title: '回覆群豐工業競品比較表', due_date: '2026-08-21', status: 'OPEN' },
  { id: 'tsk_003', owner_id: 'rep_001', account_id: 'acc_003', title: '排定 AGV POC 時程', due_date: '2026-08-25', status: 'OPEN' },
  { id: 'tsk_004', owner_id: 'rep_001', account_id: 'acc_004', title: '送出熱處理 PoC 建議書', due_date: '2026-08-27', status: 'OPEN' },
  { id: 'tsk_005', owner_id: 'rep_001', account_id: 'acc_008', title: '確認能耗案保固條件', due_date: '2026-08-20', status: 'OPEN' },
  { id: 'tsk_006', owner_id: 'rep_001', account_id: 'acc_007', title: '寄送一期驗收報告', due_date: '2026-08-14', status: 'DONE' },
  { id: 'tsk_007', owner_id: 'rep_001', account_id: 'acc_003', title: '確認 SO-2026080018 出貨排程', due_date: '2026-08-16', status: 'DONE' },
];
