-- SPEC.md §5 的 DDL，逐字照抄；可重複執行（idempotent）。
-- 設計稿需要、但 §5 草案沒列到的欄位，一律用檔尾的 alter table 追加，
-- 這樣新增欄位時 migrate 重跑就會生效，也看得出哪些是規格外的。

create table if not exists sales_reps (
  id text primary key,
  name text not null,
  line_user_id text unique,
  role text
);

create table if not exists accounts (
  id text primary key,
  name text not null,
  industry text,
  tier text,
  owner_id text references sales_reps(id),
  revenue_ytd bigint default 0,
  ar_balance bigint default 0,
  ar_overdue_days int default 0
);

create table if not exists contacts (
  id text primary key,
  account_id text references accounts(id),
  name text not null,
  title text,
  email text,
  phone text,
  source text,
  created_at timestamptz default now()
);

create table if not exists opportunities (
  id text primary key,
  account_id text references accounts(id),
  name text,
  amount bigint,
  stage text,
  probability int,
  close_date date,
  competitor text,
  risk text
);

create table if not exists orders (
  id text primary key,
  account_id text references accounts(id),
  order_no text unique,
  amount bigint,
  status text,
  delivery_date date,
  shipped_percentage int
);

create table if not exists meetings (
  id text primary key,
  account_id text references accounts(id),
  date date,
  summary text,
  transcript text,
  action_items jsonb default '[]'
);

create table if not exists expenses (
  id text primary key,
  date date,
  merchant text,
  amount bigint,
  category text,
  account_id text references accounts(id),
  contact_id text references contacts(id),
  status text default 'DRAFT',
  receipt_url text
);

create table if not exists tasks (
  id text primary key,
  owner_id text references sales_reps(id),
  account_id text references accounts(id),
  title text,
  due_date date,
  status text default 'OPEN'
);

create table if not exists knowledge_documents (
  id text primary key,
  type text,
  industry text,
  product text,
  title text,
  content text,
  tags text[]
);

-- 公司行事曆本身。這裡沒有「同步」的概念 —— schedules 就是行事曆的 Mock 實作，
-- 唯一出入口是 lib/db/repositories/schedules.ts 的 CalendarAdapter。
create table if not exists schedules (
  id text primary key,
  owner_id text references sales_reps(id),
  title text not null,
  kind text,                                   -- VISIT | ONLINE | INTERNAL | TASK
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  account_id text references accounts(id),
  opportunity_id text references opportunities(id),
  expense_id text,
  meeting_id text,
  attendees jsonb default '[]',
  calendar_id text,                            -- rep 的主行事曆，Mock 為固定值
  external_id text,                            -- 行事曆內的事件 id，Mock 用 evt_<id>
  organizer text,
  note text,
  created_via text default 'MINI_APP'          -- LINE | MINI_APP | CALENDAR
);

-- 銷售成功案例知識庫（異議處理）。與 knowledge_documents 分開的理由：
-- 查詢結果必須帶得出「客戶名／日期／負責業務／結果數字」當出處，
-- 塞進 content 純文字就只能讓模型自己挖數字，那會違反鐵則 1。
create table if not exists sales_cases (
  id text primary key,
  customer_name text not null,
  customer_type text,                          -- 醫院 | 連鎖藥局 | 經銷商
  date date,
  owner_rep text,
  objection_type text,                         -- PRICE | LEAD_TIME | COMPLIANCE | SWITCHING_COST | TERMS
  objection_detail text,
  approach text,
  outcome text,
  deal_value bigint,
  keywords text[] default '{}',
  is_mock boolean default true                 -- 全部是模擬資料；只標在資料層，畫面不顯示
);

create table if not exists conversation_messages (
  id bigserial primary key,
  user_id text,
  role text,
  message_type text,
  content jsonb,
  created_at timestamptz default now()
);

create table if not exists previews (
  id text primary key,
  user_id text,
  tool text,
  payload jsonb,
  needs_user_input text[] default '{}',
  status text default 'PENDING_CONFIRM',
  expires_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists demo_scenarios (
  key text primary key,
  name text,
  active boolean default false
);

create table if not exists demo_events (
  id bigserial primary key,
  tool text,
  target text,
  source text,
  payload jsonb,
  created_at timestamptz default now()
);

create table if not exists jobs (
  id bigserial primary key,
  kind text,
  payload jsonb,
  status text default 'PENDING',
  attempts int default 0,
  last_error text,
  run_after timestamptz default now(),
  created_at timestamptz default now()
);

create index if not exists idx_contacts_account on contacts(account_id);
create index if not exists idx_opportunities_account on opportunities(account_id);
create index if not exists idx_orders_account on orders(account_id);
create index if not exists idx_meetings_account_date on meetings(account_id, date desc);
create index if not exists idx_tasks_owner on tasks(owner_id, status);
create index if not exists idx_jobs_pending on jobs(status, run_after);
create index if not exists idx_conv_user on conversation_messages(user_id, created_at desc);
create index if not exists idx_demo_events_created on demo_events(created_at desc);
create index if not exists idx_schedules_owner_start on schedules(owner_id, starts_at);
create index if not exists idx_schedules_account on schedules(account_id, starts_at desc);
create index if not exists idx_sales_cases_type on sales_cases(objection_type, date desc);


-- ---------------------------------------------------------------------------
-- §5 外追加的欄位（設計稿需要）。用 add column if not exists，migrate 可重複執行。
-- ---------------------------------------------------------------------------

-- Customer 360 聯絡人列的「決策者」等角色註記
alter table contacts add column if not exists role_note text;

-- Today 行程列與 Meeting Review header 需要標題／時間／長度／出席者／狀態
alter table meetings add column if not exists title text;
alter table meetings add column if not exists start_time text;
alter table meetings add column if not exists duration_min int;
alter table meetings add column if not exists attendees jsonb default '[]';
alter table meetings add column if not exists status text default 'CONFIRMED';
alter table meetings add column if not exists created_at timestamptz default now();

-- Expense Review 的備註與 AI 推測區塊
alter table expenses add column if not exists note text;
-- 發票欄位（台灣統一發票）
alter table expenses add column if not exists invoice_no text;
alter table expenses add column if not exists invoice_period text;
alter table expenses add column if not exists buyer_tax_id text;
alter table expenses add column if not exists seller_tax_id text;
-- 辨識信心值已移除：使用者不需要看到，欄位不齊由人在 Draft 補
alter table expenses drop column if exists vision_confidence;
-- 報銷審批：送出與審核的時間點、審核人、退回原因
alter table expenses add column if not exists submitted_at timestamptz;
alter table expenses add column if not exists reviewed_at timestamptz;
alter table expenses add column if not exists reviewer text;
alter table expenses add column if not exists review_note text;
alter table expenses add column if not exists inference_basis text;
alter table expenses add column if not exists created_at timestamptz default now();

-- meetings.account_id 對內部行程（例：月結費用送出）必須可為 null
alter table meetings alter column account_id drop not null;

-- ---------------------------------------------------------------------------
-- LINE 使用者 ↔ 業務身分的綁定
--
-- sales_reps 是「業務身分」（誰的客戶、誰的商機），Demo 資料都掛在 rep_001 底下。
-- line_users 是「實際在用的人」—— 記住他的 LINE 名字與頭像，讓招呼語顯示真名，
-- 但業務身分仍指向同一個 rep，這樣每個加好友的人都看得到同一份 Demo 資料。
-- 要一人一份資料時，改 rep_id 指向不同的 sales_rep 即可。
-- ---------------------------------------------------------------------------
create table if not exists line_users (
  line_user_id text primary key,
  display_name text,
  picture_url text,
  rep_id text references sales_reps(id),
  created_at timestamptz default now(),
  last_seen_at timestamptz default now()
);
