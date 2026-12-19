import Link from "next/link";
import { approveDraft, rejectDraft } from "@/app/actions";
import { PlanChip } from "@/app/components/PlanBand";
import { Shell } from "@/app/components/Shell";
import { billSentence } from "@/lib/billing";
import { asPlan, planLabel } from "@/lib/plans";
import { draftsForOffice, journal, reportSources } from "@/lib/reports";
import { ticketNumber } from "@/lib/tickets";
import { trackingPath } from "@/lib/tracking";
import { JOB_TYPE, RESULT, SITE, count, dayAndTime, euros, longDay } from "@/lib/words";

export const dynamic = "force-dynamic";

const KIND = { invoice: "Facture", quote: "Devis" };
const STATUS = { draft: "À valider", approved: "Validé", rejected: "Refusé" };
const STATUS_COLOR = { draft: "text-rust", approved: "text-ok", rejected: "text-mute" };

export default async function OfficePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const [items, sources, log] = await Promise.all([draftsForOffice(), reportSources(), journal()]);
  const waiting = items.filter((i) => i.draft.status === "draft");
  const current = items.find((i) => String(i.draft.id) === d) ?? waiting[0] ?? items[0];
  const nameOf = new Map(items.filter((i) => i.technician).map((i) => [i.technician!.id, `${i.technician!.first_name} ${i.technician!.last_name}`]));

  const sentence = (entry: (typeof log)[number]) =>
    entry.action === "report_sent" ? `Rapport reçu de ${nameOf.get(entry.actor) ?? entry.actor}, brouillons préparés (${entry.target})`
    : entry.action === "draft_approved" ? `Brouillon n° ${entry.target} validé par le bureau`
    : entry.action === "draft_rejected" ? `Brouillon n° ${entry.target} refusé par le bureau`
    : `${entry.action} ${entry.target}`;

  return (
    <Shell role="bureau">
      <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8">
        <h1 className="text-[36px] font-bold leading-none">Bureau</h1>
        <p className="mt-2 text-lg">
          {waiting.length === 0 ? "Rien à valider pour le moment." : <strong>{waiting.length} document{waiting.length > 1 ? "s" : ""} à valider.</strong>}{" "}
          <span className="text-ink2">Chaque brouillon vient d&apos;un rapport de technicien. Rien ne part chez le client sans votre validation.</span>
        </p>

        {!current && <p className="card mt-5 p-6 text-lg">Aucun brouillon pour le moment. Envoyez un rapport depuis la vue technicien : il arrive ici.</p>}

        {current && (
          <div className="mt-5 grid gap-5 md:grid-cols-[300px_minmax(0,1fr)] md:items-start">
            <nav aria-label="Brouillons" className="flex min-w-0 flex-col gap-2">
              {items.map(({ draft, customer, technician }) => (
                <Link key={draft.id} href={`/bureau?d=${draft.id}`} scroll={false} aria-current={draft.id === current.draft.id ? "true" : undefined}
                  className={`card flex flex-col gap-1.5 px-4 py-3 ${draft.id === current.draft.id ? "!border-2 !border-ink" : "hover:border-ink"}`}>
                  <span className="flex items-center justify-between gap-2">
                    <PlanChip plan={asPlan(draft.plan)} />
                    <span className={`text-sm font-extrabold ${STATUS_COLOR[draft.status]}`}>{STATUS[draft.status]}</span>
                  </span>
                  <span className="text-[17px] font-extrabold leading-snug">{customer?.name ?? "Client inconnu"}</span>
                  <span className="flex items-baseline justify-between gap-2 text-[15px] text-ink2">
                    <span>{KIND[draft.kind]}, {technician ? technician.first_name : "technicien inconnu"}</span>
                    <span className="whitespace-nowrap font-extrabold text-ink">{euros(Number(draft.total_ttc))}</span>
                  </span>
                </Link>
              ))}
            </nav>

            {(() => {
              const { draft, report, customer, job, technician } = current;
              const plan = asPlan(draft.plan);
              const covered = Number(draft.rule_notes?.covered_ht ?? 0);
              return (
                <section key={draft.id} className="card flex min-w-0 flex-col gap-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[15px] text-ink2">{KIND[draft.kind]} n° {draft.id}, ticket {ticketNumber(draft.job_id)}, préparé{draft.kind === "invoice" ? "e" : ""} le {dayAndTime(draft.created_at)}</p>
                      <h2 className="mt-0.5 text-[28px] font-bold leading-tight">{customer?.name ?? "Client inconnu"}</h2>
                      <p className="text-[15px] text-ink2">
                        {job ? `${JOB_TYPE[job.type] ?? job.type}, ${longDay(job.planned_date)}, ${SITE[job.site]}` : draft.job_id}
                      </p>
                    </div>
                    <PlanChip plan={plan} />
                  </div>

                  {report && (
                    <div className="soft px-4 py-3 text-base leading-relaxed">
                      <p className="label">Rapport de {technician ? `${technician.first_name} ${technician.last_name}` : report.technician_id}</p>
                      <p>{RESULT[report.outcome] ?? report.outcome}, {report.labour_minutes} minutes sur place. {report.summary}{report.follow_up ? ` À prévoir : ${report.follow_up}` : ""}</p>
                      <details className="mt-1 text-[15px] text-ink2">
                        <summary className="cursor-pointer underline">Voir ce que le technicien a {report.input_mode === "voice" ? "dicté" : "écrit"}</summary>
                        <p className="mt-1 italic">« {report.transcript || report.summary} »</p>
                        {report.ai_model && <p className="mt-1">Mis en forme automatiquement ({report.ai_model}), puis relu et confirmé par le technicien.</p>}
                      </details>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-base">
                      <thead>
                        <tr className="border-b-2 border-ink text-left text-sm text-mute">
                          <th className="py-2 pr-3 font-extrabold">Ligne</th>
                          <th className="py-2 pr-3 font-extrabold">Règle du contrat</th>
                          <th className="py-2 pr-3 text-right font-extrabold">Prix catalogue</th>
                          <th className="py-2 text-right font-extrabold">Facturé</th>
                        </tr>
                      </thead>
                      <tbody>
                        {draft.lines.map((line, index) => (
                          <tr key={index} className="border-b border-line align-top">
                            <td className="py-2.5 pr-3 font-bold">{line.label}</td>
                            <td className={`py-2.5 pr-3 text-[15px] ${line.billed ? "text-ink2" : "font-bold text-sea"}`}>{line.billed ? line.reason : `Inclus. ${line.reason}`}</td>
                            <td className="py-2.5 pr-3 text-right tabular-nums text-ink2">{euros(line.total)}</td>
                            <td className="py-2.5 text-right font-extrabold tabular-nums">{euros(line.billed ? line.total : 0)}</td>
                          </tr>
                        ))}
                        {draft.lines.length === 0 && <tr className="border-b border-line"><td colSpan={4} className="py-2.5 text-ink2">Aucune pièce chiffrée.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1">
                    <span className="text-ink2">HT {euros(Number(draft.total_ht))}</span>
                    <span className="text-ink2">TVA 20 % {euros(Number(draft.vat))}</span>
                    <span className="text-[24px] font-extrabold">{euros(Number(draft.total_ttc))} TTC</span>
                  </div>

                  <p className="soft px-4 py-3 text-base">
                    <strong>Règle {planLabel(plan)}{job?.type === "revisite" ? ", visite de retour" : job?.type === "preventive" ? ", visite préventive" : ""} :</strong> {billSentence(job?.type ?? "depannage", plan)}.
                    {covered > 0 && ` ${euros(covered)} HT non facturés.`}
                    {draft.kind === "quote" && ` ${String(draft.rule_notes?.to_price ?? "")}.`}
                  </p>

                  {draft.status === "draft" ? (
                    <div className="flex flex-wrap gap-2.5">
                      <form action={approveDraft} className="flex flex-[1_1_240px]"><input type="hidden" name="id" value={draft.id} /><button className="btn btn-primary min-h-14 w-full text-lg">Valider {draft.kind === "invoice" ? "la facture" : "le devis"}</button></form>
                      <form action={rejectDraft} className="flex flex-[0_1_160px]"><input type="hidden" name="id" value={draft.id} /><button className="btn btn-soft min-h-14 w-full text-lg">Refuser</button></form>
                    </div>
                  ) : (
                    <p className={`text-lg font-extrabold ${STATUS_COLOR[draft.status]}`}>
                      {draft.status === "approved" ? "✓ Validé par le bureau" : "Refusé par le bureau"}{draft.decided_at ? `, le ${dayAndTime(draft.decided_at)}` : ""}
                    </p>
                  )}
                  <p className="text-[15px] text-ink2">
                    Une fois validé, le document apparaît sur la <Link href={trackingPath(draft.job_id)} className="underline">page de suivi du client</Link>. Aucun message ne part dans cette démonstration.
                  </p>
                </section>
              );
            })()}
          </div>
        )}

        <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-start">
          <section className="card p-5 text-base leading-relaxed">
            <h2 className="text-xl font-bold">Tous les rapports arrivent au même endroit</h2>
            <ul className="mt-2 flex flex-col gap-1">
              <li><strong>Application terrain, Paris :</strong> {count(sources.parisApp)} rapports synchronisés{sources.lastAppDay ? `, le dernier ${longDay(sources.lastAppDay)}` : ""}. Paris garde son application.</li>
              <li><strong>Bons papier, Lyon :</strong> {count(sources.lyonPaper)} rapports ressaisis à la main jusqu&apos;ici.</li>
              <li><strong>Page technicien :</strong> {count(sources.own)} rapport{sources.own > 1 ? "s" : ""}, avec la facture préparée dans la minute.</li>
            </ul>
          </section>
          <details className="card p-5 text-base">
            <summary className="cursor-pointer text-xl font-bold">Journal des actions</summary>
            <ul className="mt-2 flex flex-col gap-1 text-[15px] text-ink2">
              {log.map((entry) => <li key={entry.id}><span className="font-bold text-ink">{dayAndTime(entry.at)}</span>, {sentence(entry)}</li>)}
              {log.length === 0 && <li>Rien pour le moment.</li>}
            </ul>
          </details>
        </div>
      </main>
    </Shell>
  );
}
