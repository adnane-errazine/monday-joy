import { PlanChip } from "@/app/components/PlanBand";
import { RowMeta, RowTop } from "@/app/components/Screen";
import { StatusChip } from "@/app/components/Ticket";
import type { TicketRow } from "@/lib/ticketlist";
import { ticketNumber } from "@/lib/tickets";
import { shortDay } from "@/lib/words";

export type TicketQuery = { statut?: string; site?: string; contrat?: string; tech?: string; jour?: string; q?: string };

export function matches(row: TicketRow, query: TicketQuery): boolean {
  const text = (query.q ?? "").trim().toLowerCase();
  return (!query.statut || row.status === query.statut)
    && (!query.site || row.job.site === query.site)
    && (!query.contrat || (row.job.plan ?? "aucun") === query.contrat)
    && (!query.tech || row.job.technician_id === query.tech)
    && (!query.jour || row.job.planned_date === query.jour)
    && (!text || `${ticketNumber(row.job.id)} ${row.job.customer?.name ?? row.job.customer_name}`.toLowerCase().includes(text));
}

// The same row for a ticket on every tab: number, customer, time slot, then status, contract and technician.
export function TicketLine({ row }: { row: TicketRow }) {
  const { job } = row;
  return (
    <>
      <RowTop number={ticketNumber(job.id)} title={job.customer?.name ?? job.customer_name} right={job.slot ?? undefined} />
      <RowMeta>
        <StatusChip status={row.status} />
        <PlanChip plan={job.plan} />
        <span>{row.technician}</span>
        {job.planned_date && <span className="text-mute">{shortDay(job.planned_date)}</span>}
      </RowMeta>
    </>
  );
}
