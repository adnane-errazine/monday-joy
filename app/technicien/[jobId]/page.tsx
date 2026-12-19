import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanBand } from "@/app/components/PlanBand";
import { Shell } from "@/app/components/Shell";
import { StatusChip } from "@/app/components/Ticket";
import { jobById, machineHistory, technicianFirstName } from "@/lib/brevane";
import { promise } from "@/lib/dispatch";
import { candidateParts, latestReport } from "@/lib/reports";
import { ticketNumber, ticketStatus } from "@/lib/tickets";
import { JOB_TYPE, RESULT, euros, longDay } from "@/lib/words";
import { ReportForm } from "./ReportForm";

export const dynamic = "force-dynamic";

export default async function JobPage({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ tech?: string }> }) {
  const { jobId } = await params;
  const { tech } = await searchParams;
  const job = await jobById(jobId);
  if (!job) notFound();
  const technicianId = tech ?? job.technician_id ?? "";
  const [history, sent, catalogue, firstName] = await Promise.all([
    job.machine ? machineHistory(job.machine.id, 3) : [],
    latestReport(job.id),
    candidateParts(job.machine?.brand ?? null),
    technicianFirstName(technicianId),
  ]);
  const invoice = sent?.drafts.find((d) => d.kind === "invoice");
  const quote = sent?.drafts.find((d) => d.kind === "quote");
  const covered = Number(invoice?.rule_notes?.covered_ht ?? 0);
  const back = `/technicien?tech=${technicianId}&jour=${job.planned_date}`;
  const address = job.customer?.address ? `${job.customer.address}, ${job.customer.postal_code ?? ""} ${job.customer.city ?? ""}` : null;
  const parts = catalogue.map((p) => ({ ref: p.ref, label: p.label }));

  return (
    <Shell role="technicien">
      <main className="mx-auto grid w-full max-w-[1180px] gap-5 px-4 py-6 sm:px-8 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4">
          <Link href={back} className="self-start text-[17px] font-bold underline">Retour à ma tournée</Link>
          <div>
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-extrabold text-mute">Ticket {ticketNumber(job.id)}</span>
              <StatusChip status={ticketStatus(job.status, { reported: !!sent, invoiced: invoice?.status === "approved" })} />
              {job.priority === "P1" && <span className="chip bg-orange">Urgent</span>}
            </p>
            <h1 className="mt-2 text-[32px] font-bold leading-[1.08]">{job.customer?.name ?? job.customer_name}</h1>
            <p className="mt-1 text-[17px] text-ink2">{JOB_TYPE[job.type] ?? job.type}, {job.slot.replace("-", " à ")}</p>
          </div>
          <PlanBand plan={job.plan} promise={promise(job)} jobType={job.type} />

          <section className="card flex flex-col gap-3 p-4 text-[17px] leading-snug">
            {address && (
              <div>
                <p className="label">Adresse</p>
                <p>{address}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a className="btn btn-soft" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}>Itinéraire</a>
                  {job.customer?.phone && <a className="btn btn-soft" href={`tel:${job.customer.phone.replace(/\s/g, "")}`}>Appeler le client</a>}
                </div>
              </div>
            )}
            {job.machine && (
              <div>
                <p className="label">Appareil</p>
                <p>{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</p>
                <p className="text-ink2">{[job.machine.brand, job.machine.model].filter(Boolean).join(" ")}{job.machine.refrigerant ? `, fluide ${job.machine.refrigerant}` : ""}</p>
              </div>
            )}
            {(job.dispatch_note || job.expected_part) && (
              <div>
                <p className="label">Message du planning</p>
                {job.expected_part && <p>Pièce à poser : <strong>{job.expected_part}</strong></p>}
                {job.dispatch_note && <p>{job.dispatch_note}</p>}
              </div>
            )}
          </section>

          {history.length > 0 && (
            <details className="card p-4 text-[17px] leading-snug">
              <summary className="cursor-pointer font-extrabold">Déjà fait sur cet appareil ({history.length})</summary>
              <ul className="mt-2 flex flex-col gap-2.5">
                {history.map((visit) => (
                  <li key={visit.id}>
                    <span className="text-[15px] text-ink2">{visit.visit_date ? longDay(visit.visit_date) : "Date inconnue"}, {(RESULT[visit.result ?? ""] ?? visit.result ?? "sans résultat").toLowerCase()}</span>
                    <span className="block">{visit.notes ?? visit.symptom}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <section className="card flex flex-col gap-3.5 p-4 sm:p-5">
          <h2 className="text-[26px] font-bold">Rapport de visite</h2>
          {sent ? (
            <>
              <div className="rounded-[14px] border border-[#9fd8b5] bg-[#e6f6ec] p-4">
                <p className="text-[24px] font-extrabold leading-tight text-ok">✓ Rapport envoyé au bureau</p>
                <p className="mt-0.5 text-[17px]">Merci{firstName ? ` ${firstName}` : ""}. Rien d&apos;autre à remplir.</p>
                <ul className="mt-3 flex flex-col gap-1.5 text-[17px] leading-snug">
                  <li>{RESULT[sent.report.outcome] ?? sent.report.outcome}, {sent.report.labour_minutes} minutes sur place.</li>
                  {invoice && (
                    <li>
                      Facture préparée : <strong>{euros(Number(invoice.total_ttc))} TTC</strong>.
                      {invoice.status === "draft" ? " Le bureau doit la valider." : invoice.status === "approved" ? " Validée par le bureau." : " Refusée par le bureau."}
                    </li>
                  )}
                  {covered > 0 && <li>Non facturé au client : {euros(covered)} HT ({job.type === "revisite" ? "visite de retour" : "couvert par le contrat"}).</li>}
                  {quote && <li>Demande de devis transmise au bureau.</li>}
                </ul>
              </div>
              <p className="text-[17px] leading-snug text-ink2">{sent.report.summary}</p>
              <Link href={back} className="btn btn-primary btn-big">Visite suivante</Link>
              <details>
                <summary className="cursor-pointer text-[15px] text-ink2 underline">Corriger le rapport</summary>
                <div className="mt-3"><ReportForm jobId={job.id} technicianId={technicianId} catalogue={parts} /></div>
              </details>
            </>
          ) : (
            <ReportForm jobId={job.id} technicianId={technicianId} catalogue={parts} />
          )}
        </section>
      </main>
    </Shell>
  );
}
