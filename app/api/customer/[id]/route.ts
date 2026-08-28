/** MINI App 的 Customer 360。與 get_customer_360 tool 共用同一個 repository 函式。 */
import { NextResponse } from 'next/server';
import { getCustomer360 } from '@/lib/db/repositories';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getCustomer360(id);
  if (!data) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: `查不到 ${id}` } }, { status: 404 });
  }
  return NextResponse.json({ ok: true, data });
}
