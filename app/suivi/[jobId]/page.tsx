import { notFound } from "next/navigation";
import { PlanChip } from "@/app/components/PlanBand";
import { Shell } from "@/app/components/Shell";
import { jobById, partLabel, technicianFirstName } from "@/lib/brevane";
import { promise } from "@/lib/dispatch";
import { latestReport } from "@/lib/reports";
import { ticketNumber } from "@/lib/tickets";
import { trackingCode } from "@/lib/tracking";
import { euros, longDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

// What the customer sees: one page, no app, no account. It answers the call the service
// desk gets most often after a new breakdown: "when is the technician coming?"
// The link alone shows the status and the time slot. The four-digit code from the same
// message shows the rest. No address, no phone number, and only the technician's first name.
// There is no GPS in Brévane's data, so it shows the planned time slot, not a live position.

const STEPS = ["Demande enregistrée", "Rendez-vous fixé", "Technicien sur place", "Intervention terminée"];

const AFTER: Record<string, string> = {
  resolu: "Votre appareil est réparé.",
  piece_a_commander: "Une pièce doit être commandée. Nous revenons dès qu'elle arrive.",
  devis_a_faire: "Un devis va vous être envoyé.",
  non_resolu: "La panne n'est pas encore réparée. Le service client vous rappelle.",
};

export default async function TrackingPage({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ code?: string }> }) {
  const { jobId } = await params;
  const { code } = await searchParams;
  const job = await jobById(jobId);
  if (!job) notFound();
  const open = code === trackingCode(job.id);
  const [firstName, part, sent] = await Promise.all([technicianFirstName(job.technician_id), partLabel(job.expected_part), latestReport(job.id)]);

  const step = sent ? 3 : job.status === "en_cours" ? 2 : 1;
  const when = `${longDay(job.planned_date)}, ${slotWords(job.slot)}`;
  const headline = sent ? "Intervention terminée" : job.status === "en_cours" ? "Intervention en cours" : "Rendez-vous prévu";
  const invoice = sent?.drafts.find((d) => d.kind === "invoice" && d.status === "approved");
  const covered = Number(invoice?.rule_notes?.covered_ht ?? 0);

  return (
    <Shell role="client">
      <main className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 py-8 sm:px-8">
        <div>
          <p className="text-[17px] text-ink2">Brévane Froid &amp; Cuisine, suivi de votre demande. Ticket {ticketNumber(job.id)}</p>
          <h1 className="mt-1 text-[36px] font-bold leading-[1.08]">{headline}</h1>
          <p className="mt-2 text-[22px] leading-snug first-letter:uppercase">
            {sent ? AFTER[sent.report.outcome] ?? "Le rapport est arrivé au bureau." : when}
          </p>
          {!sent && job.status === "en_attente_piece" && (
            <p className="mt-3 rounded-[10px] border border-orange bg-[#fff1e6] px-4 py-3 text-[17px] leading-snug">
              Nous attendons la pièce{open && part ? ` : ${part}` : ""}. Le rendez-vous est confirmé dès qu&apos;elle arrive.
            </p>
          )}
        </div>

        <ol className="card flex flex-col gap-3 p-5">
          {STEPS.map((label, index) => (
            <li key={label} className={`flex items-center gap-3 text-[19px] ${index <= step ? "font-extrabold" : "text-mute"}`}>
              <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base ${index <= step ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{index <= step ? "✓" : ""}</span>
              {label}
              {index === step && <span className="sr-only"> (étape actuelle)</span>}
            </li>
          ))}
        </ol>

        {open ? (
          <>
            <dl className="card divide-y divide-line text-[17px]">
              <div className="px-5 py-3"><dt className="label">Établissement</dt><dd className="font-bold">{job.customer?.name ?? job.customer_name}</dd></div>
              {job.machine && <div className="px-5 py-3"><dt className="label">Appareil</dt><dd>{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</dd></div>}
              {firstName && <div className="px-5 py-3"><dt className="label">Votre technicien</dt><dd>{firstName}</dd></div>}
              {!sent && <div className="px-5 py-3"><dt className="label">Créneau prévu</dt><dd className="first-letter:uppercase">{when}</dd></div>}
              {part && job.status !== "en_attente_piece" && !sent && <div className="px-5 py-3"><dt className="label">Pièce prévue</dt><dd>{part}</dd></div>}
              <div className="px-5 py-3"><dt className="label">Votre contrat</dt><dd className="flex flex-wrap items-center gap-2"><PlanChip plan={job.plan} />{job.plan && <span className="text-ink2">Délai promis : {promise(job).toLowerCase()}</span>}</dd></div>
            </dl>

            {invoice && (
              <section className="card p-5 text-[17px]">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[22px] font-bold">Votre facture</h2>
                  <p className="text-[24px] font-extrabold">{euros(Number(invoice.total_ttc))} TTC</p>
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {invoice.lines.map((line, index) => (
                    <li key={index} className="flex justify-between gap-3 py-2">
                      <span>{line.label}</span>
                      <span className={`shrink-0 font-bold ${line.billed ? "" : "text-sea"}`}>{line.billed ? `${euros(line.total)} HT` : "Inclus"}</span>
                    </li>
                  ))}
                </ul>
                {covered > 0 && <p className="soft mt-2 px-4 py-3 font-bold">{job.type === "revisite" ? `Visite de retour : ${euros(covered)} HT ne vous sont pas facturés.` : `Votre contrat vous a évité ${euros(covered)} HT sur cette intervention.`}</p>}
              </section>
            )}
            {sent && !invoice && <p className="card p-5 text-[17px]">Votre facture est en cours de vérification par le bureau. Elle apparaîtra ici.</p>}
          </>
        ) : (
          <form className="card flex flex-col gap-2 p-5" method="get">
            <label htmlFor="code" className="text-[19px] font-extrabold">Pour voir le détail, entrez votre code</label>
            <p className="text-[15px] text-ink2">Les 4 chiffres reçus dans le même message que ce lien. Pas de compte à créer.</p>
            {code && <p role="alert" className="font-bold text-rust">Ce code ne correspond pas. Vérifiez le message reçu.</p>}
            <div className="mt-1 flex gap-2">
              <input id="code" name="code" inputMode="numeric" maxLength={4} autoComplete="one-time-code" className="w-32 rounded-[10px] border-2 border-line bg-white p-3 text-center text-[22px] font-extrabold tracking-widest outline-none focus:border-ink" />
              <button className="btn btn-primary min-h-14 px-6 text-lg">Voir le détail</button>
            </div>
          </form>
        )}

        <p className="text-[17px] leading-snug">Un empêchement ? Répondez au message reçu ou appelez le service client Brévane.</p>
        <p className="text-sm text-mute">Le créneau affiché est celui du planning. Cette page se met à jour quand le technicien envoie son rapport.</p>
      </main>
    </Shell>
  );
}
