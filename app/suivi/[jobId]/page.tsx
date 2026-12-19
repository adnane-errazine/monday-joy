import { notFound } from "next/navigation";
import { jobById, partLabel, technicianFirstName } from "@/lib/brevane";
import { latestReport } from "@/lib/reports";
import { planTitle } from "@/lib/plans";
import { longDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

// What the customer sees: one page, no app, no account. It answers the call the
// service desk gets most often after a new breakdown: "when is the technician coming?"
// On purpose it shows no address and no phone number, and only the technician's first name.
// There is no GPS in Brévane's data, so it shows the planned time slot, not a live position.

const STEPS = ["Demande enregistrée", "Rendez-vous fixé", "Technicien sur place", "Intervention terminée"];

const AFTER: Record<string, string> = {
  resolu: "Votre appareil est réparé.",
  piece_a_commander: "Une pièce doit être commandée. Nous revenons dès qu'elle arrive.",
  devis_a_faire: "Un devis va vous être envoyé.",
  non_resolu: "La panne n'est pas encore réparée. Le service client vous rappelle.",
};

export default async function TrackingPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const job = await jobById(jobId);
  if (!job) notFound();
  const [firstName, part, sent] = await Promise.all([technicianFirstName(job.technician_id), partLabel(job.expected_part), latestReport(job.id)]);

  const step = sent ? 3 : job.status === "en_cours" ? 2 : 1;
  const when = `${longDay(job.planned_date)}, ${slotWords(job.slot)}`;
  const headline = sent ? "Intervention terminée" : job.status === "en_cours" ? "Intervention en cours" : "Rendez-vous prévu";

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-8">
      <p className="text-steel">Brévane Froid &amp; Cuisine, suivi de votre intervention</p>
      <h1 className="mt-2 text-4xl font-bold leading-none">{headline}</h1>
      <p className="mt-3 text-2xl leading-snug first-letter:uppercase">
        {sent ? AFTER[sent.report.outcome] ?? "Le compte rendu est arrivé au bureau." : when}
      </p>
      {!sent && job.status === "en_attente_piece" && (
        <p className="mt-3 bg-slip px-4 py-3 text-lg leading-snug">
          Nous attendons la pièce{part ? ` : ${part}` : ""}. Le rendez-vous est confirmé dès qu&apos;elle arrive.
        </p>
      )}

      <ol className="mt-7 border-l-4 border-line">
        {STEPS.map((label, index) => (
          <li key={label} className={`relative py-2.5 pl-6 text-xl ${index <= step ? "font-bold" : "text-steel"}`}>
            <span aria-hidden className={`absolute -left-[14px] top-3 h-6 w-6 rounded-full border-4 ${index <= step ? "border-ink bg-ink" : "border-line bg-frost"}`} />
            {label}
            {index === step && <span className="sr-only"> (étape actuelle)</span>}
          </li>
        ))}
      </ol>

      <dl className="mt-7 divide-y divide-line border-y-2 border-ink bg-paper text-lg">
        <div className="px-4 py-3"><dt className="text-base text-steel">Établissement</dt><dd className="font-bold">{job.customer?.name ?? job.customer_name}</dd></div>
        {job.machine && <div className="px-4 py-3"><dt className="text-base text-steel">Appareil</dt><dd>{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</dd></div>}
        {firstName && <div className="px-4 py-3"><dt className="text-base text-steel">Votre technicien</dt><dd>{firstName}</dd></div>}
        {!sent && <div className="px-4 py-3"><dt className="text-base text-steel">Créneau prévu</dt><dd className="first-letter:uppercase">{when}</dd></div>}
        {part && job.status !== "en_attente_piece" && <div className="px-4 py-3"><dt className="text-base text-steel">Pièce prévue</dt><dd>{part}</dd></div>}
        <div className="px-4 py-3"><dt className="text-base text-steel">Votre contrat</dt><dd>{planTitle(job.plan)}</dd></div>
      </dl>

      <p className="mt-6 text-lg leading-snug">Un empêchement ? Répondez au message reçu ou appelez le service client Brévane.</p>
      <p className="mt-6 text-sm text-steel">Référence {job.id}. Le créneau affiché est celui du planning ; cette page se met à jour quand le technicien envoie son compte rendu.</p>
    </main>
  );
}
