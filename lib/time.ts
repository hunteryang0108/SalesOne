/** 全專案的時間基準：Asia/Taipei，日期一律 'YYYY-MM-DD'。 */
export const TZ = 'Asia/Taipei';

/**
 * Demo 用的「今天」。
 * SPEC.md §7 把示範日釘在 2026-08-19，所有 seed 資料都對齊那一天；
 * 設 DEMO_TODAY=auto 才會改用真實日期。
 */
export function today(): string {
  const override = process.env.DEMO_TODAY;
  if (override && override !== 'auto') return override;
  if (override === 'auto') return toDateString(new Date());
  return '2026-08-19';
}

export function toDateString(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** 'HH:mm'，台北時間。 */
export function clock(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** 8/22 這種給人看的短日期。 */
export function shortDate(iso: string | null): string {
  if (!iso) return '—';
  const [, m, d] = iso.split('-');
  return `${Number(m)}/${Number(d)}`;
}

/** 'YYYY-MM' 加減月份。用在費用頁的左右切換。 */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** 2026-08 → 2026 年 8 月 */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y} 年 ${Number(m)} 月`;
}

/** 'YYYY-MM-DD' 加減天數。 */
export function shiftDate(date: string, delta: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** 星期幾，0=週日。用 UTC 解析純日期字串，避免時區把星期算差一天。 */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export const WEEKDAY_TEXT = ['日', '一', '二', '三', '四', '五', '六'];

/** 該週的週一。日程頁的一週日期列從週一起算。 */
export function startOfWeek(date: string): string {
  const dow = weekday(date);
  return shiftDate(date, dow === 0 ? -6 : 1 - dow);
}

/** timestamptz → 台北時間的 'HH:mm'。 */
export function timeOf(iso: string): string {
  return clock(new Date(iso));
}

/** timestamptz → 台北時間的 'YYYY-MM-DD'。 */
export function dateOf(iso: string): string {
  return toDateString(new Date(iso));
}

/** 10:30–11:30；沒有結束時間就只回開始。 */
export function timeRange(starts: string, ends: string | null): string {
  return ends ? `${timeOf(starts)}–${timeOf(ends)}` : timeOf(starts);
}

/** 8/19（三） */
export function dayLabel(date: string): string {
  return `${shortDate(date)}（${WEEKDAY_TEXT[weekday(date)]}）`;
}
