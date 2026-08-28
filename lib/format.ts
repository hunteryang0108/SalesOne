/** 金額與數字的顯示格式。Tool 回傳的原值只在這裡轉字串，模型不得改寫格式。 */

export function twd(n: number): string {
  return `NT$ ${n.toLocaleString('en-US')}`;
}

/** 18400000 → '18.4M'；小於 100 萬用千位。 */
export function compactTwd(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m.toFixed(m >= 10 ? 1 : 1)}M`;
  }
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

/**
 * 中文金額正規化：'180 萬' → 1800000。
 * search_orders 的 amount_approx 需要，容差 ±5% 由 repository 處理。
 */
export function parseChineseAmount(input: string | number): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  const s = String(input).replace(/[,\s，]/g, '').replace(/^NT\$?/i, '');

  const unit = /(億|萬|千|k|m)$/i.exec(s);
  const numPart = unit ? s.slice(0, -unit[0].length) : s;
  const base = Number(numPart);
  if (!Number.isFinite(base)) return null;

  switch (unit?.[1]?.toLowerCase()) {
    case '億': return Math.round(base * 100_000_000);
    case '萬': return Math.round(base * 10_000);
    case '千': return Math.round(base * 1_000);
    case 'k': return Math.round(base * 1_000);
    case 'm': return Math.round(base * 1_000_000);
    default: return Math.round(base);
  }
}
