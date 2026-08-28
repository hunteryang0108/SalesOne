import Link from 'next/link';
import { providerStatus } from '@/lib/ai/provider';
import { listLineUsers, recentDemoEvents, resolveRep } from '@/lib/db/repositories';
import { SCENARIOS } from '@/lib/demo/data';
import { activeScenario, counts } from '@/lib/demo/seed';
import { jobStats } from '@/lib/jobs/queue';
import { DemoConsole } from '@/components/demo-console';

export const dynamic = 'force-dynamic';

const CELLS: Array<[string, keyof Awaited<ReturnType<typeof counts>>]> = [
  ['ACCOUNT', 'accounts'],
  ['CONTACT', 'contacts'],
  ['OPP', 'opportunities'],
  ['ORDER', 'orders'],
  ['MEETING', 'meetings'],
  ['EXPENSE', 'expenses'],
];

function hhmm(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));
}

export default async function AdminPage() {
  const [rep, scenario, c, events, jobs] = await Promise.all([
    resolveRep(null), activeScenario(), counts(), recentDemoEvents(15), jobStats(),
  ]);
  const ai = await providerStatus();
  const lineUsers = await listLineUsers();

  return (
    <main className="mx-auto max-w-[600px] bg-canvas-doc px-5 py-8">
      <div className="rounded-card border border-line-2 bg-surface">
        <header className="flex items-center justify-between border-b border-line-2 px-5 py-4">
          <div>
            <h1 className="text-t15 font-semibold">Demo Console</h1>
            <p className="mt-1 font-mono text-t10 text-text-4">persona: {rep.name} · {rep.id}</p>
            <p className="mt-0.5 font-mono text-t10 text-text-4">
              ai: {ai.id ?? '未設定'}{ai.model ? ` · ${ai.model}` : ''}{ai.ready ? '' : ' · 未就緒'}
            </p>
            <p className="mt-0.5 font-mono text-t10 text-text-4">
              line users: {lineUsers.length}
              {lineUsers.length ? ` · ${lineUsers.map((u) => u.display_name ?? u.line_user_id.slice(0, 8)).join('、')}` : ''}
            </p>
          </div>
        </header>

        <DemoConsole
          scenarios={SCENARIOS.map((x) => ({ key: x.key, name: x.name }))}
          activeScenario={scenario}
        />

        <section className="border-b border-line-2 px-5 py-4">
          <p className="section-label">Data count</p>
          <div className="mt-2.5 grid grid-cols-6 border-t border-l border-line-2">
            {CELLS.map(([label, key]) => (
              <div key={key} className="border-r border-b border-line-2 px-2 py-2.5 text-center">
                <p className="font-mono text-t95 tracking-[0.05em] text-text-4">{label}</p>
                <p className="mt-1 text-t15 font-semibold">{c[key]}</p>
              </div>
            ))}
          </div>
          <p className="mt-2.5 font-mono text-t10 text-text-3">
            knowledge {c.knowledge_documents} · demo_events {c.demo_events} · jobs pending {jobs.PENDING} / failed {jobs.FAILED}
          </p>
        </section>

        <section className="px-5 py-4">
          <div className="flex items-baseline justify-between">
            <p className="section-label">Recent write actions</p>
            <span className="font-mono text-t10 text-text-4">demo_events</span>
          </div>
          <table className="mt-2.5 w-full border-collapse font-mono text-t11">
            <thead>
              <tr className="text-left text-text-4">
                <th className="border-b border-line-2 py-1.5 pr-2 font-normal">TIME</th>
                <th className="border-b border-line-2 py-1.5 pr-2 font-normal">TOOL</th>
                <th className="border-b border-line-2 py-1.5 pr-2 font-normal">TARGET</th>
                <th className="border-b border-line-2 py-1.5 font-normal">SOURCE</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="border-b border-line-3 py-1.5 pr-2 text-text-3">{hhmm(e.created_at)}</td>
                  <td className="border-b border-line-3 py-1.5 pr-2">{e.tool}</td>
                  <td className="border-b border-line-3 py-1.5 pr-2">{e.target}</td>
                  <td className="border-b border-line-3 py-1.5 text-text-3">{e.source}</td>
                </tr>
              ))}
              {events.length === 0 ? (
                <tr><td colSpan={4} className="py-3 text-text-3">還沒有任何寫入。跑一次 Demo 就會出現。</td></tr>
              ) : null}
            </tbody>
          </table>
        </section>
      </div>

      <p className="mt-4 text-t11 leading-[1.7] text-text-3">
        Reset Demo 會清空 contacts / expenses / meetings / tasks 的新增列與 demo_events，再依所選 Scenario 重跑 seed。
        <br />
        畫面入口：
        <Link href="/app/today" className="text-action"> Today</Link> ·
        <Link href="/app/customer/acc_007" className="text-action"> Customer 360</Link> ·
        <Link href="/app/meeting/mtg_118" className="text-action"> Meeting Review</Link> ·
        <Link href="/app/expense/exp_204" className="text-action"> Expense Review</Link>
      </p>
    </main>
  );
}
