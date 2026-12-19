import Link from "next/link";
import { approveDraft, decide, rejectDraft } from "@/app/actions";
import { Filters } from "@/app/components/Filters";
import { PlanChip } from "@/app/components/PlanBand";
import { Empty, Facts, More, PageHead, Row, RowMeta, RowTop, Split, SubTabs, listHref } from "@/app/components/Screen";
import { Shell } from "@/app/components/Shell";
import { billSentence, type BillLine } from "@/lib/billing";
import { technicianNames } from "@/lib/brevane";
import { quoteSpeed, remindersToSend, type Chance, type Reminder } from "@/lib/collections";
import { db } from "@/lib/db";
import { QUOTE_SOURCE, decided, quotesToSend, unbilledVisits, type QuoteToSend, type Unbilled } from "@/lib/office";
import { asPlan, planLabel } from "@/lib/plans";
import { draftsForOffice } from "@/lib/reports";
import { ticketNumber } from "@/lib/tickets";
import { JOB_TYPE, RESULT, SITE, count, dayAndTime, euros, longDay } from "@/lib/words";
import { MailCard, MessagePreview } from "./MessagePreview";
import { SendAccess } from "./SendAccess";
import { accessMessage, customerCode } from "@/lib/access";
import { customerPortal } from "@/lib/portal";
import { siteUrl } from "@/lib/site";
import { TicketPanel } from "@/app/components/TicketPanel";
import { TicketLine, matches } from "@/app/components/TicketLine";
import { allTickets } from "@/lib/ticketlist";
import { TICKET, TICKET_ORDER } from "@/lib/tickets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The back-office: what was prepared overnight from Brévane's own data and the technicians' reports.
// The office reads it, changes it if needed, and approves it. Four tabs, one list each.

const STATUS = { draft: "À valider", approved: "Validé", rejected: "Refusé" };
const STATUS_COLOR = { draft: "text-rust", approved: "text-ok", rejected: "text-mute" };
const PLANS: [string, string][] = [["Premium", "Premium"], ["Confort", "Confort"], ["Essentiel", "Essentiel"], ["aucun", "Sans contrat"]];
// In the order of the work: a request becomes an intervention, then a quote or an invoice, then a reminder if unpaid.
const VIEWS = ["matin", "interventions", "clients", "devis", "factures", "relances", "journal"] as const;
type View = (typeof VIEWS)[number];

type Query = { vue?: string; m?: string; d?: string; v?: string; dv?: string; c?: string; t?: string; statut?: string; etat?: string; tri?: string; retard?: string; type?: string; qui?: string; site?: string; contrat?: string; expire?: string; q?: string };
type OfficeDraft = Awaited<ReturnType<typeof draftsForOffice>>[number];

const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const pct = (part: number, whole: number) => `${Math.round((whole ? part / whole : 0) * 100)} %`;

// Every line with the contract rule that decided it: what the catalogue says, and what the customer pays.
function BillTable({ lines, ht, vat, ttc }: { lines: BillLine[]; ht: number; vat: number; ttc: number }) {
  return (
    <>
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
            {lines.map((line, index) => (
              <tr key={index} className="border-b border-line align-top">
                <td className="py-2.5 pr-3 font-bold">{line.label}{line.qty !== 1 ? ` × ${String(line.qty).replace(".", ",")}` : ""}</td>
                <td className={`py-2.5 pr-3 text-[15px] ${line.billed ? "text-ink2" : "font-bold text-sea"}`}>{line.billed ? line.reason : `Inclus. ${line.reason}`}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-ink2">{euros(line.total)}</td>
                <td className="py-2.5 text-right font-extrabold tabular-nums">{euros(line.billed ? line.total : 0)}</td>
              </tr>
            ))}
            {lines.length === 0 && <tr className="border-b border-line"><td colSpan={4} className="py-2.5 text-ink2">Aucune pièce chiffrée.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1">
        <span className="text-ink2">HT {euros(ht)}</span>
        <span className="text-ink2">TVA 20 % {euros(vat)}</span>
        <span className="text-[24px] font-extrabold">{euros(ttc)} TTC</span>
      </div>
    </>
  );
}

// Who receives a quote or an invoice once approved, and how.
async function Recipient({ customerId, what }: { customerId: string | null; what: string }) {
  const { data } = customerId ? await db().from("customers").select("name, contact, email, phone").eq("id", customerId).maybeSingle() : { data: null };
  return (
    <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-[12px] border border-line bg-[#f7f9fc] px-4 py-3 text-[15px]">
      <dt className="text-mute">Envoyé à</dt>
      <dd className="font-semibold">{[data?.contact, data?.email ?? data?.phone].filter(Boolean).join(" · ") || data?.name || "Contact à compléter"}</dd>
      <dt className="text-mute">Par</dt>
      <dd>{data?.email ? "e-mail" : data?.phone ? "SMS" : "à définir"}, et visible dans son espace client</dd>
      <dt className="text-mute">Contenu</dt>
      <dd>{what}</dd>
    </dl>
  );
}

// A draft prepared from a technician's report: the report, the lines, and the decision.
function DraftPanel({ item }: { item: OfficeDraft }) {
  const { draft, report, customer, job, technician } = item;
  const plan = asPlan(draft.plan);
  const covered = Number(draft.rule_notes?.covered_ht ?? 0);
  const isInvoice = draft.kind === "invoice";
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[15px] text-mute">{isInvoice ? "Facture" : "Devis"} n° {draft.id} · intervention {ticketNumber(draft.job_id)} · préparé{isInvoice ? "e" : ""} le {dayAndTime(draft.created_at)}</p>
          <h2 className="text-[26px] font-bold leading-tight">{customer?.name ?? "Client inconnu"}</h2>
          <p className="text-[15px] text-ink2">{job ? `${JOB_TYPE[job.type] ?? job.type}, ${longDay(job.planned_date)}, ${SITE[job.site]}` : draft.job_id}</p>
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
            {report.ai_model && <p className="mt-1">Mis en forme par l'assistant, puis confirmé par le technicien.</p>}
          </details>
        </div>
      )}

      <BillTable lines={draft.lines} ht={Number(draft.total_ht)} vat={Number(draft.vat)} ttc={Number(draft.total_ttc)} />

      <p className="soft px-4 py-3 text-base">
        <strong>Règle {planLabel(plan)}{job?.type === "revisite" ? ", visite de retour" : job?.type === "preventive" ? ", visite préventive" : ""} :</strong> {billSentence(job?.type ?? "depannage", plan)}.
        {covered > 0 && ` ${euros(covered)} HT non facturés.`}
        {!isInvoice && ` ${String(draft.rule_notes?.to_price ?? "")}.`}
      </p>

      {draft.status === "draft" && <Recipient customerId={draft.customer_id} what={`${isInvoice ? "La facture" : "Le devis"} ci-dessus, ${euros(Number(draft.total_ttc))} TTC`} />}
      {draft.status === "draft" ? (
        <div className="flex flex-wrap gap-2.5">
          <form action={approveDraft}><input type="hidden" name="id" value={draft.id} /><button className="btn btn-primary">Valider et envoyer {isInvoice ? "la facture" : "le devis"}</button></form>
          <form action={rejectDraft}><input type="hidden" name="id" value={draft.id} /><button className="btn btn-soft">Refuser</button></form>
          <CustomerView id={draft.customer_id} />
        </div>
      ) : (
        <p className={`text-lg font-extrabold ${STATUS_COLOR[draft.status]}`}>
          {draft.status === "approved" ? "Validé" : "Refusé"}{draft.decided_at ? `, le ${dayAndTime(draft.decided_at)}` : ""}.{" "}
          <Link href={`/espace-client?client=${encodeURIComponent(draft.customer_id ?? "")}&apercu=1`} className="text-base font-bold text-sea underline">Voir l&apos;espace client</Link>
        </p>
      )}
    </>
  );
}

function DraftRow({ item }: { item: OfficeDraft }) {
  const { draft, customer, technician } = item;
  return (
    <>
      <RowTop title={customer?.name ?? "Client inconnu"} right={euros(Number(draft.total_ttc))} />
      <RowMeta>
        <PlanChip plan={asPlan(draft.plan)} />
        <span>{technician ? `${technician.first_name} ${technician.last_name}` : "Technicien"}</span>
        <span className={`font-extrabold ${STATUS_COLOR[draft.status]}`}>{STATUS[draft.status]}</span>
      </RowMeta>
    </>
  );
}

// What the customer sees, opened from the back-office.
// Next to it, the access to send: link, customer number and code, by WhatsApp or SMS.
async function CustomerView({ id, open = false }: { id: string | null; open?: boolean }) {
  if (!id) return null;
  const [{ data }, base] = await Promise.all([db().from("customers").select("contact, phone").eq("id", id).maybeSingle(), siteUrl()]);
  return (
    <div className="flex w-full flex-wrap items-start gap-2.5">
      <Link href={`/espace-client?client=${encodeURIComponent(id)}&apercu=1`} className="btn btn-soft">Voir l&apos;espace client</Link>
      <SendAccess customerId={id} phone={data?.phone ?? null} text={accessMessage(base, { id, contact: data?.contact ?? null })} open={open} />
    </div>
  );
}

// To do or done: the same choice on every list, combined with the other filters.
const STATE_FILTER = (value: string | undefined, todo: string, done: string) => ({ name: "etat", label: "État", value: value ?? "", options: [["a_faire", todo], ["fait", done]] as [string, string][] });
const keepState = (etat: string | undefined, isDone: boolean) => !etat || (etat === "fait") === isDone;

function ListLabel({ children }: { children: React.ReactNode }) {
  return <p className="border-b border-line bg-[#f7f9fc] px-3 py-2 text-[14px] font-extrabold text-ink2">{children}</p>;
}

function Decision({ action, target, back, label, soft }: { action: string; target: string; back: string; label: string; soft?: boolean }) {
  return (
    <form action={decide}>
      <input type="hidden" name="action" value={action} /><input type="hidden" name="target" value={target} /><input type="hidden" name="back" value={back} />
      <button className={`btn ${soft ? "btn-soft" : "btn-primary"}`}>{label}</button>
    </form>
  );
}

// One quote asked for by a customer: the facts, then the e-mail that goes with it, to approve.
function QuotePanel({ quote }: { quote: QuoteToSend }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[15px] text-mute">Devis {quote.id} · {SITE[quote.site] ?? quote.site} · {QUOTE_SOURCE[quote.source ?? ""] ?? quote.source}</p>
          <h2 className="text-[26px] font-bold leading-tight">{quote.customer_name}</h2>
          <p className="text-[15px] text-ink2">{quote.city}</p>
        </div>
        <PlanChip plan={quote.plan} />
      </div>
      <Facts items={[
        ["Objet", quote.subject ?? "Non renseigné"],
        ["Montant HT", euros(quote.amount_ht)],
        ["Demandé le", `${day(quote.requested_on)}, ${quote.age === 0 ? "ce matin" : `il y a ${quote.age} jour${quote.age > 1 ? "s" : ""}`}`],
        ...(quote.visit_id ? [["Visite d'origine", quote.visit_id] as [string, React.ReactNode]] : []),
      ]} />
      {quote.visit_notes && <p className="soft px-4 py-3 text-base"><span className="label block">Constat du technicien</span>{quote.visit_notes}</p>}
      {quote.sent ? (
        <>
          {quote.sent.detail.text ? <MailCard channel={String(quote.sent.detail.channel ?? "e-mail")} to={(quote.sent.detail.to as string | null) ?? quote.email} subject={String(quote.sent.detail.subject ?? "")} text={String(quote.sent.detail.text)} /> : null}
          <p className="text-lg font-extrabold text-ok">Envoi validé le {dayAndTime(quote.sent.at)}.</p>
        </>
      ) : (
        <MessagePreview key={quote.id} kind="devis" id={quote.id} name={quote.customer_name} amount={quote.amount_ht} to={quote.email ?? quote.phone} approveLabel="Valider l'envoi" />
      )}
      <div><CustomerView id={quote.customer_id} /></div>
    </>
  );
}

// One finished intervention with no invoice: the bill the contract rules give, to create or not.
function UnbilledPanel({ current, tech, back }: { current: Unbilled; tech: string; back: string }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[15px] text-mute">Intervention non facturée · {current.id} · {JOB_TYPE[current.type] ?? current.type} · {SITE[current.site] ?? current.site}</p>
          <h2 className="text-[26px] font-bold leading-tight">{current.customer_name ?? "Client inconnu"}</h2>
          <p className="text-[15px] text-ink2">{[current.city, current.equipment_text].filter(Boolean).join(" · ")}</p>
        </div>
        <PlanChip plan={current.plan} />
      </div>
      <p className="rounded-[10px] border border-[#f3c9a5] bg-[#fff4ea] px-4 py-3 text-base text-[#5a2d10]">
        Intervention du {day(current.visit_date)}. <strong>{current.days_left <= 1 ? "Dernier jour pour facturer." : `Reste ${current.days_left} jours pour facturer.`}</strong> Au-delà de six semaines, elle n&apos;est plus facturable.
      </p>
      {current.notes && <p className="soft px-4 py-3 text-base"><span className="label block">Rapport de {tech}, {current.onsite_min} minutes sur place</span>{current.notes}</p>}
      <BillTable lines={current.bill.lines} ht={current.bill.total_ht} vat={current.bill.vat} ttc={current.bill.total_ttc} />
      <p className="soft px-4 py-3 text-base"><strong>Règle {planLabel(current.plan)} :</strong> {billSentence(current.type, current.plan)}.</p>
      {!current.decision && <Recipient customerId={current.customer_id} what={`La facture ci-dessus, ${euros(current.bill.total_ttc)} TTC`} />}
      {current.decision
        ? <p className="text-lg font-extrabold text-ok">{current.decision === "visit_invoiced" ? "Facture créée." : "Non facturée."}</p>
        : (
          <div className="flex flex-wrap gap-2.5">
            <Decision action="visit_invoiced" target={current.id} back={back} label="Créer et envoyer la facture" />
            <Decision action="visit_not_billed" target={current.id} back={back} label="Ne pas facturer" soft />
            <CustomerView id={current.customer_id} />
          </div>
        )}
    </>
  );
}

// One customer to remind: the overdue invoices, then the reminder, to approve.
function ReminderPanel({ current, chances }: { current: Reminder; chances: Chance[] }) {
  const chanceOf = (late: number) => chances.find((c) => late >= c.from && late <= c.to) ?? chances[chances.length - 1];
  return (
    <>
      <div>
        <p className="text-[15px] text-mute">Client {current.customer_id} · {SITE[current.site] ?? current.site}{current.city ? ` · ${current.city}` : ""}</p>
        <h2 className="text-[26px] font-bold leading-tight">{current.name}</h2>
        <p className="text-[15px] text-ink2">{[current.contact, current.email ?? current.phone].filter(Boolean).join(" · ") || "Aucun contact enregistré"}</p>
      </div>
      <Facts items={[
        ["Montant échu", `${euros(current.amount)} TTC, ${current.invoices.length} facture${current.invoices.length > 1 ? "s" : ""}`],
        ["Plus ancien retard", `${current.late} jours`],
        ["Montant recouvrable", `${euros(current.expected)} (${pct(current.expected, current.amount)})`],
        ["Relances envoyées", "Aucune"],
      ]} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-base">
          <thead>
            <tr className="border-b-2 border-ink text-left text-sm text-mute">
              <th className="py-2 pr-3 font-extrabold">Facture</th>
              <th className="py-2 pr-3 font-extrabold">Émise le</th>
              <th className="py-2 pr-3 font-extrabold">Échéance</th>
              <th className="py-2 pr-3 text-right font-extrabold">Retard</th>
              <th className="py-2 pr-3 text-right font-extrabold">Taux de paiement</th>
              <th className="py-2 text-right font-extrabold">TTC</th>
            </tr>
          </thead>
          <tbody>
            {current.invoices.map((i) => (
              <tr key={i.id} className="border-b border-line">
                <td className="py-2 pr-3 font-bold">{i.id}</td>
                <td className="py-2 pr-3">{day(i.invoice_date)}</td>
                <td className="py-2 pr-3">{day(i.due_date)}</td>
                <td className={`py-2 pr-3 text-right tabular-nums ${i.late > 90 ? "font-bold text-rust" : ""}`}>{i.late} j</td>
                <td className="py-2 pr-3 text-right tabular-nums">{pct(chanceOf(i.late).paid, chanceOf(i.late).invoices)}</td>
                <td className="py-2 text-right font-extrabold tabular-nums">{euros(i.amount_ttc)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {current.approved ? (
        <>
          {current.approved.text && <MailCard channel={current.approved.channel} to={current.email ?? current.phone} subject={current.approved.subject} text={current.approved.text} />}
          <p className="text-lg font-extrabold text-ok">Relance validée le {dayAndTime(current.approved.at)}.</p>
        </>
      ) : (
        <MessagePreview key={current.customer_id} kind="relance" id={current.customer_id} name={current.name} amount={current.amount} to={current.email ?? current.phone} approveLabel="Valider la relance" />
      )}
      <div><CustomerView id={current.customer_id} /></div>
    </>
  );
}

// What each line of the journal means, in the office's words.
const ACTION: Record<string, string> = {
  report_sent: "Rapport d'intervention envoyé",
  draft_approved: "Brouillon validé",
  draft_rejected: "Brouillon refusé",
  visit_invoiced: "Facture créée pour une visite",
  visit_not_billed: "Visite laissée sans facture",
  quote_sent: "Envoi du devis validé",
  quote_accepted: "Devis accepté",
  request_created: "Demande d'intervention",
  collection_approved: "Relance validée",
  details_added: "Précisions sur la panne ajoutées",
  leak_check_accepted: "Contrôle d'étanchéité accepté",
  access_sent: "Accès client envoyé",
};

type LogRow = { id: number; at: string; actor: string; action: string; target: string; detail: Record<string, unknown> | null };

export default async function OfficePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const view: View = VIEWS.includes(query.vue as View) ? (query.vue as View) : "matin";
  const [drafts, quotes, unbilled, names, reminders, speed] = await Promise.all([draftsForOffice(), quotesToSend(), unbilledVisits(), technicianNames(), remindersToSend(), quoteSpeed()]);
  const waitingFirst = (a: OfficeDraft, b: OfficeDraft) => Number(b.draft.status === "draft") - Number(a.draft.status === "draft");
  const invoices = drafts.filter((i) => i.draft.kind === "invoice").sort(waitingFirst);
  const quoteDrafts = drafts.filter((i) => i.draft.kind === "quote").sort(waitingFirst);
  const text = (query.q ?? "").trim().toLowerCase();
  const fits = (row: { site: string; plan: string | null; customer_name: string | null }) =>
    (!query.site || row.site === query.site) && (!query.contrat || (row.plan ?? "aucun") === query.contrat) && (!text || (row.customer_name ?? "").toLowerCase().includes(text));

  const tabs = [
    { href: "/bureau", label: "À valider", count: quoteDrafts.filter((i) => i.draft.status === "draft").length + invoices.filter((i) => i.draft.status === "draft").length + quotes.filter((q) => !q.sent && q.age <= 2).length + unbilled.filter((u) => !u.decision && u.days_left <= 7).length, on: view === "matin" },
    { href: "/bureau?vue=interventions", label: "Interventions", on: view === "interventions" },
    { href: "/bureau?vue=clients", label: "Clients", on: view === "clients" },
    { href: "/bureau?vue=devis", label: "Devis", count: quoteDrafts.filter((i) => i.draft.status === "draft").length + quotes.filter((q) => !q.sent).length, on: view === "devis" },
    { href: "/bureau?vue=factures", label: "Factures", count: invoices.filter((i) => i.draft.status === "draft").length + unbilled.filter((u) => !u.decision).length, on: view === "factures" },
    { href: "/bureau?vue=relances", label: "Relances", count: reminders.list.filter((r) => !r.approved).length, on: view === "relances" },
    { href: "/bureau?vue=journal", label: "Historique", on: view === "journal" },
  ];
  const filters = { vue: view === "matin" ? undefined : view, tri: query.tri, site: query.site, contrat: query.contrat, expire: query.expire, etat: query.etat, retard: query.retard, type: query.type, qui: query.qui, q: query.q };
  const siteFilter = { name: "site", label: "Agence", value: query.site ?? "", options: Object.entries(SITE) };
  const sortFilter = (options: [string, string][]) => ({ name: "tri", label: "Trier par", value: query.tri && options.some(([v]) => v === query.tri) ? query.tri : options[0][0], options, any: null });

  let body: React.ReactNode;

  if (view === "matin") {
    // Sophie's 8:00 list: everything prepared since yesterday that waits for her, most urgent first.
    // Left, the list; right, exactly what will go out, to whom, and the button to approve it.
    const quoteToday = quoteDrafts.filter((i) => i.draft.status === "draft");
    const invoiceToday = invoices.filter((i) => i.draft.status === "draft");
    const fresh = quotes.filter((q) => !q.sent && q.age <= 2).sort((a, b) => b.amount_ht - a.amount_ht);
    const dueSoon = unbilled.filter((u) => !u.decision && u.days_left <= 7);
    const monday = reminders.list.filter((r) => !r.approved);
    const techName = (u: Unbilled) => (u.technician_id ? names.get(u.technician_id) : null) ?? u.technician_raw ?? "Technicien inconnu";
    type Item = { key: string; title: string; meta: string; amount: string; alert?: boolean };
    const groups: { title: string; all: string; total: number; items: Item[] }[] = [
      { title: "Devis préparés depuis les rapports", all: "/bureau?vue=devis", total: quoteToday.length,
        items: quoteToday.map((i) => ({ key: `dq:${i.draft.id}`, title: i.customer?.name ?? "Client inconnu", meta: `Rapport de ${i.technician?.first_name ?? "technicien"}`, amount: euros(Number(i.draft.total_ttc)) })) },
      { title: "Factures préparées depuis les rapports", all: "/bureau?vue=factures", total: invoiceToday.length,
        items: invoiceToday.map((i) => ({ key: `di:${i.draft.id}`, title: i.customer?.name ?? "Client inconnu", meta: `Rapport de ${i.technician?.first_name ?? "technicien"}`, amount: euros(Number(i.draft.total_ttc)) })) },
      { title: "Devis à envoyer dans les 2 jours", all: "/bureau?vue=devis", total: fresh.length,
        items: fresh.map((q) => ({ key: `q:${q.id}`, title: q.customer_name, meta: `${q.subject ?? "Devis"} · ${q.age === 0 ? "demandé ce matin" : `demandé il y a ${q.age} j`}`, amount: `${euros(q.amount_ht)} HT` })) },
      { title: "Interventions à facturer cette semaine", all: "/bureau?vue=factures&expire=7", total: dueSoon.length,
        items: dueSoon.slice(0, 8).map((u) => ({ key: `u:${u.id}`, title: u.customer_name ?? "Client inconnu", meta: u.days_left <= 1 ? "dernier jour" : `reste ${u.days_left} jours`, amount: euros(u.bill.total_ttc), alert: u.days_left <= 3 })) },
      { title: "Relances du lundi", all: "/bureau?vue=relances", total: monday.length,
        items: monday.slice(0, 8).map((r) => ({ key: `r:${r.customer_id}`, title: r.name, meta: `${r.invoices.length} facture${r.invoices.length > 1 ? "s" : ""} · retard ${r.late} j`, amount: euros(r.amount), alert: r.late > 90 })) },
    ];
    const keys = groups.flatMap((g) => g.items.map((i) => i.key));
    const selected = query.m ?? keys[0] ?? "";
    const [kind, ...rest] = selected.split(":");
    const id = rest.join(":");
    let panel: React.ReactNode = <Empty>Rien en attente ce matin.</Empty>;
    if (kind === "dq" || kind === "di") {
      const item = drafts.find((i) => String(i.draft.id) === id);
      if (item) panel = <DraftPanel item={item} />;
    } else if (kind === "q") {
      const quote = quotes.find((q) => q.id === id);
      if (quote) panel = <QuotePanel quote={quote} />;
    } else if (kind === "u") {
      const u = unbilled.find((x) => x.id === id);
      if (u) panel = <UnbilledPanel current={u} tech={techName(u)} back={`/bureau?m=${encodeURIComponent(selected)}`} />;
    } else if (kind === "r") {
      const r = reminders.list.find((x) => x.customer_id === id);
      if (r) panel = <ReminderPanel current={r} chances={reminders.chances} />;
    }
    body = (
      <>
        <div className="mt-5 max-w-[900px]">
          <h2 className="text-[26px] font-bold">À valider ce matin</h2>
          <p className="mt-1 text-[17px] text-ink2">Ouvrez une ligne : vous voyez ce qui part, à qui, et vous validez. Rien ne part sans votre accord, chaque décision est notée dans l&apos;historique.</p>
        </div>
        <Split list={<>
          {groups.map((group) => (
            <div key={group.title}>
              <p className="flex items-baseline justify-between gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2 text-[14px] font-extrabold text-ink2">
                <span>{group.title} <span className="font-semibold text-mute">{count(group.total)}</span></span>
                <Link href={group.all} className="shrink-0 font-bold text-sea underline">Tout voir</Link>
              </p>
              {group.items.map((item) => (
                <Row key={item.key} href={`/bureau?m=${encodeURIComponent(item.key)}`} current={item.key === selected}>
                  <RowTop title={item.title} right={item.amount} />
                  <RowMeta><span className={item.alert ? "font-bold text-rust" : ""}>{item.meta}</span></RowMeta>
                </Row>
              ))}
              {group.items.length === 0 && <p className="border-b border-line px-3 py-2.5 text-[15px] text-mute">Rien en attente.</p>}
            </div>
          ))}
        </>}>
          {panel}
        </Split>
      </>
    );
  } else if (view === "devis") {
    // To send first. Among them, the requests still inside the 2-day window, then the biggest amounts.
    const listed = quotes
      .filter((q) => fits(q) && keepState(query.etat, !!q.sent))
      .sort((a, b) => Number(!!a.sent) - Number(!!b.sent) || (
        query.tri === "montant" ? b.amount_ht - a.amount_ht
        : query.tri === "date" ? b.requested_on.localeCompare(a.requested_on)
        : Number(a.age > 2) - Number(b.age > 2) || b.amount_ht - a.amount_ht));
    const shownDrafts = quoteDrafts.filter((i) => keepState(query.etat, i.draft.status !== "draft") && (!query.site || i.job?.site === query.site));
    const draft = shownDrafts.find((i) => String(i.draft.id) === query.d) ?? (query.dv ? undefined : shownDrafts.find((i) => i.draft.status === "draft"));
    const quote: QuoteToSend | undefined = draft ? undefined : listed.find((q) => q.id === query.dv) ?? listed[0];
    body = (
      <>
        <p className="mt-4 max-w-[900px] text-[17px] leading-snug">
          Taux d&apos;acceptation : <strong>{pct(speed.fast.won, speed.fast.sent)}</strong> pour un devis envoyé sous 2 jours, <strong>{pct(speed.slow.won, speed.slow.sent)}</strong> au-delà.
          <span className="text-ink2"> Délai médian d&apos;envoi : {speed.medianDays} jours ({count(speed.fast.sent + speed.slow.sent)} devis).</span>
        </p>
        <Filters action="/bureau" keep={{ vue: "devis" }} search={{ value: query.q ?? "", placeholder: "Client" }} filters={[
          STATE_FILTER(query.etat, "À envoyer", "Envoyés"), siteFilter, { name: "contrat", label: "Contrat", value: query.contrat ?? "", options: PLANS },
          sortFilter([["priorite", "Priorité (délai de 2 jours, puis montant)"], ["montant", "Montant"], ["date", "Demande la plus récente"]]),
        ]} />
        <Split list={<>
          {shownDrafts.some((i) => i.draft.status === "draft") && <ListLabel>Issus des rapports d&apos;intervention</ListLabel>}
          {shownDrafts.filter((i) => i.draft.status === "draft").map((item) => <Row key={`d${item.draft.id}`} href={listHref("/bureau", { ...filters, d: String(item.draft.id) })} current={item === draft}><DraftRow item={item} /></Row>)}
          <ListLabel>Demandés par les clients : {count(listed.filter((q) => !q.sent).length)} à envoyer · {euros(listed.filter((q) => !q.sent).reduce((sum, q) => sum + q.amount_ht, 0))} HT</ListLabel>
          {listed.map((q) => (
            <Row key={q.id} href={listHref("/bureau", { ...filters, dv: q.id })} current={q === quote}>
              <RowTop title={q.customer_name} right={`${euros(q.amount_ht)} HT`} />
              <RowMeta>
                <PlanChip plan={q.plan} />
                <span>{q.subject}</span>
                {q.sent ? <span className="font-extrabold text-ok">Envoyé</span> : <span className={q.age > 2 ? "font-bold text-rust" : "font-bold text-ok"}>{q.age === 0 ? "demandé ce matin" : `demandé il y a ${q.age} j`}</span>}
              </RowMeta>
            </Row>
          ))}
          {shownDrafts.some((i) => i.draft.status !== "draft") && <ListLabel>Déjà traités</ListLabel>}
          {shownDrafts.filter((i) => i.draft.status !== "draft").map((item) => <Row key={`d${item.draft.id}`} href={listHref("/bureau", { ...filters, d: String(item.draft.id) })} current={item === draft}><DraftRow item={item} /></Row>)}
          {shownDrafts.length + listed.length === 0 && <Empty>Aucun devis pour ces filtres.</Empty>}
        </>}>
          {draft ? <DraftPanel item={draft} /> : quote ? (
            <QuotePanel quote={quote} />
          ) : <Empty>Rien de sélectionné.</Empty>}
        </Split>
      </>
    );
  } else if (view === "factures") {
    const limit = Number(query.expire) || 0;
    // To do first; among them, the closest billing deadline first (the list comes sorted that way).
    const listed = unbilled.filter((u) => fits(u) && (!limit || u.days_left <= limit) && keepState(query.etat, !!u.decision))
      .sort((a, b) => Number(!!a.decision) - Number(!!b.decision) || (query.tri === "montant" ? b.bill.total_ht - a.bill.total_ht : a.days_left - b.days_left || b.bill.total_ht - a.bill.total_ht));
    const shownInvoices = invoices.filter((i) => keepState(query.etat, i.draft.status !== "draft") && (!query.site || i.job?.site === query.site));
    const shown = listed.slice(0, 120);
    const draft = query.v ? undefined : shownInvoices.find((i) => String(i.draft.id) === query.d) ?? shownInvoices.find((i) => i.draft.status === "draft");
    const current: Unbilled | undefined = draft ? undefined : shown.find((u) => u.id === query.v) ?? shown[0];
    const back = listHref("/bureau", { ...filters, v: current?.id });
    const who = (u: Unbilled) => (u.technician_id ? names.get(u.technician_id) : null) ?? u.technician_raw ?? "Technicien inconnu";
    const left = (u: Unbilled) => (u.days_left <= 1 ? "dernier jour" : `reste ${u.days_left} j`);
    body = (
      <>
        <Filters action="/bureau" keep={{ vue: "factures" }} search={{ value: query.q ?? "", placeholder: "Client" }} filters={[
          STATE_FILTER(query.etat, "À traiter", "Traitées"),
          siteFilter,
          { name: "contrat", label: "Contrat", value: query.contrat ?? "", options: PLANS },
          { name: "expire", label: "Délai restant", value: query.expire ?? "", options: [["7", "7 jours ou moins"], ["14", "14 jours ou moins"]] },
          sortFilter([["echeance", "Délai pour facturer"], ["montant", "Montant"]]),
        ]} />
        <Split list={<>
          <ListLabel>Issues des rapports d&apos;intervention</ListLabel>
          {shownInvoices.filter((i) => i.draft.status === "draft").map((item) => <Row key={item.draft.id} href={listHref("/bureau", { ...filters, d: String(item.draft.id) })} current={item === draft}><DraftRow item={item} /></Row>)}
          {!shownInvoices.some((i) => i.draft.status === "draft") && <Empty>Aucune facture en attente.</Empty>}
          <ListLabel>Interventions terminées non facturées : {count(listed.length)} · {euros(listed.reduce((sum, u) => sum + u.bill.total_ht, 0))} HT</ListLabel>
          {shown.map((u) => (
            <Row key={u.id} href={listHref("/bureau", { ...filters, v: u.id })} current={u === current}>
              <RowTop title={u.customer_name ?? "Client inconnu"} right={euros(u.bill.total_ttc)} />
              <RowMeta>
                <PlanChip plan={u.plan} />
                <span>{who(u)}</span>
                <span className="text-mute">{day(u.visit_date)}</span>
                {u.decision ? <span className="font-extrabold text-ok">{u.decision === "visit_invoiced" ? "Facture créée" : "Non facturée"}</span> : <span className={u.days_left <= 7 ? "font-bold text-rust" : "text-mute"}>{left(u)}</span>}
              </RowMeta>
            </Row>
          ))}
          <More shown={shown.length} total={listed.length} />
          {shownInvoices.some((i) => i.draft.status !== "draft") && <ListLabel>Déjà traitées</ListLabel>}
          {shownInvoices.filter((i) => i.draft.status !== "draft").map((item) => <Row key={item.draft.id} href={listHref("/bureau", { ...filters, d: String(item.draft.id) })} current={item === draft}><DraftRow item={item} /></Row>)}
        </>}>
          {draft ? <DraftPanel item={draft} /> : current ? (
            <UnbilledPanel current={current} tech={who(current)} back={back} />
          ) : <Empty>Rien de sélectionné.</Empty>}
        </Split>
      </>
    );
  } else if (view === "relances") {
    const band = reminders.chances.find((c) => String(c.from) === query.retard);
    const listed = reminders.list.filter((r) => (!query.site || r.site === query.site) && (!text || r.name.toLowerCase().includes(text))
      && keepState(query.etat, !!r.approved) && (!band || (r.late >= band.from && r.late <= band.to)))
      .sort((a, b) => Number(!!a.approved) - Number(!!b.approved) || (query.tri === "montant" ? b.amount - a.amount : query.tri === "retard" ? b.late - a.late : b.expected - a.expected));
    const shown = listed.slice(0, 120);
    const current: Reminder | undefined = shown.find((r) => r.customer_id === query.c) ?? listed.find((r) => r.customer_id === query.c) ?? shown[0];
    body = (
      <>
        <p className="mt-4 max-w-[900px] text-[17px] leading-snug">
          <strong>{count(reminders.invoices)} factures échues sans aucune relance · {euros(reminders.amount)} TTC · {count(reminders.list.length)} clients</strong>
          {reminders.orphans ? <span className="text-ink2"> ({reminders.orphans} sans client identifié)</span> : null}
          <span className="mt-1 block text-ink2">
            Taux de paiement constaté selon le retard :{" "}
            {reminders.chances.map((c, i) => <span key={c.from}>{i ? " · " : ""}{c.to > 9999 ? `plus de ${c.from - 1} j` : `${c.from} à ${c.to} j`} <strong className="text-ink">{pct(c.paid, c.invoices)}</strong></span>)}.
            {" "}Les relances à faire d&apos;abord.
          </span>
        </p>
        <Filters action="/bureau" keep={{ vue: "relances" }} search={{ value: query.q ?? "", placeholder: "Client" }} filters={[
          STATE_FILTER(query.etat, "À relancer", "Validées"),
          siteFilter,
          { name: "retard", label: "Retard", value: query.retard ?? "", options: reminders.chances.map((c) => [String(c.from), c.to > 9999 ? `Plus de ${c.from - 1} jours` : `${c.from} à ${c.to} jours`] as [string, string]) },
          sortFilter([["recouvrable", "Montant recouvrable"], ["montant", "Montant dû"], ["retard", "Retard"]]),
        ]} />
        <Split list={<>
          {shown.map((r, index) => (
            <Row key={r.customer_id} href={listHref("/bureau", { ...filters, c: r.customer_id })} current={r === current}>
              <RowTop number={`${index + 1}.`} title={r.name} right={euros(r.amount)} />
              <RowMeta>
                <span>{r.invoices.length} facture{r.invoices.length > 1 ? "s" : ""}</span>
                <span className={r.late > 90 ? "font-bold text-rust" : ""}>retard {r.late} j</span>
                <span>recouvrable à {pct(r.expected, r.amount)}</span>
                {r.approved && <span className="font-extrabold text-ok">Validée</span>}
              </RowMeta>
            </Row>
          ))}
          {shown.length === 0 && <Empty>Aucune facture échue pour ces filtres.</Empty>}
          <More shown={shown.length} total={listed.length} />
        </>}>
          {current ? (
            <ReminderPanel current={current} chances={reminders.chances} />
          ) : <Empty>Rien de sélectionné.</Empty>}
        </Split>
      </>
    );
  } else if (view === "clients") {
    // Look up any customer: what they have open with Brévane, and their access to send.
    const search = (query.q ?? "").trim().replace(/[,()%]/g, " ").trim();
    let found: { id: string; name: string; city: string | null; site: string; phone: string | null }[] = [];
    if (search) {
      const { data, error } = await db().from("customers").select("id, name, city, site, phone").or(`name.ilike.%${search}%,id.ilike.%${search}%,phone.ilike.%${search}%`).order("name").limit(60);
      if (error) throw new Error(error.message);
      found = data ?? [];
    } else {
      // Without a search: the customers with a visit this week, newest requests first.
      const { data: jobs, error } = await db().from("jobs").select("customer_id, planned_date").order("planned_date", { nullsFirst: true });
      if (error) throw new Error(error.message);
      const ids = [...new Set((jobs ?? []).map((j) => j.customer_id as string))];
      const { data, error: e2 } = await db().from("customers").select("id, name, city, site, phone").in("id", ids);
      if (e2) throw new Error(e2.message);
      const rank = new Map(ids.map((id, i) => [id, i]));
      found = (data ?? []).sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
    }
    const listed = found.filter((c) => !query.site || c.site === query.site);
    const selectedId = query.c ?? listed[0]?.id;
    const [portal, accesses] = await Promise.all([selectedId ? customerPortal(selectedId) : null, decided("access_sent")]);
    body = (
      <>
        <Filters action="/bureau" keep={{ vue: "clients" }} search={{ value: query.q ?? "", placeholder: "Nom, n° client ou téléphone" }} filters={[siteFilter]} />
        <Split list={<>
          <ListLabel>{search ? `Résultats : ${count(listed.length)}` : `Clients avec une intervention cette semaine : ${count(listed.length)}`}</ListLabel>
          {listed.map((c) => (
            <Row key={c.id} href={listHref("/bureau", { vue: "clients", q: query.q, site: query.site, c: c.id })} current={c.id === selectedId}>
              <RowTop title={c.name} />
              <RowMeta><span>{c.id}</span><span>{c.city}</span>{accesses.has(c.id) && <span className="font-bold text-ok">Accès envoyé</span>}</RowMeta>
            </Row>
          ))}
          {listed.length === 0 && <Empty>Aucun client trouvé.</Empty>}
        </>}>
          {portal ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[15px] text-mute">Client {portal.customer.id} · {SITE[portal.customer.site] ?? portal.customer.site}</p>
                  <h2 className="text-[26px] font-bold leading-tight">{portal.customer.name}</h2>
                  <p className="text-[15px] text-ink2">{portal.customer.address}</p>
                </div>
                <PlanChip plan={portal.plan} />
              </div>
              <Facts items={[
                ["Contact", portal.customer.contact ?? "Non renseigné"],
                ["Téléphone", portal.customer.phone ?? "Non renseigné"],
                ["E-mail", portal.customer.email ?? "Non renseigné"],
                ["Interventions en cours", count(portal.interventions.filter((i) => i.status !== "facture").length)],
                ["Devis en attente", `${count(portal.offers.filter((o) => !o.accepted_at).length)} · ${euros(portal.offers.filter((o) => !o.accepted_at).reduce((sum, o) => sum + o.amount_ttc, 0))} TTC`],
                ["À régler", `${euros(portal.invoices.reduce((sum, i) => sum + i.amount_ttc, 0))} TTC · ${count(portal.invoices.filter((i) => i.late > 0).length)} en retard`],
              ]} />
              <div className="flex flex-col gap-2.5 rounded-[12px] border border-line p-4">
                <p className="text-[19px] font-bold">Accès à l&apos;espace client</p>
                <Facts items={[
                  ["Identifiant", portal.customer.id],
                  ["Code", customerCode(portal.customer.id)],
                  ["Dernier envoi", accesses.get(portal.customer.id) ? `${dayAndTime(accesses.get(portal.customer.id)!.at)}, par ${accesses.get(portal.customer.id)!.detail.channel === "whatsapp" ? "WhatsApp" : accesses.get(portal.customer.id)!.detail.channel === "sms" ? "SMS" : "copie"}` : "Jamais envoyé"],
                ]} />
                <CustomerView id={portal.customer.id} open />
              </div>
            </>
          ) : <Empty>Cherchez un client par son nom, son numéro ou son téléphone.</Empty>}
        </Split>
      </>
    );
  } else if (view === "interventions") {
    const all = await allTickets();
    // What needs someone first: new requests to plan (urgent first), then visits under way, waiting for a part, planned, done.
    const RANK: Record<string, number> = { a_planifier: 0, en_cours: 1, attente_piece: 2, planifie: 3, rapport_envoye: 4, facture: 5 };
    const when = (row: (typeof all)[number]) => `${row.job.planned_date ?? ""} ${row.job.slot ?? ""}`;
    const rows = all.filter((row) => matches(row, query) && (!query.retard || (query.retard === "urgent") === (row.job.priority === "P1")))
      .sort((a, b) => query.tri === "date"
        ? when(a).localeCompare(when(b))
        : RANK[a.status] - RANK[b.status] || Number(b.job.priority === "P1") - Number(a.job.priority === "P1") || when(a).localeCompare(when(b)));
    const shown = rows.slice(0, 120);
    const current = shown.find((row) => row.job.id === query.t) ?? rows.find((row) => row.job.id === query.t) ?? shown[0];
    const keep = { vue: "interventions", statut: query.statut, site: query.site, retard: query.retard, tri: query.tri, q: query.q };
    body = (
      <>
        <Filters action="/bureau" keep={{ vue: "interventions" }} search={{ value: query.q ?? "", placeholder: "Client ou n° d'intervention" }} filters={[
          { name: "statut", label: "Statut", value: query.statut ?? "", options: TICKET_ORDER.filter((s) => all.some((r) => r.status === s)).map((s) => [s, TICKET[s].label]) },
          { name: "retard", label: "Urgence", value: query.retard ?? "", any: "Toutes", options: [["urgent", "Urgentes"], ["normal", "Non urgentes"]] },
          siteFilter,
          sortFilter([["priorite", "Priorité"], ["date", "Date de passage"]]),
        ]} />
        <Split list={<>
          {shown.map((row) => <Row key={row.job.id} href={listHref("/bureau", { ...keep, t: row.job.id })} current={row === current}><TicketLine row={row} /></Row>)}
          {shown.length === 0 && <Empty>Aucune intervention pour ces filtres.</Empty>}
          <More shown={shown.length} total={rows.length} />
        </>}>
          {current ? (
            <TicketPanel row={current}>
              <CustomerView id={current.job.customer?.id ?? null} />
            </TicketPanel>
          ) : <Empty>Rien de sélectionné.</Empty>}
        </Split>
      </>
    );
  } else {
    const GROUPS: Record<string, string[]> = {
      devis: ["quote_sent", "quote_accepted", "draft_approved", "draft_rejected"],
      factures: ["visit_invoiced", "visit_not_billed", "draft_approved", "draft_rejected"],
      relances: ["collection_approved"],
      interventions: ["report_sent", "details_added", "leak_check_accepted", "request_created"],
      clients: ["access_sent", "request_created", "quote_accepted"],
    };
    let log = db().from("action_log").select("id, at, actor, action, target, detail").order("at", { ascending: false }).limit(200);
    if (query.type && GROUPS[query.type]) log = log.in("action", GROUPS[query.type]);
    if (query.qui === "bureau" || query.qui === "client") log = log.eq("actor", query.qui);
    if (query.qui === "technicien") log = log.not("actor", "in", "(bureau,client)");
    const { data, error } = await log;
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as LogRow[];
    const who = (actor: string) => (actor === "bureau" ? "Back-office" : actor === "client" ? "Client" : names.get(actor) ?? actor);
    const what = (row: LogRow) => {
      const detail = row.detail ?? {};
      if (row.action === "collection_approved") return `${detail.customer ?? row.target.replace("relance:", "")}, ${euros(Number(detail.amount ?? detail.amount_ttc ?? 0))} TTC${detail.edited ? ", message modifié" : ""}`;
      if (row.action === "quote_sent" && detail.customer) return `Devis ${row.target}, ${detail.customer}${detail.edited ? ", message modifié" : ""}`;
      if (row.action.startsWith("draft_")) return `Brouillon n° ${row.target}`;
      if (row.action === "quote_accepted") return `Devis n° ${row.target}`;
      if (row.action === "access_sent") return `${row.target}, par ${detail.channel === "whatsapp" ? "WhatsApp" : detail.channel === "sms" ? "SMS" : "copie du message"}`;
      if (row.action === "report_sent" || row.action === "details_added" || row.action === "leak_check_accepted" || row.action === "request_created") return `Intervention ${ticketNumber(row.target)}${row.action === "leak_check_accepted" ? `, ${euros(Number(detail.amount_ht ?? 0))} HT` : ""}`;
      return row.target;
    };
    body = (
      <>
      <Filters action="/bureau" keep={{ vue: "journal" }} filters={[
        { name: "type", label: "Type", value: query.type ?? "", options: [["devis", "Devis"], ["factures", "Factures"], ["relances", "Relances"], ["interventions", "Interventions"], ["clients", "Clients"]] },
        { name: "qui", label: "Par", value: query.qui ?? "", options: [["bureau", "Back-office"], ["technicien", "Technicien"], ["client", "Client"]] },
      ]} />
      <section className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-base">
          <thead>
            <tr className="border-b-2 border-ink text-left text-sm text-mute">
              <th className="px-4 py-2.5 font-extrabold">Quand</th>
              <th className="px-4 py-2.5 font-extrabold">Qui</th>
              <th className="px-4 py-2.5 font-extrabold">Quoi</th>
              <th className="px-4 py-2.5 font-extrabold">Sur</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-line align-top">
                <td className="whitespace-nowrap px-4 py-2.5 text-ink2">{dayAndTime(row.at)}</td>
                <td className="px-4 py-2.5 font-bold">{who(row.actor)}</td>
                <td className="px-4 py-2.5">{ACTION[row.action] ?? row.action}</td>
                <td className="px-4 py-2.5 text-ink2">{what(row)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={4}><Empty>Rien pour l&apos;instant.</Empty></td></tr>}
          </tbody>
        </table>
      </section>
      </>
    );
  }

  return (
    <Shell role="bureau">
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-8">
        <PageHead title="Back-office" />
        <SubTabs tabs={tabs} />
        {body}
      </main>
    </Shell>
  );
}
