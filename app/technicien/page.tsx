import Link from "next/link";
import { acceptLeakCheck } from "@/app/actions";
import { PickList } from "@/app/components/PickList";
import { PlanBand } from "@/app/components/PlanBand";
import { RememberTechnician } from "@/app/components/RememberTechnician";
import { Shell } from "@/app/components/Shell";
import { StatusChip, TicketCard } from "@/app/components/Ticket";
import { defaultTechnician, jobById, jobsFor, machineHistory, partsToTake, techniciansThisWeek, WEEK } from "@/lib/brevane";
import { promise } from "@/lib/dispatch";
import { leakChecksDue } from "@/lib/leakcheck";
import { decided } from "@/lib/office";
import { candidateParts, latestReport } from "@/lib/reports";
import { customerDetails, detailsSentence, ticketNumber, ticketStates, ticketStatus } from "@/lib/tickets";
import { JOB_TYPE, RESULT, SITE, euros, longDay, shortDay } from "@/lib/words";
import { ReportForm } from "./[jobId]/ReportForm";

export const dynamic = "force-dynamic";

// The technician's own page: the day's visits, the visit in hand, and its report.
// On a wide screen the three sit side by side. On a phone: the list first, then one visit at a time.
// The list of all technicians belongs to the planner, on the Planning screen.
export default async function TechnicianPage({ searchParams }: { searchParams: Promise<{ tech?: string; jour?: string; job?: string }> }) {
  const query = await searchParams;
  const [people, asked] = await Promise.all([techniciansThisWeek(), query.job ? jobById(query.job) : null]);
  const chosen = people.find((p) => p.id === (query.tech ?? asked?.technician_id));
  const me = chosen ?? defaultTechnician(people);
  if (!me) return <Shell role="technicien"><main className="mx-auto max-w-[720px] px-4 py-8 text-lg">Aucune tournée cette semaine.</main></Shell>;

  const day = asked?.planned_date ?? (WEEK.includes(query.jour ?? "") ? query.jour! : WEEK[0]);
  const jobs = await jobsFor(me.id, day);
  const [states, toTake] = await Promise.all([ticketStates(jobs.map((j) => j.id)), partsToTake(me.id, jobs)]);
  const sentCount = jobs.filter((j) => states.get(j.id)?.reported).length;

  // On a phone, a visit is open only when it was tapped. On a wide screen one is always open.
  const tapped = jobs.find((j) => j.id === query.job);
  const job = tapped ?? jobs.find((j) => !states.get(j.id)?.reported) ?? jobs[0];
  const [history, sent, catalogue, details, leak, offered] = job
    ? await Promise.all([job.machine ? machineHistory(job.machine.id, 3) : [], latestReport(job.id), candidateParts(job.machine?.brand ?? null), customerDetails(job.id),
        job.customer ? leakChecksDue(job.customer.id, job.site) : null, decided("leak_check_accepted")])
    : [[], null, [], null, null, null];
  const leakAccepted = job ? offered?.get(job.id) : undefined;
  const invoice = sent?.drafts.find((d) => d.kind === "invoice");
  const quote = sent?.drafts.find((d) => d.kind === "quote");
  const covered = Number(invoice?.rule_notes?.covered_ht ?? 0);
  const address = job?.customer?.address ? `${job.customer.address}, ${job.customer.postal_code ?? ""} ${job.customer.city ?? ""}` : null;
  const said = detailsSentence(details);
  const here = (extra: string) => `/technicien?tech=${me.id}&${extra}`;
  const onPhone = (open: boolean) => (open ? "flex" : "hidden lg:flex");

  return (
    <Shell role="technicien">
      <main className="mx-auto grid w-full max-w-[1440px] gap-5 px-4 py-5 sm:px-8 lg:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <RememberTechnician chosen={chosen?.id} shown={me.id} />

        {/* 1. My day */}
        <section className={`${onPhone(!tapped)} flex-col gap-4`}>
          <div>
            <h1 className="text-[34px] font-bold leading-none">Bonjour {me.first_name}</h1>
            <p className="mt-2 text-[17px] text-ink2 first-letter:uppercase">{longDay(day)}</p>
          </div>
          <nav aria-label="Jour de la semaine" className="grid grid-cols-5 gap-1 rounded-xl bg-[#e6ebf2] p-1 text-center">
            {WEEK.map((d) => (
              <Link key={d} href={here(`jour=${d}`)} aria-current={d === day ? "page" : undefined}
                className={`flex min-h-11 items-center justify-center rounded-lg text-[15px] font-extrabold ${d === day ? "bg-ink text-white" : "text-ink2 hover:bg-white"}`}>
                {shortDay(d)}
              </Link>
            ))}
          </nav>

          {jobs.length === 0 && <p className="card p-5 text-lg">Aucune visite ce jour-là.</p>}
          {jobs.length > 0 && (
            <div>
              <p className="flex justify-between text-[17px] font-extrabold"><span>Mes visites</span><span>{sentCount} sur {jobs.length} faites</span></p>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#dbe2ec]" aria-hidden><div className="h-full rounded-full bg-ink" style={{ width: `${(sentCount / jobs.length) * 100}%` }} /></div>
            </div>
          )}
          <ol className="flex flex-col gap-3">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={here(`job=${j.id}`)} aria-current={j.id === job?.id ? "true" : undefined}
                  className={`block rounded-[14px] hover:outline hover:outline-2 hover:outline-ink ${j.id === job?.id ? "lg:outline lg:outline-2 lg:outline-ink" : ""}`}>
                  <TicketCard
                    number={ticketNumber(j.id)}
                    status={ticketStatus(j.status, states.get(j.id))}
                    plan={j.plan}
                    urgent={j.priority === "P1"}
                    title={j.customer?.name ?? j.customer_name}
                    what={`${JOB_TYPE[j.type] ?? j.type}${j.machine?.type ? `, ${j.machine.type.toLowerCase()}` : ""}`}
                    when={`${j.slot.replace("-", " à ")}${j.customer?.city ? `, ${j.customer.city}` : ""}`}
                  />
                </Link>
              </li>
            ))}
          </ol>

          {toTake.length > 0 && (
            <section className="card p-4">
              <h2 className="mb-3 text-[21px] font-bold">Pièces à prendre ce matin</h2>
              <PickList items={toTake} />
            </section>
          )}
          <form method="get" action="/technicien" className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] font-extrabold text-mute">
              Changer de technicien
              <select name="tech" defaultValue={me.id} className="h-11 min-w-[220px] rounded-lg border border-line bg-white px-2.5 text-[15px] font-semibold text-ink">
                {people.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({SITE[p.site] ?? p.site})</option>)}
              </select>
            </label>
            <button className="btn btn-soft">Voir</button>
          </form>
        </section>

        {/* 2. The visit in hand */}
        {job && (
          <section className={`${onPhone(!!tapped)} flex-col gap-4`}>
            <Link href={here(`jour=${day}`)} className="btn btn-soft self-start lg:hidden">Retour à mes visites</Link>
            <div>
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-extrabold text-mute">Intervention n° {ticketNumber(job.id)}</span>
                <StatusChip status={ticketStatus(job.status, states.get(job.id))} />
                {job.priority === "P1" && <span className="chip bg-orange">Urgent</span>}
              </p>
              <h2 className="mt-2 text-[30px] font-bold leading-[1.08]">{job.customer?.name ?? job.customer_name}</h2>
              <p className="mt-1 text-[17px] text-ink2">{JOB_TYPE[job.type] ?? job.type}, {job.slot.replace("-", " à ")}</p>
            </div>
            <PlanBand plan={job.plan} promise={promise(job)} jobType={job.type} />

            <div className="card flex flex-col gap-3 p-4 text-[17px] leading-snug">
              {address && (
                <div>
                  <p className="label">Adresse</p>
                  <p>{address}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a className="btn btn-soft" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}>Itinéraire</a>
                    {job.customer?.phone && <a className="btn btn-soft" href={`tel:${job.customer.phone.replace(/\s/g, "")}`}>Appeler</a>}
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
              {said && (
                <div>
                  <p className="label">Le client signale</p>
                  <p className="font-bold">{said}</p>
                </div>
              )}
              {job.expected_part && (
                <div>
                  <p className="label">Pièce à poser</p>
                  <p className="font-bold">{job.expected_part}</p>
                </div>
              )}
            </div>

            {leak && leak.machines.length > 0 && (
              <section className="card flex flex-col gap-2 border-[#f3c9a5] bg-[#fff8f1] p-4 text-[17px] leading-snug">
                <p className="text-[19px] font-extrabold">Contrôle d&apos;étanchéité à proposer</p>
                <p>
                  {leak.machines.length === 1 ? "Une machine de ce client doit" : `${leak.machines.length} machines de ce client doivent`} être contrôlée{leak.machines.length > 1 ? "s" : ""}. C&apos;est une obligation légale du client, hors contrat.
                </p>
                <ul className="text-[16px] text-ink2">
                  {leak.machines.slice(0, 4).map((m) => (
                    <li key={m.id}>{m.type ?? "Machine"}{m.location ? `, ${m.location}` : ""} : {m.refrigerant}, {String(m.tonnes).replace(".", ",")} t éq. CO2, dernier contrôle {m.last ? `le ${m.last.slice(8, 10)}/${m.last.slice(5, 7)}/${m.last.slice(0, 4)}` : "jamais"}</li>
                  ))}
                </ul>
                {leakAccepted ? (
                  <p className="font-extrabold text-ok">✓ Accepté par le client. Le contrôle sera ajouté à la facture.</p>
                ) : (
                  <form action={acceptLeakCheck} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="jobId" value={job.id} />
                    <input type="hidden" name="technicianId" value={me.id} />
                    <input type="hidden" name="machines" value={leak.machines.map((m) => m.id).join(",")} />
                    <input type="hidden" name="amount" value={leak.price * leak.machines.length} />
                    <button className="btn btn-primary">Le client accepte : {euros(leak.price * leak.machines.length)} HT</button>
                    <span className="text-[15px] text-ink2">{euros(leak.price)} HT par machine</span>
                  </form>
                )}
              </section>
            )}

            {(history.length > 0 || job.dispatch_note) && (
              <details className="card p-4 text-[17px] leading-snug">
                <summary className="cursor-pointer font-extrabold">Historique de l&apos;appareil</summary>
                {job.dispatch_note && <p className="mt-2">{job.dispatch_note}</p>}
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
          </section>
        )}

        {/* 3. Its report */}
        {job && (
          <section className={`${onPhone(!!tapped)} card flex-col gap-3.5 p-4 sm:p-5`}>
            <h2 className="text-[26px] font-bold">Rapport de visite</h2>
            {sent ? (
              <>
                <div className="rounded-[14px] border border-[#9fd8b5] bg-[#e6f6ec] p-4">
                  <p className="text-[24px] font-extrabold leading-tight text-ok">✓ Rapport envoyé</p>
                  <p className="mt-0.5 text-[17px]">Merci {me.first_name}. Rien d&apos;autre à remplir.</p>
                  <ul className="mt-3 flex flex-col gap-1.5 text-[17px] leading-snug">
                    <li>{RESULT[sent.report.outcome] ?? sent.report.outcome}, {sent.report.labour_minutes} minutes.</li>
                    {invoice && (
                      <li>
                        Facture : <strong>{euros(Number(invoice.total_ttc))} TTC</strong>,
                        {invoice.status === "draft" ? " en attente de validation." : invoice.status === "approved" ? " validée." : " refusée."}
                      </li>
                    )}
                    {covered > 0 && <li>Non facturé : {euros(covered)} HT ({job.type === "revisite" ? "visite de retour" : "contrat"}).</li>}
                    {quote && <li>Demande de devis transmise.</li>}
                  </ul>
                </div>
                <Link href={here(`jour=${day}`)} className="btn btn-primary btn-big lg:hidden">Visite suivante</Link>
                <details>
                  <summary className="cursor-pointer text-[15px] text-ink2 underline">Corriger le rapport</summary>
                  <div className="mt-3"><ReportForm key={job.id} jobId={job.id} technicianId={me.id} catalogue={catalogue.map((p) => ({ ref: p.ref, label: p.label }))} /></div>
                </details>
              </>
            ) : (
              <ReportForm key={job.id} jobId={job.id} technicianId={me.id} catalogue={catalogue.map((p) => ({ ref: p.ref, label: p.label }))} />
            )}
          </section>
        )}
      </main>
    </Shell>
  );
}
