import { q } from '@/lib/db/client';
import { parseChineseAmount } from '@/lib/format';
import type { Order } from '@/types/domain';

export type OrderWithAccount = Order & { account_name: string };

/**
 * search_orders。
 * amount_approx 支援中文金額（「180 萬」），比對容差 ±5%（SPEC.md §1）。
 */
export async function searchOrders(opts: {
  customer?: string; order_no?: string; amount_approx?: string | number; status?: string; limit?: number;
}): Promise<OrderWithAccount[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.customer) { params.push(`%${opts.customer}%`); where.push(`a.name ilike $${params.length}`); }
  if (opts.order_no) { params.push(`%${opts.order_no}%`); where.push(`o.order_no ilike $${params.length}`); }
  if (opts.status) { params.push(opts.status); where.push(`o.status = $${params.length}`); }

  const amount = opts.amount_approx == null ? null : parseChineseAmount(opts.amount_approx);
  if (amount != null) {
    params.push(Math.round(amount * 0.95));
    params.push(Math.round(amount * 1.05));
    where.push(`o.amount between $${params.length - 1} and $${params.length}`);
  }

  params.push(Math.min(opts.limit ?? 10, 50));
  return q<OrderWithAccount>(
    `select o.*, a.name as account_name
     from orders o join accounts a on a.id = o.account_id
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by o.delivery_date desc limit $${params.length}`,
    params,
  );
}

export async function getOrdersByAccount(accountId: string): Promise<Order[]> {
  return q<Order>('select * from orders where account_id = $1 order by delivery_date desc', [accountId]);
}

/** Today 的警示來源之一：延遲或部分出貨且交期在七天內。 */
export async function getAtRiskOrders(fromDate: string): Promise<OrderWithAccount[]> {
  return q<OrderWithAccount>(
    `select o.*, a.name as account_name
     from orders o join accounts a on a.id = o.account_id
     where o.status = 'DELAYED'
        or (o.status = 'PARTIAL_SHIPPED' and o.delivery_date <= ($1::date + interval '7 day'))
     order by o.delivery_date asc`,
    [fromDate],
  );
}
