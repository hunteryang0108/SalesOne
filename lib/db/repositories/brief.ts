import { q1 } from '@/lib/db/client';
import { twd } from '@/lib/format';
import { shortDate, timeOf } from '@/lib/time';
import type { Alert, SalesRep, TodayBrief } from '@/types/domain';
import { queryExpenseDocuments } from './expenses';
import { listSchedules } from './schedules';
import { getAtRiskOrders } from './orders';
import { getTasks } from './tasks';
import { q } from '@/lib/db/client';
import type { Account } from '@/types/domain';

/** AR 逾期幾天才進「需要注意」。低於門檻的照樣在 Customer 360 看得到。 */
const AR_ALERT_DAYS = 30;

/**
 * get_today_brief。
 * alerts 全部由資料推導（AR 逾期、訂單延遲、高風險商機），沒有任何一句是模型寫的。
 */
export async function getTodayBrief(repId: string, date: string): Promise<TodayBrief> {
  const rep = await q1<SalesRep>('select * from sales_reps where id = $1', [repId]);
  const [schedule, tasks, arAccounts, riskyOrders, drafts] = await Promise.all([
    listSchedules({ owner_id: repId, from: date, to: date }),
    getTasks({ owner_id: repId, status: 'OPEN' }),
    q<Account>(
      `select * from accounts where owner_id = $1 and ar_overdue_days >= $2 order by ar_overdue_days desc`,
      [repId, AR_ALERT_DAYS],
    ),
    getAtRiskOrders(date),
    queryExpenseDocuments({ status: 'DRAFT' }),
  ]);

  const visitByAccount = new Map(schedule.filter((x) => x.account_id).map((x) => [x.account_id!, x]));

  const alerts: Alert[] = [];
  for (const a of arAccounts) {
    const m = visitByAccount.get(a.id);
    alerts.push({
      kind: 'AR_OVERDUE',
      account_id: a.id,
      account_name: a.name,
      title: `${a.name}應收逾期`,
      metric: `${a.ar_overdue_days} 天`,
      detail: [twd(a.ar_balance), m ? `${timeOf(m.starts_at)} ${m.title}前確認` : null]
        .filter(Boolean).join(' · '),
    });
  }
  for (const o of riskyOrders) {
    if (o.account_id && arAccounts.some((a) => a.id === o.account_id) && o.status !== 'DELAYED') continue;
    alerts.push({
      kind: 'ORDER_DELAYED',
      account_id: o.account_id,
      account_name: o.account_name,
      title: `${o.account_name} ${o.order_no} ${o.status === 'DELAYED' ? '延遲' : '部分出貨'}`,
      metric: `${o.shipped_percentage}%`,
      detail: `${o.shipped_percentage}% 已出，交期 ${shortDate(o.delivery_date)}`,
    });
  }

  // 報銷提醒：有草稿還沒提交。detail 只放事實（最早那張擺多久了），不做解釋。
  if (drafts.summary.count > 0) {
    const oldest = drafts.documents.reduce((a, d) => (d.date < a ? d.date : a), drafts.documents[0].date);
    alerts.push({
      kind: 'EXPENSE_DRAFT',
      account_id: '',
      account_name: '報銷',
      title: `${drafts.summary.count} 張報銷單還沒提交`,
      metric: twd(drafts.summary.amount),
      detail: `最早一張 ${shortDate(oldest)}`,
    });
  }

  return {
    date,
    rep,
    schedule: schedule.map((x) => ({
      id: x.id,
      time: timeOf(x.starts_at),
      ends: x.ends_at ? timeOf(x.ends_at) : null,
      kind: x.kind,
      account_id: x.account_id,
      account_name: x.account_name,
      title: x.title,
      location: x.location,
      meeting_id: x.meeting_id,
      organizer: x.created_via === 'CALENDAR' ? x.organizer : null,
    })),
    tasks,
    alerts,
  };
}
