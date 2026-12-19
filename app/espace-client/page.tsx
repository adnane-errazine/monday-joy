import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptOffer, customerLogin, requestLeakCheck, sendRequest } from "@/app/actions";
import { DEMO_CUSTOMER, customerCode } from "@/lib/access";
import { ChoiceChips } from "@/app/components/ChoiceChips";
import { PlanChip } from "@/app/components/PlanBand";
import { Shell } from "@/app/components/Shell";
import { customerPortal } from "@/lib/portal";
import { SINCE, SYMPTOMS, ticketNumber, type TicketStatus } from "@/lib/tickets";
import { trackingCode, usesDemoPin } from "@/lib/tracking";
import { JOB_TYPE, RESULT, euros, longDay, slotWords } from "@/lib/words";

export const dynamic = "force-dynamic";

// What a customer sees when they open their space: one column, in the order they need it.
// The customer signs in with the customer number (or phone) and the code received by SMS or WhatsApp.
// Demonstration: any identifier and code are accepted, and the customer travels in the address (?client=…).
// The back-office opens the same page as a preview (?client=…&apercu=1).

function Login({ id }: { id: string }) {
  const demo = usesDemoPin();
  return (
    <Shell role="client">
      <main className="mx-auto w-full max-w-[460px] px-4 py-10">
        <form action={customerLogin} className="card flex flex-col gap-4 p-6">
          <h1 className="text-[28px] font-bold leading-tight">Espace client</h1>
          <p className="text-[16px] text-ink2">Suivez vos interventions, acceptez vos devis et réglez vos factures.</p>
          <label className="flex flex-col gap-1.5">
            <span className="text-[16px] font-bold">Identifiant client ou téléphone</span>
            <input name="login" required defaultValue={id || (demo ? DEMO_CUSTOMER : "")} autoComplete="username" className="rounded-[10px] border-2 border-line bg-white p-3 text-[18px] outline-none focus:border-ink" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[16px] font-bold">Code à 4 chiffres</span>
            <input name="code" required inputMode="numeric" maxLength={4} defaultValue={demo ? customerCode(DEMO_CUSTOMER) : ""} autoComplete="one-time-code" className="rounded-[10px] border-2 border-line bg-white p-3 text-[22px] font-bold tracking-[0.3em] outline-none focus:border-ink" />
          </label>
          <button className="btn btn-primary btn-big">Se connecter</button>
          <p className="text-[15px] text-mute">Vous avez reçu votre identifiant et votre code par SMS ou WhatsApp. Pas reçu ? Appelez le service client.</p>
        </form>
      </main>
    </Shell>
  );
}

const STATUS: Record<TicketStatus, { label: string; tone: string }> = {
  a_planifier: { label: "Demande reçue", tone: "bg-[#fff1c9] text-[#5c4400]" },
  planifie: { label: "Rendez-vous fixé", tone: "bg-[#e6ebf2] text-ink" },
  attente_piece: { label: "Pièce commandée", tone: "bg-[#ffe3cf] text-[#7a3306]" },
  en_cours: { label: "Technicien sur place", tone: "bg-[#d6e8ff] text-[#0b3a7a]" },
  rapport_envoye: { label: "Intervention terminée", tone: "bg-[#d6f3e1] text-[#0e5a32]" },
  facture: { label: "Facture disponible", tone: "bg-[#d6f3e1] text-[#0e5a32]" },
};

const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[24px] font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default async function CustomerSpace({ searchParams }: { searchParams: Promise<{ client?: string; apercu?: string; id?: string; demande?: string }> }) {
  const query = await searchParams;
  if (!query.client) return <Login id={query.id ?? ""} />;
  const preview = query.apercu === "1";
  const data = await customerPortal(query.client);
  if (!data) notFound();
  const { customer, plan, promise, interventions, offers, invoices, machines, leakPrice, visits } = data;
  const firstName = customer.contact?.split(" ")[0];
  const open = interventions.filter((i) => i.status !== "facture");
  const toPay = invoices.reduce((sum, i) => sum + i.amount_ttc, 0);
  const machineName = (id: string | null) => {
    const m = machines.find((x) => x.id === id);
    return m ? [m.type, m.location].filter(Boolean).join(", ") : null;
  };

  return (
    <Shell role="client">
      {preview && (
        <p className="border-b border-line bg-[#fff1e6] px-4 py-2.5 text-center text-[15px]">
          <strong>Aperçu de l&apos;espace client</strong> de {customer.name}. <Link href="/bureau" className="font-bold underline">Retour au back-office</Link>
        </p>
      )}
      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-8 px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-col gap-1">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[34px] font-bold leading-tight">Bonjour{firstName ? ` ${firstName}` : ""}</h1>
            {!preview && <Link href="/espace-client" className="text-[15px] font-bold text-sea underline">Se déconnecter</Link>}
          </div>
          <p className="text-[18px] font-bold">{customer.name}</p>
          <p className="text-[16px] text-ink2">{customer.address}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[16px]">
            <PlanChip plan={plan} />
            {promise && <span className="text-ink2">Intervention sous {promise}</span>}
          </p>
        </header>

        {query.demande && (
          <p role="status" className="rounded-[12px] border border-[#9fd8b5] bg-[#e6f6ec] px-5 py-4 text-[17px] font-bold text-ok">
            ✓ Demande n° {ticketNumber(query.demande)} envoyée. Nous vous confirmons le rendez-vous par {customer.email ? "e-mail" : "SMS"}.
          </p>
        )}

        <details className="card group p-0" open={!query.demande && open.length === 0 ? true : undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
            <span className="text-[22px] font-bold">Demander une intervention</span>
            <span className="btn btn-primary group-open:hidden">Nouvelle demande</span>
          </summary>
          <form action={sendRequest} className="flex flex-col gap-5 border-t border-line px-5 py-5">
            <input type="hidden" name="customerId" value={customer.id} />{preview && <input type="hidden" name="apercu" value="1" />}
            <label className="flex flex-col gap-2">
              <span className="text-[18px] font-extrabold">Quel appareil ?</span>
              <select name="equipmentId" required className="min-h-12 rounded-[10px] border-2 border-line bg-white px-3 text-[17px] font-semibold outline-none focus:border-ink">
                {machines.map((m) => <option key={m.id} value={m.id}>{[m.type, m.location].filter(Boolean).join(", ")}</option>)}
              </select>
            </label>
            <fieldset className="flex flex-col gap-2"><legend className="mb-2 text-[18px] font-extrabold">Que constatez-vous ?</legend><ChoiceChips name="symptom" options={SYMPTOMS} /></fieldset>
            <label className="flex flex-col gap-2">
              <span className="text-[18px] font-extrabold">Des produits dedans ?</span>
              <input name="stock" maxLength={200} placeholder="Par exemple : viande et produits laitiers" className="rounded-[10px] border-2 border-line bg-white p-3 text-[17px] outline-none focus:border-ink" />
            </label>
            <fieldset className="flex flex-col gap-2"><legend className="mb-2 text-[18px] font-extrabold">Depuis quand ?</legend><ChoiceChips name="since" options={SINCE} /></fieldset>
            <label className="flex flex-col gap-2">
              <span className="text-[18px] font-extrabold">Autre chose à savoir ?</span>
              <textarea name="note" rows={2} maxLength={500} placeholder="Code affiché, accès, horaires…" className="rounded-[10px] border-2 border-line bg-white p-3 text-[17px] outline-none focus:border-ink" />
            </label>
            <button className="btn btn-primary btn-big">Envoyer la demande</button>
          </form>
        </details>

        <Section title="Mes interventions">
          {open.length === 0 && <p className="card px-5 py-4 text-[17px] text-ink2">Aucune intervention en cours.</p>}
          {open.map(({ job, status }) => (
            <article key={job.id} className="card flex flex-col gap-2 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] font-bold text-mute">N° {ticketNumber(job.id)}</span>
                <span className={`chip ${STATUS[status].tone}`}>{STATUS[status].label}</span>
              </div>
              <p className="text-[20px] font-extrabold leading-tight">{JOB_TYPE[job.type] ?? job.type}{machineName(job.machine?.id ?? null) ? ` · ${machineName(job.machine?.id ?? null)}` : ""}</p>
              <p className="text-[17px] text-ink2 first-letter:uppercase">
                {job.planned_date ? `${longDay(job.planned_date)}${job.slot ? `, ${slotWords(job.slot)}` : ""}` : "Nous vous appelons pour fixer le rendez-vous."}
              </p>
              {job.planned_date && <Link href={`/suivi/${job.id}?code=${trackingCode(job.id)}`} className="self-start font-bold text-sea underline">Suivre l&apos;intervention</Link>}
            </article>
          ))}
        </Section>

        <Section title="Devis">
          {offers.length === 0 && <p className="card px-5 py-4 text-[17px] text-ink2">Aucun devis en attente.</p>}
          {offers.map((offer) => (
            <article key={offer.id} className="card flex flex-col gap-3 px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-[19px] font-extrabold leading-tight">{offer.subject}</p>
                <p className="text-[22px] font-extrabold">{euros(offer.amount_ttc)} <span className="text-[15px] font-bold text-mute">TTC</span></p>
              </div>
              <p className="text-[16px] text-ink2">Devis n° {offer.id}{offer.sent_on ? `, envoyé le ${day(offer.sent_on)}` : ""} · {euros(offer.amount_ht)} HT</p>
              {offer.accepted_at ? (
                <p className="rounded-[10px] border border-[#9fd8b5] bg-[#e6f6ec] px-4 py-3 font-bold text-ok">✓ Accepté. Nous vous appelons pour fixer la date des travaux.</p>
              ) : (
                <form action={acceptOffer}>
                  <input type="hidden" name="customerId" value={customer.id} />{preview && <input type="hidden" name="apercu" value="1" />}
                  <input type="hidden" name="quoteId" value={offer.id} />
                  <button className="btn btn-primary w-full sm:w-auto">Accepter le devis</button>
                </form>
              )}
            </article>
          ))}
        </Section>

        <Section title="Factures" aside={invoices.length > 0 && <span className="text-[17px]">À régler : <strong>{euros(toPay)}</strong></span>}>
          {invoices.length === 0 && <p className="card px-5 py-4 text-[17px] text-ink2">Aucune facture à régler.</p>}
          {invoices.length > 0 && (
            <ul className="card divide-y divide-line">
              {invoices.map((invoice) => (
                <li key={invoice.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <span className="text-[17px] font-bold">Facture {invoice.id}</span>
                    <span className="text-[20px] font-extrabold">{euros(invoice.amount_ttc)}</span>
                  </div>
                  <p className="text-[16px] text-ink2">
                    Émise le {day(invoice.invoice_date)} ·{" "}
                    {invoice.late > 0 ? <span className="font-bold text-rust">échue depuis {invoice.late} jour{invoice.late > 1 ? "s" : ""}</span> : `à régler avant le ${day(invoice.due_date)}`}
                  </p>
                  <details>
                    <summary className="btn btn-soft list-none">Payer</summary>
                    <p className="soft mt-2 px-4 py-3 text-[16px]">Par virement à Brévane Froid &amp; Cuisine, avec la référence <strong>{invoice.id}</strong>.</p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {machines.some((m) => m.leak_check_due) && (
          <section className="card flex flex-col gap-3 border-[#f3c9a5] bg-[#fff8f1] px-5 py-4">
            <p className="text-[19px] font-bold">Contrôle d&apos;étanchéité obligatoire</p>
            <p className="text-[16px] leading-snug">
              {machines.filter((m) => m.leak_check_due).length === 1 ? "Une de vos machines doit être contrôlée" : `${machines.filter((m) => m.leak_check_due).length} de vos machines doivent être contrôlées`} (obligation légale de l&apos;exploitant) :{" "}
              {machines.filter((m) => m.leak_check_due).map((m) => [m.type, m.location].filter(Boolean).join(", ")).join(" · ")}.
            </p>
            <form action={requestLeakCheck} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="customerId" value={customer.id} />{preview && <input type="hidden" name="apercu" value="1" />}
              <input type="hidden" name="machines" value={machines.filter((m) => m.leak_check_due).map((m) => m.id).join(",")} />
              <button className="btn btn-primary">Demander le contrôle</button>
              <span className="text-[16px] text-ink2">{euros(leakPrice)} HT par machine, soit {euros(leakPrice * machines.filter((m) => m.leak_check_due).length)} HT</span>
            </form>
          </section>
        )}

        <Section title="Mes équipements">
          <ul className="card divide-y divide-line">
            {machines.map((m) => (
              <li key={m.id} className="flex flex-col gap-1 px-5 py-3">
                <span className="text-[17px] font-bold">{m.type ?? "Appareil"}{m.location ? `, ${m.location}` : ""}</span>
                <span className="text-[15px] text-ink2">{[m.brand, m.model].filter(Boolean).join(" ")}</span>
                {m.leak_check_due && <span className="text-[15px] font-bold text-rust">Contrôle d&apos;étanchéité obligatoire à faire ({euros(leakPrice)} HT)</span>}
              </li>
            ))}
          </ul>
        </Section>

        {visits.length > 0 && (
          <Section title="Dernières interventions">
            <ul className="card divide-y divide-line">
              {visits.map((v) => (
                <li key={v.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-[16px]">
                  <span><strong>{day(v.visit_date)}</strong> · {JOB_TYPE[v.type ?? ""] ?? v.type}</span>
                  <span className="text-ink2">{RESULT[v.result ?? ""] ?? v.result}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <p className="text-[15px] text-mute">Une question ? Appelez le service client Brévane ou répondez au dernier message reçu.</p>
      </main>
    </Shell>
  );
}
