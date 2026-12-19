import Link from "next/link";
import { STEPS, STEP_OF, type TicketStatus } from "@/lib/tickets";
import { count } from "@/lib/words";

// The parts every office tab is made of: a title with its owner, sub-tabs,
// a vertical list on the left and the selected item on the right.

export function PageHead({ title, owner }: { title: string; owner?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <h1 className="text-[32px] font-bold leading-none">{title}</h1>
      {owner && <p className="text-[15px] text-mute">{owner}</p>}
    </div>
  );
}

export function SubTabs({ tabs }: { tabs: { href: string; label: string; count?: number; on: boolean }[] }) {
  return (
    <nav aria-label="Vues" className="mt-4 inline-flex flex-wrap gap-1 rounded-xl bg-[#e6ebf2] p-1">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.on ? "page" : undefined}
          className={`flex min-h-10 items-center gap-2 rounded-lg px-4 text-[15px] font-extrabold ${tab.on ? "bg-white text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-ink2 hover:bg-white/60"}`}>
          {tab.label}
          {tab.count !== undefined && <span className="font-semibold text-mute">{count(tab.count)}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Split({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-3 grid gap-4 md:grid-cols-[400px_minmax(0,1fr)] md:items-start">
      <div className="card max-h-[420px] overflow-auto md:sticky md:top-4 md:max-h-[calc(100vh-2rem)]">{list}</div>
      <section className="card flex min-w-0 flex-col gap-4 p-5">{children}</section>
    </div>
  );
}

export function Row({ href, current, children }: { href: string; current: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={current ? "true" : undefined}
      className={`block border-b border-l-4 border-line px-3 py-2.5 last:border-b-0 ${current ? "border-l-ink bg-[#eef2f7]" : "border-l-transparent hover:bg-[#f7f9fc]"}`}>
      {children}
    </Link>
  );
}

// First line of a row: what it is on the left, the figure that matters on the right.
export function RowTop({ number, title, right, alert }: { number?: string; title: string; right?: string; alert?: boolean }) {
  return (
    <span className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 truncate text-[16px] font-extrabold">
        {number && <span className="mr-1.5 font-bold tabular-nums text-mute">{number}</span>}
        {title}
      </span>
      {right && <span className={`shrink-0 text-[15px] font-extrabold tabular-nums ${alert ? "text-rust" : ""}`}>{right}</span>}
    </span>
  );
}

export function RowMeta({ children }: { children: React.ReactNode }) {
  return <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-ink2">{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-6 text-[16px] text-mute">{children}</p>;
}

export function More({ shown, total }: { shown: number; total: number }) {
  if (total <= shown) return null;
  return <p className="px-3 py-2.5 text-[14px] text-mute">{count(shown)} premières lignes sur {count(total)}. Utilisez les filtres pour affiner.</p>;
}

export function Facts({ items }: { items: [label: string, value: React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[16px]">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-mute">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// The life of a ticket on one line: where it is, and who moves it next.
export function Steps({ status }: { status: TicketStatus }) {
  const at = STEP_OF[status];
  return (
    <ol className="grid grid-cols-7 text-[13px] font-bold leading-tight">
      {STEPS.map((step, index) => (
        <li key={step.label} className={`relative pr-1 pt-6 ${index < at ? "text-ink2" : index === at ? "text-ink" : "text-mute"}`} aria-current={index === at ? "step" : undefined}>
          <span className={`absolute left-0 right-0 top-[7px] h-0.5 ${index < at ? "bg-ink" : "bg-line"}`} />
          <span className={`absolute left-0 top-0 h-4 w-4 rounded-full border-2 ${index < at ? "border-ink bg-ink" : index === at ? "border-ink bg-white ring-4 ring-[#d6e8ff]" : "border-line bg-white"}`} />
          {step.label}
          <span className="block font-medium text-mute">{step.owner}</span>
        </li>
      ))}
    </ol>
  );
}

// Address of a list with its filters: only the filters that are set are written.
export function listHref(path: string, params: Record<string, string | undefined | null>): string {
  const set = Object.entries(params).filter(([, value]) => value) as [string, string][];
  return set.length ? `${path}?${new URLSearchParams(set)}` : path;
}
