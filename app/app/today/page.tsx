import { getPipelineSummary, getTodayBrief } from '@/lib/db/repositories';
import { currentIdentity } from '@/lib/miniapp/session';
import { compactTwd } from '@/lib/format';
import { STAGE_ORDER, STAGE_TEXT } from '@/lib/ai/labels';
import { clock, shortDate, today } from '@/lib/time';
import { AppHeader, Card, CardHeader, Row, Screen } from '@/components/ui';
import { Timeline } from './_timeline';

export const dynamic = 'force-dynamic';

const WEEKDAY = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

/** 摘要句由 brief 的數字組成，不經模型 —— 這一句裡的每個數字都查得到來源。 */
function headline(events: number, alerts: number, firstAlert?: string): string {
  const parts = [`今天 ${events} 件行程、${alerts} 件需要先處理的警示。`];
  if (firstAlert) parts.push(`${firstAlert}`);
  return parts.join('');
}

export default async function TodayPage() {
  const date = today();
  const identity = await currentIdentity();
  const rep = identity.rep;
  const brief = await getTodayBrief(rep.id, date);
  const pipeline = await getPipelineSummary(rep.id);

  // 用 UTC 解析純日期字串，避免時區把星期算差一天
  const dateLine = `${date.replace(/-/g, ' / ')} ${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;
  const firstAlert = brief.alerts[0];

  return (
    <Screen tab="/app/today">
      <AppHeader>
        <p className="font-mono text-t105 text-text-4">{dateLine}</p>
        <h1 className="mt-1.5 text-t19 font-semibold">早安，{identity.display_name}</h1>
        <p className="mt-2 text-t12 leading-[1.55] text-text-2">
          {headline(brief.schedule.length, brief.alerts.length,
            firstAlert ? `${firstAlert.account_name}${firstAlert.kind === 'AR_OVERDUE' ? '對帳前建議先看 AR' : '的出貨要盯一下'}。` : undefined)}
        </p>
      </AppHeader>

      <div className="space-y-3 p-3.5">
        {/* 今日時間軸：提醒與行程排成一條線 */}
        <Card>
          <CardHeader title="今天" meta={`${brief.schedule.length} 件`} />
          <Timeline brief={brief} now={clock()} />
        </Card>

        {/* Pipeline 本季 */}
        <Card>
          <CardHeader title="Pipeline 本季" meta="全部" />
          <div className="px-3.5 pb-3.5">
            <div className="flex gap-8">
              <div>
                <p className="text-t19 font-semibold leading-tight">{compactTwd(pipeline.total_amount)}</p>
                <p className="mt-0.5 font-mono text-t105 text-text-4">{pipeline.count} 案</p>
              </div>
              <div>
                <p className="text-t19 font-semibold leading-tight">{pipeline.high_risk_count}</p>
                <p className="mt-0.5 font-mono text-t105 text-text-4">高風險</p>
              </div>
            </div>
            <div className="mt-3.5 flex h-1.5 gap-[3px]">
              {pipeline.by_stage.map((s, i) => (
                <div
                  key={s.stage}
                  className="rounded-[2px]"
                  style={{
                    flex: Math.max(1, s.count),
                    backgroundColor: ['#17191c', '#4b4e50', '#a8a49c', '#dcd9d2'][i] ?? '#dcd9d2',
                  }}
                  title={`${STAGE_TEXT[s.stage] ?? s.stage} ${s.count} 案`}
                />
              ))}
            </div>
            <p className="mt-2 font-mono text-t10 text-text-4">{STAGE_ORDER.join(' · ')}</p>
          </div>
        </Card>

        {/* 待辦 */}
        <Card>
          <CardHeader title={`待辦 ${brief.tasks.length}`} />
          {brief.tasks.map((t, i) => (
            <Row key={t.id} last={i === brief.tasks.length - 1}>
              <div className="flex items-start gap-2.5">
                <span className="mt-[2px] block h-3.5 w-3.5 shrink-0 rounded-[3px] border-[1.5px] border-[#b9b6ae]" />
                <div className="min-w-0 flex-1">
                  <p className="text-t12 leading-[1.5]">{t.title}</p>
                  <p className={`mt-0.5 font-mono text-t10 ${t.due_date === date ? 'text-warn' : 'text-text-4'}`}>
                    {t.due_date === date ? '今天' : shortDate(t.due_date)}
                  </p>
                </div>
              </div>
            </Row>
          ))}
        </Card>
      </div>
    </Screen>
  );
}
