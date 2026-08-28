import { Screen } from '@/components/ui';

/**
 * MINI App 的進入點（LIFF 的 primary redirect URL）。
 *
 * 這裡**不能**做 server-side redirect。LINE 會把原始路徑放在 `?liff.state=`、
 * 把授權資訊放在 `?access_token=` 帶到這個網址上，`liff.init()` 讀到之後才會轉去真正的目的地。
 * 提早改網址會把這些參數吃掉，深連結（卡片上的「開啟 Customer 360」）就會全部失效。
 *
 * 實際的轉址在 MiniAppBoot 裡，等 liff.init() resolve 之後才做。
 * 這頁只負責在那零點幾秒內顯示骨架。
 */
export const dynamic = 'force-dynamic';

export default async function MiniAppEntry({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  // 進入點收到什麼參數，是排查深連結問題的唯一依據 —— 印出來，但遮掉授權資訊。
  const keys = Object.keys(params);
  if (keys.length) {
    const safe = Object.fromEntries(
      keys.map((k) => [k, /token|code/i.test(k) ? '<已遮蔽>' : String(params[k])]),
    );
    console.log('[miniapp] 進入點收到參數:', JSON.stringify(safe));
  } else {
    console.log('[miniapp] 進入點沒有任何參數（沒有 liff.state，會導向 /app/today）');
  }

  return (
    <Screen>
      <div className="animate-pulse space-y-3 p-3.5 pt-6">
        <div className="h-4 w-28 rounded bg-line-3" />
        <div className="h-6 w-40 rounded bg-line-3" />
        <div className="h-24 rounded-card bg-surface" />
        <div className="h-32 rounded-card bg-surface" />
      </div>
    </Screen>
  );
}
