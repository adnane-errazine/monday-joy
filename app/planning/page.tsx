import Link from "next/link";
import { Shell } from "@/app/components/Shell";
import { TicketCard } from "@/app/components/Ticket";
import { WEEK } from "@/lib/brevane";
import { dispatchBoard, promise, type DispatchRow } from "@/lib/dispatch";
import { siteUrl } from "@/lib/site";
import { TICKET, TICKET_ORDER, ticketNumber, type TicketStatus } from "@/lib/tickets";
import { staffViewPath, trackingCode, trackingMessage } from "@/lib/tracking";
import { JOB_TYPE, SITE, longDay, shortDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

// One line per technician: what they are doing and where.
// Brévane's vans have no GPS, so "where" is the address of the visit in progress or of the next one.
function team(rows: DispatchRow[]) {
  const byTech = new Map<string, DispatchRow[]>();
  for (const row of rows) byTech.set(row.job.technician_id ?? "", [...(byTech.get(row.job.technician_id ?? "") ?? []), row]);
  return [...byTech.entries()]
    .map(([id, list]) => {
      const day = [...list].sort((a, b) => a.job.slot.localeCompare(b.job.slot));
      const current = day.find((r) => r.status === "en_cours");
      const next = day.find((r) => r.status === "planifie" || r.status === "attente_piece");
      const at = current ?? next;
      return {
        id,
        name: list[0].technician,
        done: day.filter((r) => r.status === "rapport_envoye" || r.status === "facture").length,
        total: day.length,
        look: TICKET[current ? "en_cours" : next ? "planifie" : "facture"],
        doing: current ? "En intervention" : next ? `Prochaine visite à ${next.job.slot.split("-")[0]}` : "Journée terminée",
        where: at ? `${at.job.customer?.name ?? at.job.customer_name}, ${[at.job.customer?.postal_code, at.job.customer?.city].filter(Boolean).join(" ")}` : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ jour?: string; site?: string; tech?: string; statut?: string }> }) {
  const query = await searchParams;
  const day = WEEK.includes(query.jour ?? "") ? query.jour! : WEEK[0];
  const site = query.site === "lyon" ? "lyon" : "paris";
  const rows = await dispatchBoard(day, site);
  const base = await siteUrl();
  const people = team(rows);
  const person = people.find((p) => p.id === query.tech);
  const status = TICKET_ORDER.find((s) => s === query.statut);

  const ofPerson = person ? rows.filter((r) => r.job.technician_id === person.id) : rows;
  const tickets = status ? ofPerson.filter((r) => r.status === status) : ofPerson;
  const link = (change: { jour?: string; site?: string; tech?: string | null; statut?: TicketStatus | null }) => {
    const next = { jour: day, site, tech: person?.id, statut: status, ...change };
    const params = new URLSearchParams({ jour: next.jour, site: next.site });
    if (next.tech) params.set("tech", next.tech);
    if (next.statut) params.set("statut", next.statut);
    return `/planning?${params}`;
  };
  const tab = (on: boolean) => `flex min-h-11 items-center justify-center rounded-lg px-4 text-[15px] font-extrabold ${on ? "bg-ink text-white" : "text-ink2 hover:bg-white"}`;
  const filter = (on: boolean) => `flex min-h-10 items-center rounded-lg border-2 px-3 text-[15px] font-extrabold ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`;

  return (
    <Shell role="planning">
      <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[36px] font-bold leading-none">Planning</h1>
            <p className="mt-2 text-lg text-ink2 first-letter:uppercase">{longDay(day)}, agence de {SITE[site]}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <nav aria-label="Agence" className="grid grid-cols-2 gap-1 rounded-xl bg-[#e6ebf2] p-1 text-center">
              {(["paris", "lyon"] as const).map((s) => <Link key={s} href={link({ site: s, tech: null, statut: null })} aria-current={s === site ? "page" : undefined} className={tab(s === site)}>{SITE[s]}</Link>)}
            </nav>
            <nav aria-label="Jour" className="grid grid-cols-5 gap-1 rounded-xl bg-[#e6ebf2] p-1 text-center">
              {WEEK.map((d) => <Link key={d} href={link({ jour: d, tech: null, statut: null })} aria-current={d === day ? "page" : undefined} className={tab(d === day)}>{shortDay(d)}</Link>)}
            </nav>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[300px_minmax(0,1fr)] md:items-start">
          <section aria-labelledby="techs">
            <h2 id="techs" className="text-[22px] font-bold">Techniciens ({people.length})</h2>
            {people.length === 0 && <p className="card mt-2 p-4 text-[17px]">Personne sur la route ce jour-là.</p>}
            <ul className="card mt-2 divide-y divide-line overflow-hidden">
              {people.map((p) => (
                <li key={p.id} className={p.id === person?.id ? "bg-[#eef2f7]" : ""}>
                  <Link href={link({ tech: p.id === person?.id ? null : p.id, statut: null })} aria-current={p.id === person?.id ? "true" : undefined} className="block px-4 py-3 hover:bg-[#eef2f7]">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[17px] font-extrabold">{p.name}</span>
                      <span className="shrink-0 text-[15px] text-ink2">{p.done} sur {p.total}</span>
                    </span>
                    <span className="chip mt-1" style={{ background: p.look.bg, color: p.look.fg }}>{p.doing}</span>
                    {p.where && <span className="mt-1 block text-[15px] leading-snug text-ink2">{p.where}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm leading-snug text-mute">Le lieu est l&apos;adresse de la visite en cours ou de la prochaine : les camions n&apos;ont pas de GPS.</p>
          </section>

          <section aria-labelledby="tickets">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="tickets" className="text-[22px] font-bold">{person ? `Tickets de ${person.name}` : "Tickets du jour"} ({tickets.length})</h2>
              {person && (
                <p className="text-[15px]">
                  <Link href={`/technicien?tech=${person.id}&jour=${day}`} className="font-bold underline">Ouvrir sa tournée</Link>
                  <Link href={link({ tech: null })} className="ml-4 underline">Tous les techniciens</Link>
                </p>
              )}
            </div>
            <p className="text-[15px] text-ink2">Classés par délai promis au contrat, le plus urgent en premier.</p>

            <nav aria-label="Filtrer par statut" className="mt-3 flex flex-wrap gap-2">
              <Link href={link({ statut: null })} aria-current={!status ? "true" : undefined} className={filter(!status)}>Tous ({ofPerson.length})</Link>
              {TICKET_ORDER.filter((s) => ofPerson.some((r) => r.status === s)).map((s) => (
                <Link key={s} href={link({ statut: s })} aria-current={status === s ? "true" : undefined} className={filter(status === s)}>
                  {TICKET[s].label} ({ofPerson.filter((r) => r.status === s).length})
                </Link>
              ))}
            </nav>

            {tickets.length === 0 && <p className="card mt-3 p-5 text-[17px]">Aucun ticket.</p>}
            <ol className="mt-3 grid gap-3 xl:grid-cols-2">
              {tickets.map((row) => {
                const job = row.job;
                const when = `${longDay(job.planned_date)}, ${slotWords(job.slot)}`;
                const message = trackingMessage(row.channel, when, `${base}/suivi/${job.id}`, trackingCode(job.id));
                const alerts = [
                  row.overtakenBy > 0 && `Passe après ${row.overtakenBy} client${row.overtakenBy > 1 ? "s" : ""} moins prioritaire${row.overtakenBy > 1 ? "s" : ""} dans la tournée.`,
                  row.part && row.part.inVan === 0 && `Pièce ${row.part.ref} absente de l'inventaire du camion. ${row.part.inWarehouse > 0 ? `${row.part.inWarehouse} au magasin.` : "Aucune au magasin."}`,
                ].filter(Boolean) as string[];
                return (
                  <li key={job.id}>
                    <TicketCard
                      number={ticketNumber(job.id)}
                      status={row.status}
                      plan={job.plan}
                      urgent={job.priority === "P1"}
                      title={job.customer?.name ?? job.customer_name}
                      what={`${JOB_TYPE[job.type] ?? job.type}${job.machine?.type ? `, ${job.machine.type.toLowerCase()}` : ""}. Délai promis : ${promise(job).toLowerCase()}.`}
                      when={`${job.slot.replace("-", " à ")}, ${row.technician}`}
                      alerts={alerts}
                    >
                      <details className="mt-2 text-[15px]">
                        <summary className="cursor-pointer underline">Message de suivi au client</summary>
                        <p className="mt-1 font-bold">{message.how}</p>
                        <p className="soft mt-1 px-3 py-2">{message.text}</p>
                        <p className="mt-1 text-ink2">Rien n&apos;est envoyé dans cette démonstration.</p>
                      </details>
                      <p className="mt-1 text-[15px]"><Link href={staffViewPath(job.id)} className="font-bold underline">Page client</Link> <span className="text-ink2">: la voir, ou la remplir pour un client au téléphone</span></p>
                    </TicketCard>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </main>
    </Shell>
  );
}
