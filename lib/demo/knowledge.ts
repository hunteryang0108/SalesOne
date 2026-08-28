/** Sales Content（Flow F）用的知識庫。24 篇：案例 / 產品 / FAQ / Battle Card。 */
import type { KnowledgeDoc } from '@/types/domain';

export const knowledgeDocuments: KnowledgeDoc[] = [
  { id: 'kb_001', type: 'CASE', industry: '電子製造', product: '視覺檢測', title: '電子組裝廠三線視覺檢測導入：不良流出率降 62%', content: '客戶為中型 EMS 廠，原本以人工目檢為主，換線頻繁導致漏檢。導入三條產線的 AOI 視覺檢測後，不良流出率由 1.8% 降至 0.68%，目檢人力由 9 人減為 3 人，投資回收期 14 個月。關鍵是換線時的模型切換時間壓在 90 秒內。', tags: ['AOI', '不良率', '回收期'] },
  { id: 'kb_002', type: 'CASE', industry: '電子製造', product: '視覺檢測', title: 'PCB 廠分批導入 vs 一次到位的成本差', content: '同一客戶先做一條產線再擴充，兩年總持有成本比一次導入三條高出約 18%，主要來自重複的整合工時與第二次停機。建議在預算允許時一次規劃控制器架構，實體分批上線。', tags: ['TCO', '分批導入'] },
  { id: 'kb_003', type: 'CASE', industry: '精密機械', product: 'AGV', title: '精密加工廠夜班 AGV 無人搬運', content: '導入 6 台 AGV 負責夜班在製品搬運，夜班搬運人力由 4 人降至 1 人監控，月均搬運延誤由 22 次降至 3 次。動線改造費用佔總投資 15%，須先做完整盤點。', tags: ['AGV', '夜班', '動線'] },
  { id: 'kb_004', type: 'CASE', industry: '鋼鐵', product: '熱處理監控', title: '熱處理爐溫監控平台單線 PoC 到全廠', content: '先在單一爐線做三個月 PoC，證明爐溫異常提前 12 分鐘預警後才擴大。全廠導入後年度重工成本下降約 NT$ 640 萬。', tags: ['PoC', '預警', '重工'] },
  { id: 'kb_005', type: 'CASE', industry: '光電', product: '能耗管理', title: '太陽能模組廠能耗管理：契約容量最佳化', content: '透過即時負載監控與尖峰移轉，年度電費下降 9.4%，並避免兩次超約罰款。導入期 10 週。', tags: ['能耗', '契約容量'] },
  { id: 'kb_006', type: 'CASE', industry: '化工', product: '感測升級', title: '反應槽防蝕感測器汰換', content: '原本感測器平均壽命 7 個月，改用 PFA 包覆型後延長至 26 個月，年度維護工時減少 340 小時。', tags: ['防蝕', '維護'] },
  { id: 'kb_007', type: 'CASE', industry: '食品', product: '冷鏈追蹤', title: '冷鏈配送溫度異常即時通報', content: '兩條路線試導入，溫度異常通報準確率 97%，客訴件數下降 41%。擴大到全部 14 條路線的邊際成本很低。', tags: ['冷鏈', '客訴'] },
  { id: 'kb_008', type: 'CASE', industry: '紡織', product: '品質追溯', title: '染整批次追溯縮短客訴處理', content: '批次追溯上線後，客訴原因釐清時間由平均 5 天縮短至 8 小時。', tags: ['追溯', '客訴'] },
  { id: 'kb_010', type: 'PRODUCT', industry: null, product: '視覺檢測', title: '視覺檢測系統 VS-300 規格摘要', content: '支援每分鐘 120 件檢測、8 種缺陷分類、換線模型切換 90 秒內。標配一年保固，可加購三年到府維護。控制器可同時掛載 4 條產線相機。', tags: ['規格', '保固'] },
  { id: 'kb_011', type: 'PRODUCT', industry: null, product: '視覺檢測', title: 'VS-300 三年 TCO 組成', content: 'TCO = 硬體 + 整合工時 + 年度維護 + 備品 + 停機損失。三年維護合約含四次到府校正與備品替換；自行維護時需計入平均 6 小時/次的停機。', tags: ['TCO', '維護'] },
  { id: 'kb_012', type: 'PRODUCT', industry: null, product: 'AGV', title: 'AGV A-50 規格摘要', content: '載重 500kg、續航 8 小時、自動充電、支援 SLAM 與磁條混合導航。可與 MES 以 REST 介接。', tags: ['規格', 'MES'] },
  { id: 'kb_013', type: 'PRODUCT', industry: null, product: '熱處理監控', title: '爐溫監控模組 TM-20', content: '16 通道熱電偶輸入，取樣 1 秒，支援異常預測模型，可離線運作 72 小時。', tags: ['規格'] },
  { id: 'kb_014', type: 'PRODUCT', industry: null, product: '能耗管理', title: '能耗管理平台 EM-Cloud', content: '支援契約容量預警、尖峰移轉建議、碳排報表輸出（符合 GHG Protocol 範疇二）。', tags: ['能耗', '碳排'] },
  { id: 'kb_015', type: 'PRODUCT', industry: null, product: '冷鏈追蹤', title: '冷鏈追蹤裝置 CT-10', content: '車載溫濕度記錄與 4G 回傳，電池續航 30 天，異常即時推播。', tags: ['規格'] },
  { id: 'kb_020', type: 'BATTLE_CARD', industry: '電子製造', product: '視覺檢測', title: 'Battle Card：競品 A（視覺檢測）', content: '競品 A 強項是硬體單價低約 12%，弱項是換線模型切換需 4-6 分鐘、缺陷分類僅 4 種、維護需送修（平均 5 個工作天）。應對：把停機損失納入 TCO 比較，並強調到府維護與 90 秒切換。客戶若已拿到競品 POC 報價，先確認報價是否含三年維護與備品。', tags: ['競品 A', 'TCO', '停機'] },
  { id: 'kb_021', type: 'BATTLE_CARD', industry: '金屬加工', product: null, title: 'Battle Card：競品 B（續約價格戰）', content: '競品 B 常以低 10-15% 報價切入既有客戶，但服務據點集中北部，中南部到場時間平均 2 天。應對：以在地服務與既有整合成本切入，提供續約期間的服務等級承諾（SLA）。', tags: ['競品 B', 'SLA', '續約'] },
  { id: 'kb_022', type: 'BATTLE_CARD', industry: '精密機械', product: 'AGV', title: 'Battle Card：競品 C（AGV）', content: '競品 C 導航穩定但不支援磁條混合，舊廠改造需重鋪地面。應對：強調混合導航可分階段改造，第一階段不停產。', tags: ['競品 C', '改造'] },
  { id: 'kb_030', type: 'FAQ', industry: null, product: '視覺檢測', title: 'FAQ：導入需要停機多久？', content: '單線安裝與校機約 1.5 天，可安排在週末或歲修；多線導入建議分批，單次停機不超過 2 天。', tags: ['停機', '導入'] },
  { id: 'kb_031', type: 'FAQ', industry: null, product: null, title: 'FAQ：投資回收期怎麼算？', content: '回收期 =（硬體 + 整合）/（每月人力節省 + 不良流出成本節省 + 重工節省）。多數電子製造客戶落在 12-18 個月。', tags: ['ROI', '回收期'] },
  { id: 'kb_032', type: 'FAQ', industry: null, product: null, title: 'FAQ：付款條件與保固？', content: '標準為簽約 30%、到貨 50%、驗收 20%，保固一年。可談三年維護合約，年費約硬體的 8%。', tags: ['付款', '保固'] },
  { id: 'kb_033', type: 'FAQ', industry: null, product: null, title: 'FAQ：可以先做 PoC 嗎？', content: '可以。標準 PoC 為單線 8-12 週，費用可於正式合約中折抵。', tags: ['PoC'] },
  { id: 'kb_034', type: 'FAQ', industry: null, product: null, title: 'FAQ：資料留在客戶端還是雲端？', content: '預設全部在客戶端內網；需要跨廠報表時才用私有雲，資料不出客戶 VPC。', tags: ['資安', '部署'] },
  { id: 'kb_035', type: 'FAQ', industry: null, product: 'AGV', title: 'FAQ：AGV 需要改造地面嗎？', content: 'SLAM 導航不需要，但反光地面與頻繁變動的暫存區會影響定位，建議混合磁條。', tags: ['AGV', '改造'] },
  { id: 'kb_036', type: 'FAQ', industry: null, product: null, title: 'FAQ：如何處理「預算要等董事會」？', content: '先鎖定技術規格與驗收條件，把商務條件做成有效期到董事會後兩週的正式報價，並提供分期或分階段導入方案降低單次決策金額。', tags: ['決策', '議價'] },
];
