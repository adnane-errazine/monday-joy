import Link from "next/link";
import { PlanChip } from "@/app/components/PlanBand";
import { Facts, Steps } from "@/app/components/Screen";
import { StatusChip } from "@/app/components/Ticket";
import { billSentence } from "@/lib/billing";
import { partLabel, technicianNames } from "@/lib/brevane";
import { promise } from "@/lib/dispatch";
import { latestReport } from "@/lib/reports";
import { CHANNEL, ticketJournal, type TicketRow } from "@/lib/ticketlist";
import { customerDetails, detailsSentence, ticketNumber } from "@/lib/tickets";
import { staffViewPath } from "@/lib/tracking";
import { JOB_TYPE, RESULT, SITE, dayAndTime, longDay, slotWords } from "@/lib/words";

// One ticket, the same panel on every tab. Each tab only adds its own buttons.
export async function TicketPanel({ row, children }: { row: TicketRow; children?: React.ReactNode }) {
  const { job, status } = row;
  const names = await technicianNames();
  const [details, sent, journal, part] = await Promise.all([customerDetails(job.id), latestReport(job.id), ticketJournal(job.id, names), partLabel(job.expected_part)]);
  const said = detailsSentence(details);
  const sentence = billSentence(job.type, job.plan);
  const place = [job.customer?.postal_code, job.customer?.city].filter(Boolean).join(" ");
  const machine = job.machine ? [job.machine.type, [job.machine.brand, job.machine.model].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] text-mute">Intervention n° {ticketNumber(job.id)} · {JOB_TYPE[job.type] ?? job.type} · {SITE[job.site] ?? job.site}</p>
          <h2 className="text-[26px] font-bold leading-tight">{job.customer?.name ?? job.customer_name}</h2>
          <p className="text-[15px] text-ink2">{[place, machine].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusChip status={status} />
          {job.priority === "P1" && <span className="chip bg-orange">Urgent</span>}
          <PlanChip plan={job.plan} />
        </div>
      </div>

      <Steps status={status} />

      {status === "attente_piece" && (
        <p className="rounded-[10px] border border-[#f3c9a5] bg-[#fff4ea] px-4 py-3 text-[16px] text-[#5a2d10]">
          <strong>Pièce attendue :</strong> {job.expected_part ? `${job.expected_part}${part ? `, ${part}` : ""}` : "référence non renseignée"}
        </p>
      )}

      <Facts items={[
        ["Créneau", job.planned_date ? <span className="first-letter:uppercase">{longDay(job.planned_date)}{job.slot ? `, ${slotWords(job.slot)}` : ""}</span> : "À fixer par le planning"],
        ["Technicien", row.technician],
        ["Délai promis", promise(job)],
        ["Facturation", <span key="b" className="first-letter:uppercase">{sentence}</span>],
        ...(row.channel ? [["Demande reçue par", CHANNEL[row.channel] ?? row.channel] as [string, React.ReactNode]] : []),
        ...(job.expected_part && status !== "attente_piece" ? [["Pièce à prendre", `${job.expected_part}${part ? `, ${part}` : ""}`] as [string, React.ReactNode]] : []),
        ...(job.origin_visit_id ? [["Première visite", job.origin_visit_id] as [string, React.ReactNode]] : []),
      ]} />

      {said && <p className="soft px-4 py-3 text-[16px]"><span className="label block">Ce que dit le client</span>{said}</p>}
      {job.dispatch_note && <p className="soft px-4 py-3 text-[16px]"><span className="label block">Note du planning</span>{job.dispatch_note}</p>}
      {sent && (
        <p className="soft px-4 py-3 text-[16px]">
          <span className="label block">Rapport du technicien, {dayAndTime(sent.report.created_at)}</span>
          {RESULT[sent.report.outcome] ?? sent.report.outcome}, {sent.report.labour_minutes} minutes sur place. {sent.report.summary}{" "}
          <Link href={`/bureau?vue=factures&d=${sent.drafts[0]?.id ?? ""}`} className="font-bold underline">Voir la facture préparée</Link>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {children}
        <Link href={staffViewPath(job.id)} className="btn btn-soft">Voir la page client</Link>
      </div>

      {journal.length > 0 && (
        <div>
          <p className="label">Historique</p>
          <ul className="mt-1 flex flex-col gap-0.5 text-[15px] text-ink2">
            {journal.map((line) => <li key={line.id}><span className="font-bold text-ink">{dayAndTime(line.at)}</span>, {line.text}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}
