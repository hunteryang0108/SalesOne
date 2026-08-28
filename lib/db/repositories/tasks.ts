import { q, q1 } from '@/lib/db/client';
import type { Task } from '@/types/domain';

export type TaskWithAccount = Task & { account_name: string | null };

export async function getTasks(opts: {
  owner_id: string; due_before?: string; status?: string; limit?: number;
}): Promise<TaskWithAccount[]> {
  const params: unknown[] = [opts.owner_id];
  const where = ['t.owner_id = $1'];
  if (opts.due_before) { params.push(opts.due_before); where.push(`t.due_date <= $${params.length}`); }
  if (opts.status) { params.push(opts.status); where.push(`t.status = $${params.length}`); }
  params.push(Math.min(opts.limit ?? 20, 100));
  return q<TaskWithAccount>(
    `select t.*, a.name as account_name
     from tasks t left join accounts a on a.id = t.account_id
     where ${where.join(' and ')}
     order by t.due_date asc nulls last limit $${params.length}`,
    params,
  );
}

export async function nextTaskId(): Promise<string> {
  const r = await q1<{ max: string | null }>(
    `select max(nullif(regexp_replace(id, '^tsk_', ''), '')) as max from tasks where id ~ '^tsk_[0-9]+$'`,
  );
  return `tsk_${String(Number(r?.max ?? 0) + 1).padStart(3, '0')}`;
}

export async function insertTask(t: {
  id: string; owner_id: string; account_id: string | null; title: string; due_date: string | null;
}): Promise<Task> {
  const rows = await q<Task>(
    `insert into tasks (id, owner_id, account_id, title, due_date, status)
     values ($1,$2,$3,$4,$5,'OPEN') returning *`,
    [t.id, t.owner_id, t.account_id, t.title, t.due_date],
  );
  return rows[0];
}

export async function setTaskStatus(id: string, status: 'OPEN' | 'DONE'): Promise<Task | null> {
  const rows = await q<Task>('update tasks set status = $2 where id = $1 returning *', [id, status]);
  return rows[0] ?? null;
}
