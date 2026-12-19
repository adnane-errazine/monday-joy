import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptQuote, addCustomerDetails } from "@/app/actions";
import { ChoiceChips } from "@/app/components/ChoiceChips";
import { PlanChip } from "@/app/components/PlanBand";
import { jobById, jobsFor, partLabel, technicianFirstName } from "@/lib/brevane";
import { promise } from "@/lib/dispatch";
import { decided } from "@/lib/office";
import { latestReport } from "@/lib/reports";
import { SINCE, SYMPTOMS, customerDetails, ticketNumber, ticketStates } from "@/lib/tickets";
import { dayAndTime, euros, longDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

// The customer's page for one ticket: the only page a customer ever sees.
// One link per ticket, opened with a four-digit code. No app, no account.
// The customer can say more about the breakdown here; the person taking their call
// can fill in the same form for them (link "Page client" on the ticket, inside Brévane).
// There is no GPS in Brévane's vans: "where the technician is" is their place in the day's round.

const AFTER: Record<string, string> = {
  resolu: "Votre appareil est réparé.",
  piece_a_commander: "Une pièce doit être commandée. Nous revenons dès qu'elle arrive.",
  devis_a_faire: "Un devis va vous être envoyé.",
  non_resolu: "La panne n'est pas encore réparée. Le service client vous rappelle.",
};

function Header() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1040px] items-center gap-2.5 px-4 py-3 sm:px-8">
        <img src="/logo.png" alt="" width={40} height={40} className="h-10 w-10" />
        <span className="text-[19px] font-extrabold">Brévane</span>
        <span className="ml-auto text-[15px] text-ink2">Suivi de votre demande</span>
      </div>
    </header>
  );
}

export default async function CustomerTicketPage({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ code?: string; par?: string; ok?: string }> }) {
  const { jobId } = await params;
  const { code, par, ok } = await searchParams;
  const job = await jobById(jobId);
  if (!job) notFound();

  // Step 1: the code.
  if (!code) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-[440px] px-4 py-10">
          <form method="get" className="card flex flex-col gap-3 p-6">
            <p className="text-[15px] font-extrabold text-mute">Intervention n° {ticketNumber(job.id)}</p>
            <h1 className="text-[28px] font-bold leading-tight">Entrez votre code</h1>
            <label htmlFor="code" className="text-[17px] text-ink2">Les 4 chiffres reçus avec ce lien.</label>
            <input id="code" name="code" inputMode="numeric" maxLength={4} autoComplete="one-time-code" autoFocus className="rounded-[10px] border-2 border-line bg-white p-3 text-center text-[28px] font-extrabold tracking-[0.4em] outline-none focus:border-ink" />
            <button className="btn btn-primary btn-big">Ouvrir ma page</button>
          </form>
        </main>
      </>
    );
  }

  // Step 2: the ticket.
  const staff = par === "bureau";
  const [firstName, part, sent, details, round, accepted] = await Promise.all([
    technicianFirstName(job.technician_id),
    partLabel(job.expected_part),
    latestReport(job.id),
    customerDetails(job.id),
    job.technician_id ? jobsFor(job.technician_id, job.planned_date) : [],
    decided("quote_accepted"),
  ]);
  const states = await ticketStates(round.map((j) => j.id));
  const before = round.filter((j) => j.slot < job.slot && !states.get(j.id)?.reported).length;

  const invoice = sent?.drafts.find((d) => d.kind === "invoice" && d.status === "approved");
  const covered = Number(invoice?.rule_notes?.covered_ht ?? 0);
  // A quote reaches the customer only once the office approved it.
  const quote = sent?.drafts.find((d) => d.kind === "quote" && d.status === "approved");
  const quoteAccepted = quote ? accepted.get(String(quote.id)) : undefined;
  const after = sent ? (quote ? (quoteAccepted ? "Devis accepté." : "Votre devis est prêt.") : AFTER[sent.report.outcome] ?? null) : null;
  const when = job.planned_date ? `${longDay(job.planned_date)}${job.slot ? `, ${slotWords(job.slot)}` : ""}` : "date à confirmer";
  const toPlan = !sent && job.status === "a_planifier";
  const step = invoice ? 4 : sent ? 3 : job.status === "en_cours" ? 2 : toPlan ? 0 : 1;
  const headline = sent ? "Intervention terminée" : toPlan ? "Demande reçue" : job.status === "en_cours" ? "Votre technicien est sur place" : job.status === "en_attente_piece" ? "Nous attendons une pièce" : "Rendez-vous prévu";
  const steps = [
    { label: "Demande enregistrée", sub: details ? "Vos précisions sont transmises au technicien." : null },
    { label: "Technicien planifié", sub: `${firstName ? `${firstName}, ` : ""}${when}` },
    { label: "Technicien sur place", sub: null },
    { label: "Intervention terminée", sub: after },
    { label: "Facture disponible", sub: sent && !invoice ? "En cours de vérification." : null },
  ];
  const address = job.customer?.address ? `${job.customer.address}, ${job.customer.postal_code ?? ""} ${job.customer.city ?? ""}` : null;

  return (
    <>
      <Header />
      {staff && (
        <p className="border-b border-line bg-[#fff1e6] px-4 py-2.5 text-center text-[15px]">
          <strong>Aperçu de la page client.</strong> Ce que vous saisissez ici est enregistré au nom du back-office.{" "}
          <Link href={`/client?t=${job.id}`} className="font-bold underline">Retour à la liste</Link>
        </p>
      )}
      <main className="mx-auto grid w-full max-w-[1040px] gap-5 px-4 py-6 sm:px-8 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-[15px] font-extrabold text-mute">Intervention n° {ticketNumber(job.id)}</p>
            <h1 className="mt-1 text-[34px] font-bold leading-[1.08]">{headline}</h1>
            <p className="mt-2 text-[21px] leading-snug first-letter:uppercase">{sent ? after ?? "Le compte rendu a été transmis." : toPlan ? "Nous vous appelons pour fixer le rendez-vous." : when}</p>
            {!sent && job.status === "en_attente_piece" && part && <p className="mt-1 text-[17px] text-ink2">Pièce attendue : {part}.</p>}
          </div>

          <ol className="card p-5">
            {steps.map((item, index) => {
              const last = index === steps.length - 1;
              // The last step has nothing after it: once reached, it is simply done.
              const done = index < step || (last && index === step), current = index === step && !last;
              return (
                <li key={item.label} className="relative flex gap-4 pb-5 last:pb-0" aria-current={current ? "step" : undefined}>
                  {!last && <span aria-hidden className={`absolute left-[17px] top-9 bottom-0 w-0.5 ${done ? "bg-ink" : "bg-line"}`} />}
                  <span aria-hidden className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-[15px] font-extrabold ${done ? "border-ink bg-ink text-white" : current ? "border-ink bg-white text-ink" : "border-line bg-white text-mute"}`}>
                    {done ? "✓" : index + 1}
                  </span>
                  <span className="pt-1">
                    <span className={`block leading-tight ${current ? "text-[21px] font-extrabold" : done ? "text-[18px] font-bold" : "text-[18px] text-mute"}`}>
                      {item.label}
                      {current && <span className="chip ml-2 bg-ink align-middle text-white">Maintenant</span>}
                    </span>
                    {item.sub && (done || current) && <span className="mt-0.5 block text-[16px] text-ink2 first-letter:uppercase">{item.sub}</span>}
                  </span>
                </li>
              );
            })}
          </ol>

          {!sent && firstName && (
            <section className="card p-5">
              <p className="label">Votre technicien</p>
              <p className="text-[24px] font-extrabold">{firstName}</p>
              <p className="text-[17px] text-ink2">
                {job.status === "en_cours" ? "Il est chez vous." : before === 0 ? "Vous êtes sa prochaine visite." : `${before} visite${before > 1 ? "s" : ""} avant la vôtre ce jour-là.`}
              </p>
            </section>
          )}

          {quote && (
            <section className="card p-5 text-[17px]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[22px] font-bold">Votre devis</h2>
                <p className="text-[24px] font-extrabold">{euros(Number(quote.total_ttc))} TTC</p>
              </div>
              <ul className="mt-2 divide-y divide-line">
                {quote.lines.map((line, index) => (
                  <li key={index} className="flex justify-between gap-3 py-2">
                    <span>{line.label}{line.qty !== 1 ? ` × ${String(line.qty).replace(".", ",")}` : ""}</span>
                    <span className={`shrink-0 font-bold ${line.billed ? "" : "text-sea"}`}>{line.billed ? `${euros(line.total)} HT` : "Inclus"}</span>
                  </li>
                ))}
              </ul>
              {quoteAccepted ? (
                <p className="mt-3 rounded-[10px] border border-[#9fd8b5] bg-[#e6f6ec] px-4 py-3 font-bold text-ok">✓ Devis accepté le {dayAndTime(quoteAccepted.at)}. Nous vous appelons pour fixer la date.</p>
              ) : (
                <form action={acceptQuote} className="mt-3">
                  <input type="hidden" name="jobId" value={job.id} />
                  <input type="hidden" name="draftId" value={quote.id} />
                  <input type="hidden" name="code" value={code} />
                  {staff && <input type="hidden" name="par" value="bureau" />}
                  <button className="btn btn-primary btn-big w-full">Accepter le devis</button>
                </form>
              )}
            </section>
          )}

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
              {covered > 0 && <p className="soft mt-2 px-4 py-3 font-bold">{job.type === "revisite" ? `Visite de retour : ${euros(covered)} HT ne vous sont pas facturés.` : `Votre contrat vous a évité ${euros(covered)} HT.`}</p>}
              <details className="mt-3">
                <summary className="btn btn-primary btn-big w-full list-none">Payer {euros(Number(invoice.total_ttc))}</summary>
                <p className="soft mt-2 px-4 py-3 text-[16px]">Par virement à Brévane Froid &amp; Cuisine, avec la référence <strong>facture {invoice.id}, intervention {ticketNumber(job.id)}</strong>.</p>
              </details>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {!sent && (
            <form action={addCustomerDetails} className="card flex flex-col gap-4 p-5">
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="code" value={code} />
              {staff && <input type="hidden" name="par" value="bureau" />}
              <h2 className="text-[24px] font-bold leading-tight">{staff ? "Ce que dit le client" : "Dites-nous ce qui se passe"}</h2>
              {ok && <p role="status" className="rounded-[10px] border border-[#9fd8b5] bg-[#e6f6ec] px-4 py-3 text-[17px] font-bold text-ok">✓ C&apos;est noté. Le technicien le voit sur sa tournée.</p>}
              <fieldset className="flex flex-col gap-2"><legend className="mb-2 text-[18px] font-extrabold">Que constatez-vous ?</legend><ChoiceChips name="symptom" options={SYMPTOMS} value={details?.symptom} /></fieldset>
              <div>
                <label htmlFor="stock" className="mb-2 block text-[18px] font-extrabold">Des produits dedans ?</label>
                <input id="stock" name="stock" maxLength={200} defaultValue={details?.stock ?? ""} className="w-full rounded-[10px] border-2 border-line bg-white p-3 text-[17px] outline-none focus:border-ink" placeholder="Par exemple : viande et produits laitiers, à moitié plein" />
              </div>
              <fieldset className="flex flex-col gap-2"><legend className="mb-2 text-[18px] font-extrabold">Depuis quand ?</legend><ChoiceChips name="since" options={SINCE} value={details?.since} /></fieldset>
              <div>
                <label htmlFor="note" className="mb-2 block text-[18px] font-extrabold">Autre chose à savoir ?</label>
                <textarea id="note" name="note" rows={2} maxLength={500} defaultValue={details?.note ?? ""} className="w-full rounded-[10px] border-2 border-line bg-white p-3 text-[17px] outline-none focus:border-ink" placeholder="Code affiché, accès, horaires…" />
              </div>
              <button className="btn btn-primary btn-big">{details ? "Mettre à jour" : "Envoyer"}</button>
              {details && <p className="text-[15px] text-mute">Dernière saisie le {dayAndTime(details.updated_at)}, {details.filled_by === "bureau" ? "par le service client" : "par vous"}.</p>}
            </form>
          )}

          <dl className="card divide-y divide-line text-[17px]">
            <div className="px-5 py-3"><dt className="label">Établissement</dt><dd className="font-bold">{job.customer?.name ?? job.customer_name}</dd>{address && <dd className="text-ink2">{address}</dd>}</div>
            {job.customer?.contact && <div className="px-5 py-3"><dt className="label">Contact</dt><dd>{job.customer.contact}</dd></div>}
            {job.machine && <div className="px-5 py-3"><dt className="label">Appareil</dt><dd>{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</dd><dd className="text-ink2">{[job.machine.brand, job.machine.model].filter(Boolean).join(" ")}</dd></div>}
            <div className="px-5 py-3"><dt className="label">Contrat</dt><dd className="flex flex-wrap items-center gap-2"><PlanChip plan={job.plan} />{job.plan && <span className="text-ink2">Délai promis : {promise(job).toLowerCase()}</span>}</dd></div>
          </dl>

          <p className="text-[15px] text-mute">Un empêchement ? Répondez au message reçu ou appelez le service client Brévane.</p>
        </div>
      </main>
    </>
  );
}
