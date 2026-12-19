import { Filters } from "@/app/components/Filters";
import { Empty, More, PageHead, Row, Split, listHref } from "@/app/components/Screen";
import { Shell } from "@/app/components/Shell";
import { TicketLine, matches, type TicketQuery } from "@/app/components/TicketLine";
import { TicketPanel } from "@/app/components/TicketPanel";
import { WEEK } from "@/lib/brevane";
import { allTickets } from "@/lib/ticketlist";
import { TICKET, TICKET_ORDER, ticketNumber } from "@/lib/tickets";
import { SITE, count, shortDay } from "@/lib/words";

export const dynamic = "force-dynamic";

type Query = TicketQuery & { t?: string };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const all = await allTickets();
  const rows = all.filter((row) => matches(row, query));
  const shown = rows.slice(0, 120);
  const current = shown.find((row) => row.job.id === query.t) ?? shown[0];
  const techs = [...new Map(all.filter((r) => r.job.technician_id).map((r) => [r.job.technician_id!, r.technician])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const { t: _selected, ...filters } = query;
  void _selected;

  return (
    <Shell role="tickets">
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-8">
        <PageHead title="Tickets" owner="Accueil téléphonique, et tous les rôles en lecture" />
        <Filters action="/tickets" search={{ value: query.q ?? "", placeholder: "Client ou numéro" }} filters={[
          { name: "statut", label: "Statut", value: query.statut ?? "", options: TICKET_ORDER.filter((s) => all.some((r) => r.status === s)).map((s) => [s, TICKET[s].label]) },
          { name: "site", label: "Agence", value: query.site ?? "", options: Object.entries(SITE) },
          { name: "contrat", label: "Contrat", value: query.contrat ?? "", options: [["Premium", "Premium"], ["Confort", "Confort"], ["Essentiel", "Essentiel"], ["aucun", "Sans contrat"]] },
          { name: "tech", label: "Technicien", value: query.tech ?? "", options: techs },
          { name: "jour", label: "Jour", value: query.jour ?? "", options: WEEK.map((d) => [d, shortDay(d)]) },
        ]} />
        <p className="mt-3 text-[15px] text-ink2">{count(rows.length)} ticket{rows.length > 1 ? "s" : ""}</p>
        <Split list={<>
          {shown.map((row) => <Row key={row.job.id} href={listHref("/tickets", { ...filters, t: row.job.id })} current={row === current}><TicketLine row={row} /></Row>)}
          {shown.length === 0 && <Empty>Aucun ticket pour ces filtres.</Empty>}
          <More shown={shown.length} total={rows.length} />
        </>}>
          {current ? <TicketPanel row={current} /> : <Empty>Rien de sélectionné.</Empty>}
        </Split>
      </main>
    </Shell>
  );
}
