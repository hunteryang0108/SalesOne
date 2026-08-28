import Link from 'next/link';
import { AppHeader, Card, CardHeader, Row, Screen, Tag } from '@/components/ui';
import { STAGE_TEXT } from '@/lib/ai/labels';
import { getOpportunities, getPipelineSummary } from '@/lib/db/repositories';
import { currentRep } from '@/lib/miniapp/session';
import { compactTwd } from '@/lib/format';
import { shortDate } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function PipelinePage() {
  const rep = await currentRep();
  const [opps, summary] = await Promise.all([
    getOpportunities({ owner_id: rep.id }),
    getPipelineSummary(rep.id),
  ]);
  const open = opps.filter((o) => !['WON', 'LOST'].includes(o.stage));

  return (
    <Screen tab="/app/pipeline">
      <AppHeader>
        <h1 className="text-t19 font-semibold">我的商機</h1>
        <div className="mt-3 flex gap-8">
          <div>
            <p className="text-t19 font-semibold leading-tight">{compactTwd(summary.total_amount)}</p>
            <p className="mt-0.5 font-mono text-t105 text-text-4">{summary.count} opportunities</p>
          </div>
          <div>
            <p className="text-t19 font-semibold leading-tight">{summary.high_risk_count}</p>
            <p className="mt-0.5 font-mono text-t105 text-text-4">high risk</p>
          </div>
        </div>
      </AppHeader>
      <div className="p-3.5">
        <Card>
          <CardHeader title="進行中" meta={String(open.length)} />
          {open.map((o, i) => (
            <Row key={o.id} last={i === open.length - 1}>
              <Link href={`/app/customer/${o.account_id}`} className="block">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-t125 font-medium">{o.name}</span>
                  <span className="shrink-0 font-mono text-t125 font-medium">{compactTwd(o.amount)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Tag>{STAGE_TEXT[o.stage] ?? o.stage}</Tag>
                  <Tag>{o.probability}%</Tag>
                  {o.competitor ? <Tag tone="warn">{o.competitor}</Tag> : null}
                  {o.risk === 'HIGH' ? <Tag tone="warn">HIGH RISK</Tag> : null}
                </div>
                <p className="mt-1.5 text-t11 text-text-3">
                  {o.account_name} · 預計 {shortDate(o.close_date)} 結案
                </p>
              </Link>
            </Row>
          ))}
        </Card>
      </div>
    </Screen>
  );
}
