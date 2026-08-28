/**
 * 銷售成功案例知識庫 —— 醫藥通路情境（醫院／連鎖藥局／經銷商）。
 *
 * **全部是模擬資料，客戶名稱皆為虛構。** 標記在 `is_mock`，畫面不顯示
 * （SPEC.md §8.1：畫面不出現 Mock 字樣）。
 *
 * 這批資料跟既有的製造業 mock 是分開的世界，不影響訂單／客戶／商機那三個 Demo。
 *
 * keywords 要涵蓋業務實際會打的字 —— 檢索是關鍵字比對，打「太貴」查不到就等於沒有。
 * objection_detail 的敘述本身也吃 ilike，所以「貴」「競品」「價格」在文字裡也自然出現。
 */
import type { SalesCase } from '@/types/domain';

/** 價格異議的完整詞彙。三筆價格案例共用，確保怎麼問都命中。 */
const PRICE_WORDS = [
  '價格', '貴', '比較貴', '太貴', '競品', '對手', '報價', '折扣', '殺價', '成交', '談成',
];

export const salesCases: SalesCase[] = [
  // ── 價格異議（Demo 主軸）────────────────────────────────────────────
  {
    id: 'sc_001',
    customer_name: '康德連鎖藥局',
    customer_type: '連鎖藥局',
    date: '2024-11-14',
    owner_rep: '王文彬',
    objection_type: 'PRICE',
    objection_detail: '競品報價比我們低約 12%，採購直接說「你們太貴」，價格是唯一被提出來的問題。',
    approach: '不談單價，改談總持有成本 —— 把對方過去一年的退貨率、臨時缺貨的急件運費一起算進去。',
    outcome: '簽 18 個月合約，年營收約 620 萬。',
    deal_value: 6_200_000,
    keywords: [...PRICE_WORDS, '總持有成本', 'TCO', '退貨率', '急件運費', '連鎖藥局', '長約'],
    is_mock: true,
  },
  {
    id: 'sc_002',
    customer_name: '光仁醫院藥劑科',
    customer_type: '醫院',
    date: '2025-03-06',
    owner_rep: '陳雅琳',
    objection_type: 'PRICE',
    objection_detail: '年度預算被砍，要求全品項降價 8%，否則就換價格更低的競品。',
    approach: '改成分階段導入，先只進兩個週轉最快的品項，第二季再評估。',
    outcome: '半年後擴到六個品項，總量反而高於原本的報價單。',
    // 案例沒給金額就是 null —— 不要補一個數字上去
    deal_value: null,
    keywords: [...PRICE_WORDS, '降價', '預算', '分階段', '試單', '醫院', '藥劑科'],
    is_mock: true,
  },
  {
    id: 'sc_003',
    customer_name: '東亞醫材經銷',
    customer_type: '經銷商',
    date: '2025-06-20',
    owner_rep: '王文彬',
    objection_type: 'PRICE',
    objection_detail: '競品綁三年約給更好的折扣，客戶認為我們的價格條件比較貴、不夠有誠意。',
    approach: '提出近兩年供貨準時率數據，加上缺貨賠償條款。',
    outcome: '拿回訂單，年營收約 430 萬。',
    deal_value: 4_300_000,
    keywords: [...PRICE_WORDS, '綁約', '長約', '準時率', '賠償條款', '經銷商', '搶回'],
    is_mock: true,
  },

  // ── 其他異議類型，讓查詢結果不會只有價格一種 ────────────────────────
  {
    id: 'sc_004',
    customer_name: '明德醫院供應中心',
    customer_type: '醫院',
    date: '2025-01-22',
    owner_rep: '陳雅琳',
    objection_type: 'LEAD_TIME',
    objection_detail: '客戶被上一家供應商放過鳥，對交期完全沒信心，要求白紙黑字寫出到貨時間。',
    approach: '把安全庫存放在客戶端的寄售倉，並提供每週庫存回報，缺貨由我方負責調撥。',
    outcome: '導入後六個月零缺貨，客戶把另外兩個科別的用量也轉過來。',
    deal_value: 2_800_000,
    keywords: ['交期', '缺貨', '延遲', '到貨', '不確定', '寄售', '安全庫存', '醫院'],
    is_mock: true,
  },
  {
    id: 'sc_005',
    customer_name: '寶生連鎖藥局',
    customer_type: '連鎖藥局',
    date: '2025-02-18',
    owner_rep: '林思妤',
    objection_type: 'COMPLIANCE',
    objection_detail: '採購說我們送的法遵文件版本過期，稽核過不了，要求重新提供整套最新文件。',
    approach: '一次補齊最新版許可證與檢驗報告，並改成每季主動更新、附版本對照表。',
    outcome: '通過該年度稽核，成為指定供應商。',
    deal_value: 1_950_000,
    keywords: ['法遵', '文件', '版本', '許可證', '檢驗報告', '稽核', '合規', '連鎖藥局'],
    is_mock: true,
  },
  {
    id: 'sc_006',
    customer_name: '仁和醫院護理部',
    customer_type: '醫院',
    date: '2025-04-11',
    owner_rep: '王文彬',
    objection_type: 'SWITCHING_COST',
    objection_detail: '護理長擔心換品牌要重新教育訓練，人力吃不消，寧可繼續用舊的。',
    approach: '把訓練拆成 20 分鐘的交班時段短講，做三場並留影片，另外派人在前兩週駐點。',
    outcome: '兩週完成全單位轉換，沒有增加加班時數。',
    deal_value: 1_640_000,
    keywords: ['換品牌', '教育訓練', '轉換成本', '習慣', '護理', '駐點', '醫院'],
    is_mock: true,
  },
  {
    id: 'sc_007',
    customer_name: '中揚醫療通路',
    customer_type: '經銷商',
    date: '2025-05-29',
    owner_rep: '林思妤',
    objection_type: 'TERMS',
    objection_detail: '客戶要求帳期從 30 天延到 90 天，否則不下單，說同業都給得比我們寬鬆。',
    approach: '帳期維持 60 天，但改成月結對帳、單筆金額門檻以上才計息，並綁定季度回饋。',
    outcome: '雙方接受 60 天，該年度採購量成長 23%。',
    deal_value: 3_100_000,
    keywords: ['帳期', '付款條件', '票期', '月結', '回饋', '條件', '經銷商'],
    is_mock: true,
  },
];
