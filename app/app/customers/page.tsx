import Link from 'next/link';
import { AppHeader, Card, Row, Screen, Tag } from '@/components/ui';
import { searchAccounts } from '@/lib/db/repositories';
import { compactTwd } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const accounts = await searchAccounts({ limit: 50 });
  return (
    <Screen tab="/app/customers">
      <AppHeader>
        <h1 className="text-t19 font-semibold">客戶</h1>
        <p className="mt-1 text-t11 text-text-3">{accounts.length} 家 · 依 YTD 排序</p>
      </AppHeader>
      <div className="p-3.5">
        <Card>
          {accounts.map((a, i) => (
            <Row key={a.id} last={i === accounts.length - 1}>
              <Link href={`/app/customer/${a.id}`} className="block">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-t125 font-semibold">{a.name}</span>
                  <span className="shrink-0 font-mono text-t115">{compactTwd(a.revenue_ytd)}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  {a.tier ? <Tag>TIER {a.tier}</Tag> : null}
                  <span className="text-t11 text-text-3">{a.industry}</span>
                  {a.ar_overdue_days > 0 ? <Tag tone="warn">AR 逾期 {a.ar_overdue_days} 天</Tag> : null}
                </div>
              </Link>
            </Row>
          ))}
        </Card>
      </div>
    </Screen>
  );
}
