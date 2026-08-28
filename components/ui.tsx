import Link from 'next/link';
import type { ReactNode } from 'react';

export function Card({ children, accent, className = '' }: { children: ReactNode; accent?: 'warn'; className?: string }) {
  return (
    <section
      className={`rounded-card bg-surface ${accent === 'warn' ? 'border-l-[3px] border-l-warn' : ''} ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({ title, meta }: { title: string; meta?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-3.5 pt-3 pb-2">
      <h2 className="text-t125 font-semibold">{title}</h2>
      {meta ? <span className="font-mono text-t105 text-text-4">{meta}</span> : null}
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="section-label">{children}</p>;
}

export function Tag({
  children, tone = 'ink',
}: { children: ReactNode; tone?: 'ink' | 'action' | 'warn' }) {
  const tones = {
    ink: 'text-ink border-line-1',
    action: 'text-action border-action-line bg-action-bg',
    warn: 'text-warn border-warn-line bg-warn-bg',
  } as const;
  return (
    <span className={`inline-block rounded-tag border px-[6px] py-[2px] font-mono text-t10 leading-none ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Row({ children, last = false }: { children: ReactNode; last?: boolean }) {
  return <div className={`px-3.5 py-2.5 ${last ? '' : 'border-b border-line-3'}`}>{children}</div>;
}

export function KPI({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className="flex-1">
      <p className="font-mono text-t10 tracking-[0.05em] text-text-4">{label}</p>
      <p className={`mt-1 text-t15 font-semibold ${tone === 'warn' ? 'text-warn' : ''}`}>{value}</p>
    </div>
  );
}

export function ActionButton({
  children, href, onClick, type = 'button',
}: { children: ReactNode; href?: string; onClick?: () => void; type?: 'button' | 'submit' }) {
  const cls = 'inline-flex items-center rounded-btn border border-action-line px-[9px] py-[4px] text-t11 font-medium text-action';
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} className={cls}>{children}</button>;
}

const TABS = [
  { href: '/app/today', label: '看板' },
  { href: '/app/schedule', label: '日程' },
  { href: '/app/customers', label: '客戶' },
  { href: '/app/pipeline', label: '商機' },
  { href: '/app/expenses', label: '報銷' },
];

export function TabBar({ active }: { active: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-[480px] border-t border-line-2 bg-surface">
      {TABS.map((t) => {
        const on = t.href === active;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`flex h-11 flex-1 items-center justify-center text-t11 ${
              on ? 'border-t-2 border-t-ink -mt-px font-semibold text-ink' : 'text-text-3'
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** MINI App 的頁面外框：固定寬度、底部留 tab bar 的空間。 */
export function Screen({ children, tab }: { children: ReactNode; tab?: string }) {
  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-canvas-app pb-16">
      {children}
      {tab ? <TabBar active={tab} /> : null}
    </div>
  );
}

export function AppHeader({ children }: { children: ReactNode }) {
  return <header className="border-b border-line-2 bg-surface px-4 pt-[18px] pb-4">{children}</header>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="text-t11 text-text-3">
      ← {label}
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3.5 py-4 text-t11 text-text-3">{children}</p>;
}
