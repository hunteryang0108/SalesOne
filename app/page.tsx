import Link from 'next/link';

const links = [
  { href: '/app/today', title: 'Today', desc: '今日行程、警示、待辦、Pipeline' },
  { href: '/app/customer/acc_007', title: 'Customer 360', desc: '宏達電子 acc_007' },
  { href: '/app/meeting/mtg_118', title: 'Meeting Review', desc: '產線導入複盤 · PENDING_CONFIRM' },
  { href: '/app/expense/exp_204', title: 'Expense Review', desc: '明水緣素食餐廳 · DRAFT' },
  { href: '/admin', title: 'Demo Console', desc: 'Reset、Scenario、最近 Write Actions' },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-[640px] px-4 py-10">
      <p className="font-mono text-t105 tracking-wide text-text-4">SALESONE · MOCK MVP</p>
      <h1 className="mt-2 text-t19 font-semibold">畫面入口</h1>
      <p className="mt-2 text-t12 leading-[1.55] text-text-2">
        正式使用時由 LINE Rich Menu 開啟 LIFF；這頁只是本機開發用的入口。
      </p>
      <div className="mt-6 space-y-3">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="tap flex flex-col justify-center rounded-card border border-line-1 bg-surface px-4 py-3"
          >
            <span className="text-t125 font-semibold">{l.title}</span>
            <span className="mt-0.5 text-t11 text-text-3">{l.desc}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
