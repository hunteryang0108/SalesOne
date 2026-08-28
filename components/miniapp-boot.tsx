'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/**
 * LINE MINI App 的開機程序，包在 /app/* 的 layout 外層。
 *
 *   liff.init() → 沒登入就 liff.login() → liff.getIDToken() → POST /api/auth/liff
 *   後端驗完 token 發 cookie，再 router.refresh() 讓 server component 用真的使用者重畫。
 *
 * liffId 由 server layout 從 env 讀好傳進來（不用 NEXT_PUBLIC_*，
 * 否則會在 docker build 時就被烤進 image，換 LIFF ID 得重 build）。
 * 沒設定時整段跳過，本機開發照樣能開頁面。
 *
 * 網址處理有兩條規矩，違反了深連結就會壞：
 *  1. `liff.init()` resolve 之前不可以動 query string ——
 *     LINE 把原始路徑放在 `?liff.state=`、授權資訊放在 `?access_token=`，都在那上面。
 *  2. 有 `liff.state` 時 SDK 自己會轉去目的地；沒有的話才由我們送到 /app/today。
 */
const ENTRY_PATH = '/app';
const HOME_PATH = '/app/today';

export function MiniAppBoot({ liffId, children }: { liffId?: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [error, setError] = useState<string | null>(null);
  const atEntry = pathname === ENTRY_PATH;

  useEffect(() => {
    if (!liffId) {
      // 本機開發沒有 LIFF，進入點直接帶到今日工作
      if (atEntry) router.replace(HOME_PATH);
      return;
    }

    // 先把 liff.state 讀下來（只讀不改）。
    // 正常情況 liff.init() 會自己轉去這個位置；萬一某版 SDK 沒做，下面自己補。
    const pendingState = new URLSearchParams(window.location.search).get('liff.state');

    let cancelled = false;
    (async () => {
      try {
        const liff = (await import('@line/liff')).default;
        if (cancelled) return;
        // 這一步會處理 liff.state：有原始路徑的話 SDK 會自己把頁面轉過去，
        // 後面的程式就不會執行到。
        await liff.init({ liffId });

        if (!liff.isLoggedIn()) {
          // 外部瀏覽器開啟時導去 LINE 登入；LIFF browser 內通常已經是登入狀態
          liff.login({ redirectUri: window.location.href });
          return;
        }

        const idToken = liff.getIDToken();
        if (!idToken) throw new Error('拿不到 ID token，請確認 MINI App channel 的 scope 有勾 openid');

        const res = await fetch('/api/auth/liff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_token: idToken }),
        });
        if (!res.ok) throw new Error((await res.json())?.error?.message ?? `登入失敗（${res.status}）`);

        if (cancelled) return;

        // 重新讀一次真實網址。liff.init() 可能已經處理掉 liff.state 把我們送到目的地了，
        // 而且它若是用 history API 換網址，usePathname() 的值不會更新 —— 用舊值判斷會把人抓回首頁。
        const actualPath = window.location.pathname;

        if (actualPath !== ENTRY_PATH) {
          // 已經在目的地。若 Next 的 router 還停在進入點（SDK 用 history API 換的），讓它跟上
          if (pathname === ENTRY_PATH) router.replace(actualPath + window.location.search);
          else router.refresh();
          return;
        }

        // 仍停在進入點：有 liff.state 就自己補轉，沒有才去今日工作
        if (pendingState) {
          const target = pendingState.startsWith('/') ? pendingState : `/${pendingState}`;
          router.replace(`${ENTRY_PATH}${target}`);
        } else {
          router.replace(HOME_PATH);
        }
      } catch (err) {
        if (cancelled) return;
        setError((err as Error).message);
        // 登入失敗也別把使用者卡在空白的進入點
        if (window.location.pathname === ENTRY_PATH) router.replace(HOME_PATH);
      }
    })();

    return () => { cancelled = true; };
  }, [router, pathname, liffId, atEntry]);

  return (
    <>
      {error ? (
        <p className="bg-warn-bg px-3.5 py-2 text-t11 text-warn">
          LINE 登入失敗：{error}（畫面仍以預設業務身分顯示）
        </p>
      ) : null}
      {children}
    </>
  );
}

/** 寫入完成後把 MINI App 關掉、回到聊天室 —— 這是 LINE 的標準收尾動作。 */
export async function closeMiniApp(): Promise<boolean> {
  try {
    const liff = (await import('@line/liff')).default;
    if (!liff.isInClient()) return false;
    liff.closeWindow();
    return true;
  } catch {
    return false;
  }
}
