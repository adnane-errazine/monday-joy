import Link from "next/link";
import { approveDraft, rejectDraft } from "@/app/actions";
import { PlanBand } from "@/app/components/PlanBand";
import { asPlan } from "@/lib/plans";
import { draftsForOffice } from "@/lib/reports";
import { JOB_TYPE, RESULT, SITE, euros, longDay } from "@/lib/words";

export const dynamic = "force-dynamic";

const KIND = { invoice: "Facture", quote: "Demande de devis" };

export default async function OfficePage() {
  const items = await draftsForOffice();
  const waiting = items.filter((i) => i.draft.status === "draft");
  const decided = items.filter((i) => i.draft.status !== "draft");

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8">
      <Link href="/" className="text-steel underline">Accueil</Link>
      <h1 className="mt-3 text-4xl font-bold leading-none">Bureau</h1>
      <p className="mt-2 text-xl">
        {waiting.length === 0 ? "Rien à valider pour le moment." : `${waiting.length} document${waiting.length > 1 ? "s" : ""} à valider.`}
      </p>
      <p className="mt-1 max-w-[70ch] text-steel">
        Chaque brouillon vient d&apos;un compte rendu de technicien. Le calcul applique les conditions du contrat et la grille tarifaire 2026 ; rien n&apos;est envoyé au client sans validation.
      </p>

      <ul className="mt-6 space-y-8">
        {[...waiting, ...decided].map(({ draft, report, customer, job, technician }) => (
          <li key={draft.id} className={`border-2 bg-paper ${draft.status === "draft" ? "border-ink" : "border-line"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 pt-4">
              <h2 className="text-2xl font-bold">{KIND[draft.kind]} : {customer?.name ?? "Client inconnu"}</h2>
              <p className="text-steel">
                {job ? `${JOB_TYPE[job.type] ?? job.type}, ${longDay(job.planned_date)}, ${SITE[job.site]}` : draft.job_id}
              </p>
            </div>
            <p className="px-5 pb-3 text-steel">
              {technician ? `${technician.first_name} ${technician.last_name}` : report?.technician_id}
              {report && `, ${RESULT[report.outcome] ?? report.outcome}, ${report.labour_minutes} min sur place`}
            </p>
            <PlanBand plan={asPlan(draft.plan)} />

            <div className="overflow-x-auto px-5 pt-4">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="border-b-2 border-ink text-steel">
                    <th className="py-1.5 pr-3 font-normal">Ligne</th>
                    <th className="py-1.5 pr-3 text-right font-normal">Qté</th>
                    <th className="py-1.5 pr-3 text-right font-normal">Prix HT</th>
                    <th className="py-1.5 pr-3 text-right font-normal">Total HT</th>
                    <th className="py-1.5 font-normal">Règle appliquée</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.lines.map((line, index) => (
                    <tr key={index} className="border-b border-line align-top">
                      <td className="py-2 pr-3">{line.label}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{String(line.qty).replace(".", ",")}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{euros(line.unit_price)}</td>
                      <td className={`py-2 pr-3 text-right tabular-nums ${line.billed ? "font-bold" : "text-steel line-through"}`}>{euros(line.total)}</td>
                      <td className="py-2">{line.billed ? line.reason : <span className="text-steel">Non facturé. {line.reason}</span>}</td>
                    </tr>
                  ))}
                  {draft.lines.length === 0 && <tr><td colSpan={5} className="py-2 text-steel">Aucune pièce chiffrée.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4">
              <div className="max-w-[60ch]">
                {draft.kind === "quote" && <p className="mb-2 bg-slip px-3 py-2">{String(draft.rule_notes?.to_price ?? "À chiffrer par le bureau")}</p>}
                {report && (
                  <details>
                    <summary className="underline">Ce que le technicien a {report.input_mode === "voice" ? "dicté" : "écrit"}</summary>
                    <p className="mt-2 border-l-4 border-line pl-3 italic text-steel">« {report.transcript || report.summary} »</p>
                    <p className="mt-2">{report.summary}</p>
                    {report.follow_up && <p className="mt-1">À prévoir : {report.follow_up}</p>}
                    {report.ai_model && <p className="mt-1 text-sm text-steel">Compte rendu préparé par {report.ai_model}, confirmé par le technicien.</p>}
                  </details>
                )}
              </div>
              <div className="text-right">
                <p className="text-steel">Total HT {euros(Number(draft.total_ht))}, TVA {euros(Number(draft.vat))}</p>
                <p className="font-display text-3xl font-bold">{euros(Number(draft.total_ttc))} TTC</p>
                {draft.status === "draft" ? (
                  <div className="mt-3 flex justify-end gap-3">
                    <form action={rejectDraft}><input type="hidden" name="id" value={draft.id} /><button className="border-2 border-ink px-4 py-2.5 text-lg font-bold">Refuser</button></form>
                    <form action={approveDraft}><input type="hidden" name="id" value={draft.id} /><button className="border-2 border-done bg-done px-5 py-2.5 text-lg font-bold text-paper">Valider</button></form>
                  </div>
                ) : (
                  <p className={`mt-2 text-lg font-bold ${draft.status === "approved" ? "text-done" : "text-alarm"}`}>{draft.status === "approved" ? "Validé" : "Refusé"}</p>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
