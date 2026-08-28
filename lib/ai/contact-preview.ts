/**
 * Flow B 的中段：名片辨識結果 → 找 Account → 判重 → Contact Preview。
 * 比對與分數都由 repository 的確定性規則產生，模型不參與這一段。
 */
import { searchAccounts, searchContacts } from '@/lib/db/repositories';
import { LOW_CONFIDENCE_THRESHOLD, type BusinessCardExtraction, type ContactPreview } from './schemas';

const DUPLICATE_THRESHOLD = 0.6;

export async function buildContactPreview(card: BusinessCardExtraction): Promise<ContactPreview> {
  const matched = await matchAccount(card.company_name);

  const duplicates = matched
    ? (await searchContacts({
        account_id: matched.account.id,
        name: card.person_name || undefined,
        email: card.email ?? undefined,
        phone: card.mobile ?? card.phone ?? undefined,
      }))
      .filter((c) => c.match_score >= DUPLICATE_THRESHOLD)
      .map((c) => ({
        contact_id: c.id,
        name: c.name,
        title: c.title,
        score: c.match_score,
        reason: duplicateReason(c.match_score, c.title, card.title),
      }))
    : [];

  // 比對不到既有客戶時不再走死路：名片上有公司名就提議開一家新的，
  // 使用者在卡片上按「建立客戶並建檔」一次確認。連公司名都沒讀到才要人自己補。
  const newAccount = !matched && card.company_name.trim()
    ? { name: card.company_name.trim() }
    : null;

  const needs: string[] = [];
  if (!matched && !newAccount) needs.push('account_id');
  if (!card.person_name) needs.push('name');

  const low = Object.entries(card.confidence)
    .filter(([, v]) => v < LOW_CONFIDENCE_THRESHOLD)
    .map(([k]) => k);

  return {
    matched_account: matched
      ? { id: matched.account.id, name: matched.account.name, match_reason: matched.reason }
      : null,
    duplicate_candidates: duplicates,
    new_account: newAccount,
    proposed_contact: {
      name: card.person_name,
      title: card.title,
      email: card.email,
      phone: card.mobile ?? card.phone,
    },
    needs_user_input: needs,
    low_confidence_fields: low,
    action: 'create_contact',
  };
}

async function matchAccount(companyName: string) {
  if (!companyName) return null;
  const exact = await searchAccounts({ q: companyName, limit: 5 });
  const hit = exact.find((a) => a.name === companyName);
  if (hit) return { account: hit, reason: 'company_name exact' };
  if (exact.length === 1) return { account: exact[0], reason: 'company_name partial' };

  // 「宏達電子股份有限公司」→ 去掉組織後綴再試一次
  const stripped = companyName.replace(/(股份有限公司|有限公司|企業社|工業社|公司)$/u, '');
  if (stripped && stripped !== companyName) {
    const again = await searchAccounts({ q: stripped, limit: 5 });
    const hit2 = again.find((a) => a.name === stripped) ?? (again.length === 1 ? again[0] : null);
    if (hit2) return { account: hit2, reason: 'company_name normalized' };
  }
  return null;
}

function duplicateReason(score: number, existingTitle: string | null, cardTitle: string | null): string {
  const parts = [`相似度 ${score.toFixed(2)}`];
  if (existingTitle && cardTitle && existingTitle !== cardTitle) parts.push('職稱不同');
  else if (existingTitle && !cardTitle) parts.push('名片未標職稱');
  return parts.join('，');
}
