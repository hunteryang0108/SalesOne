import { q, q1 } from '@/lib/db/client';
import type { Opportunity } from '@/types/domain';

export type OpportunityWithAccount = Opportunity & { account_name: string };

export async function getOpportunity(id: string): Promise<Opportunity | null> {
  return q1<Opportunity>('select * from opportunities where id = $1', [id]);
}

export async function getOpportunities(opts: {
  account_id?: string; owner_id?: string; stage?: string; risk?: string; limit?: number;
}): Promise<OpportunityWithAccount[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.account_id) { params.push(opts.account_id); where.push(`o.account_id = $${params.length}`); }
  if (opts.owner_id) { params.push(opts.owner_id); where.push(`a.owner_id = $${params.length}`); }
  if (opts.stage) { params.push(opts.stage); where.push(`o.stage = $${params.length}`); }
  if (opts.risk) { params.push(opts.risk); where.push(`o.risk = $${params.length}`); }
  params.push(Math.min(opts.limit ?? 50, 100));
  return q<OpportunityWithAccount>(
    `select o.*, a.name as account_name
     from opportunities o join accounts a on a.id = o.account_id
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by o.amount desc limit $${params.length}`,
    params,
  );
}

const OPEN_STAGES = ['QUALIFY', 'PROPOSAL', 'NEGOTIATION', 'CLOSING'];

/** Today 的 Pipeline 卡片：總額、件數、高風險數、各 stage 佔比。 */
export async function getPipelineSummary(ownerId: string) {
  const rows = await getOpportunities({ owner_id: ownerId });
  const open = rows.filter((o) => OPEN_STAGES.includes(o.stage));
  const byStage = OPEN_STAGES.map((stage) => ({
    stage,
    count: open.filter((o) => o.stage === stage).length,
    amount: open.filter((o) => o.stage === stage).reduce((s, o) => s + o.amount, 0),
  }));
  return {
    total_amount: open.reduce((s, o) => s + o.amount, 0),
    count: open.length,
    high_risk_count: open.filter((o) => o.risk === 'HIGH').length,
    by_stage: byStage,
  };
}

export type OpportunityDiff = { field: string; from: string | null; to: string | null };

export async function updateOpportunity(
  id: string,
  patch: { stage?: string; probability?: number; risk?: string; close_date?: string; note?: string },
): Promise<{ opportunity: Opportunity; diff: OpportunityDiff[] } | null> {
  const before = await getOpportunity(id);
  if (!before) return null;

  const allowed = ['stage', 'probability', 'risk', 'close_date'] as const;
  const entries = allowed
    .filter((k) => patch[k] !== undefined && String(patch[k]) !== String(before[k as keyof Opportunity] ?? ''))
    .map((k) => [k, patch[k]] as const);

  if (!entries.length) return { opportunity: before, diff: [] };

  const sets = entries.map(([k], i) => `${k} = $${i + 2}`);
  const rows = await q<Opportunity>(
    `update opportunities set ${sets.join(', ')} where id = $1 returning *`,
    [id, ...entries.map(([, v]) => v)],
  );
  const after = rows[0];
  const diff: OpportunityDiff[] = entries.map(([k]) => ({
    field: k,
    from: before[k as keyof Opportunity] == null ? null : String(before[k as keyof Opportunity]),
    to: after[k as keyof Opportunity] == null ? null : String(after[k as keyof Opportunity]),
  }));
  return { opportunity: after, diff };
}
