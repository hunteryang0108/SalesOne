import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDb } from '../lib/db/client';

async function main() {
  const db = getDb();
  const sql = readFileSync(resolve(process.cwd(), 'lib/db/schema.sql'), 'utf8');
  await db.exec(sql);
  console.log('[migrate] schema applied');
  await db.end();
}

main().catch((err) => {
  console.error('[migrate] failed:', err);
  process.exit(1);
});
