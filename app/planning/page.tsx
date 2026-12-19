import Link from "next/link";
import { WEEK } from "@/lib/brevane";
import { dispatchBoard, promise } from "@/lib/dispatch";
import { planTitle } from "@/lib/plans";
import { siteUrl } from "@/lib/site";
import { JOB_STATUS, JOB_TYPE, SITE, longDay, shortDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ jour?: string; site?: string }> }) {
  const query = await searchParams;
  const day = WEEK.includes(query.jour ?? "") ? query.jour! : WEEK[0];
  const site = query.site === "lyon" ? "lyon" : "paris";
  const rows = await dispatchBoard(day, site);
  const base = await siteUrl();
  const overtaken = rows.filter((r) => r.overtakenBy > 0);
  const missingPart = rows.filter((r) => r.part && r.part.inVan === 0);

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8">
      <Link href="/" className="text-steel underline">Accueil</Link>
      <h1 className="mt-3 text-4xl font-bold leading-none">Planning</h1>
      <p className="mt-2 text-xl first-letter:uppercase">{longDay(day)}, {SITE[site]}</p>

      <div className="mt-4 flex flex-wrap gap-4">
        <nav aria-label="Jour" className="grid grid-cols-5 border-2 border-ink bg-paper text-center">
          {WEEK.map((d) => (
            <Link key={d} href={`/planning?jour=${d}&site=${site}`} aria-current={d === day ? "page" : undefined} className={`px-4 py-2 ${d === day ? "bg-ink font-bold text-paper" : ""}`}>{shortDay(d)}</Link>
          ))}
        </nav>
        <nav aria-label="Agence" className="grid grid-cols-2 border-2 border-ink bg-paper text-center">
          {(["paris", "lyon"] as const).map((s) => (
            <Link key={s} href={`/planning?jour=${day}&site=${s}`} aria-current={s === site ? "page" : undefined} className={`px-4 py-2 ${s === site ? "bg-ink font-bold text-paper" : ""}`}>{SITE[s]}</Link>
          ))}
        </nav>
      </div>

      <p className="mt-5 max-w-[75ch] text-lg leading-snug">
        Les interventions sont classées selon le délai promis au contrat, pas selon l&apos;ordre d&apos;arrivée.{" "}
        {overtaken.length > 0
          ? <strong>{overtaken.length} intervention{overtaken.length > 1 ? "s passent" : " passe"} aujourd&apos;hui après un client moins prioritaire.</strong>
          : "Aujourd'hui, aucun client sous contrat ne passe après un client moins prioritaire."}{" "}
        {missingPart.length > 0 && <strong>{missingPart.length} pièce{missingPart.length > 1 ? "s attendues ne figurent" : " attendue ne figure"} pas à l&apos;inventaire du camion (relevé de novembre).</strong>}
      </p>

      <div className="mt-5 overflow-x-auto border-2 border-ink bg-paper">
        <table className="w-full min-w-[900px] text-left">
          <thead>
            <tr className="border-b-2 border-ink text-steel">
              <th className="px-3 py-2 font-normal">Ordre conseillé</th>
              <th className="px-3 py-2 font-normal">Client</th>
              <th className="px-3 py-2 font-normal">Contrat et délai promis</th>
              <th className="px-3 py-2 font-normal">Prévu aujourd&apos;hui</th>
              <th className="px-3 py-2 font-normal">Pièce attendue</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.job.id} className="border-b border-line align-top">
                <td className="px-3 py-2.5 font-display text-2xl font-bold">{index + 1}</td>
                <td className="px-3 py-2.5">
                  <p className="font-bold">{row.job.customer?.name ?? row.job.customer_name}</p>
                  <p className="text-steel">{JOB_TYPE[row.job.type] ?? row.job.type}{row.job.priority === "P1" ? ", urgent" : ""}{row.job.machine?.type ? `, ${row.job.machine.type}` : ""}</p>
                  <details className="mt-1">
                    <summary className="underline">Lien de suivi pour le client</summary>
                    <p className="mt-1 max-w-[42ch] border-l-4 border-line pl-3 text-steel">
                      « Brévane : votre intervention est prévue {longDay(row.job.planned_date)}, {slotWords(row.job.slot)}. Suivi : {base}/suivi/{row.job.id} »
                    </p>
                    <p className="mt-1 text-sm text-steel">Message prêt à partir par SMS ou e-mail. Rien n&apos;est envoyé dans cette démonstration. <Link href={`/suivi/${row.job.id}`} className="underline">Ouvrir la page</Link></p>
                  </details>
                </td>
                <td className="px-3 py-2.5">
                  <p className={row.job.plan ? "font-bold" : ""}>{planTitle(row.job.plan)}</p>
                  <p className="text-steel">{promise(row.job)}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p>{row.job.slot.replace("-", " à ")}, {row.technician}</p>
                  {row.job.status !== "planifiee" && <p className="text-steel">{JOB_STATUS[row.job.status]}</p>}
                  {row.overtakenBy > 0 && <p className="font-bold text-alarm">Passe après {row.overtakenBy} client{row.overtakenBy > 1 ? "s" : ""} moins prioritaire{row.overtakenBy > 1 ? "s" : ""}</p>}
                </td>
                <td className="px-3 py-2.5">
                  {row.part ? (
                    <>
                      <p className="font-bold">{row.part.ref}</p>
                      {row.part.inVan > 0 ? (
                        <p className="text-done">À l&apos;inventaire de son camion</p>
                      ) : (
                        <p className="text-alarm">
                          Pas à l&apos;inventaire de son camion.{" "}
                          {row.part.inWarehouse > 0 ? `${row.part.inWarehouse} au magasin.` : "Aucune au magasin."}{" "}
                          {row.part.otherVans.length > 0 && `Dans le camion de ${row.part.otherVans.slice(0, 2).join(" et ")}.`}
                        </p>
                      )}
                      {row.job.dispatch_note && <p className="text-steel">{row.job.dispatch_note}</p>}
                    </>
                  ) : (
                    <span className="text-steel">Aucune</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="mt-6 text-xl">Aucune intervention prévue ce jour-là pour cette agence.</p>}
    </main>
  );
}
