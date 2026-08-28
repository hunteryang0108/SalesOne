import { MiniAppBoot } from '@/components/miniapp-boot';
import { miniAppId } from '@/lib/line/client';

/**
 * /app/* 全部是 LINE MINI App 的頁面，共用同一段開機程序。
 * liffId 在伺服器端讀，避免 NEXT_PUBLIC_* 在 build 時被寫死。
 */
export default function MiniAppLayout({ children }: { children: React.ReactNode }) {
  return <MiniAppBoot liffId={miniAppId()}>{children}</MiniAppBoot>;
}
