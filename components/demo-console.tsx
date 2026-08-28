'use client';

import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { resetDemoAction, type ResetResult } from '@/app/admin/actions';

/**
 * Demo Console 的操作區。
 * 用 useActionState 是為了讓結果（成功或失敗原因）留在畫面上 ——
 * Reset 成功時各表筆數往往跟重置前一樣，沒有回饋的話會讓人以為按鈕壞了。
 */
export function DemoConsole({
  scenarios,
  activeScenario,
}: {
  scenarios: Array<{ key: string; name: string }>;
  activeScenario: string;
}) {
  const router = useRouter();
  const [result, action, pending] = useActionState<ResetResult | null, FormData>(resetDemoAction, null);

  useEffect(() => {
    if (result?.ok) router.refresh();
  }, [result, router]);

  return (
    <>
      <form action={action} className="contents">
        <div className="flex items-start justify-between gap-4 border-b border-line-2 px-5 py-4">
          <div className="min-w-0">
            <p className="section-label">Scenario</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {scenarios.map((s) => (
                <button
                  key={s.key}
                  type="submit"
                  name="scenario"
                  value={s.key}
                  disabled={pending}
                  className={`rounded-chip px-[11px] py-[5px] text-t11 disabled:opacity-50 ${
                    s.key === activeScenario ? 'bg-ink text-white' : 'border border-line-1 bg-surface text-text-2'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-t10 text-text-3">
              點任一個 Scenario 會重跑 seed 並切換過去。Reset Demo 則是用目前的情境重來一次。
            </p>
          </div>

          <button
            type="submit"
            name="scenario"
            value={activeScenario}
            disabled={pending}
            className="tap shrink-0 rounded-btn bg-ink px-4 text-t125 font-semibold text-white disabled:opacity-50"
          >
            {pending ? '重置中…' : 'Reset Demo'}
          </button>
        </div>
      </form>

      {result ? (
        <div
          className={`border-b px-5 py-3 text-t11 ${
            result.ok
              ? 'border-action-line bg-action-bg text-action'
              : 'border-warn-line bg-warn-bg text-warn'
          }`}
        >
          <span className="font-mono">{result.at}</span> · {result.message}
          {result.counts ? (
            <span className="ml-2 font-mono text-text-3">
              {Object.entries(result.counts).map(([k, v]) => `${k} ${v}`).join(' · ')}
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
