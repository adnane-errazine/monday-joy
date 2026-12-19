import { PlanChip } from "@/app/components/PlanBand";
import type { Plan } from "@/lib/plans";
import { TICKET, type TicketStatus } from "@/lib/tickets";

export function StatusChip({ status }: { status: TicketStatus }) {
  const look = TICKET[status];
  return <span className="chip" style={{ background: look.bg, color: look.fg }}>{look.label}</span>;
}

// The same ticket card on every screen: number and status first, then who, what and when.
export function TicketCard({ number, status, plan, urgent, title, what, when, alerts = [], children }: {
  number: string; status: TicketStatus; plan: Plan | null; urgent?: boolean; title: string; what: string; when: string; alerts?: string[]; children?: React.ReactNode;
}) {
  return (
    <article className="card px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-extrabold text-mute">Intervention n° {number}</span>
        <StatusChip status={status} />
        {urgent && <span className="chip bg-orange">Urgent</span>}
        <span className="ml-auto"><PlanChip plan={plan} /></span>
      </div>
      <p className="mt-2 text-[20px] font-extrabold leading-tight">{title}</p>
      <p className="text-[17px] leading-snug text-ink2">{what}</p>
      <p className="mt-1 text-[17px] font-bold">{when}</p>
      {alerts.map((alert) => <p key={alert} className="mt-1 text-[16px] font-bold leading-snug text-rust">{alert}</p>)}
      {children}
    </article>
  );
}
