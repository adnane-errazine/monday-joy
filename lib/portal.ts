import { db } from "./db";
import { enrichJobs, JOB_COLUMNS, TODAY, type Job, type JobRow } from "./brevane";
import { leakChecksDue } from "./leakcheck";
import { decided } from "./office";
import { asPlan, COVERAGE, type Plan } from "./plans";
import { ticketStates, ticketStatus, type TicketStatus } from "./tickets";

// What one customer sees in their own space: their interventions, the quotes waiting for their answer,
// the invoices to pay and their machines. Everything is read from Brévane's data for that customer only.

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export type PortalQuote = { id: string; source: "export" | "app"; subject: string; sent_on: string | null; amount_ht: number; amount_ttc: number; accepted_at: string | null; job_id: string | null };
export type PortalInvoice = { id: string; invoice_date: string; due_date: string; amount_ttc: number; late: number };
export type PortalMachine = { id: string; type: string | null; brand: string | null; model: string | null; location: string | null; leak_check_due: boolean };
export type PortalVisit = { id: string; visit_date: string; type: string | null; result: string | null };

export async function customerPortal(customerId: string) {
  const [customer, contracts, machines, jobRows, quotes, drafts, invoices, visits, accepted] = await Promise.all([
    db().from("customers").select("id, name, contact, email, phone, address, postal_code, city, site").eq("id", customerId).maybeSingle(),
    db().from("contracts").select("plan, end_date").eq("customer_id", customerId).eq("status", "actif"),
    db().from("equipment").select("id, type, brand, model, location").eq("customer_id", customerId).order("type"),
    db().from("jobs").select(JOB_COLUMNS).eq("customer_id", customerId).order("planned_date", { nullsFirst: true }),
    db().from("quotes").select("id, subject, sent_on, amount_ht").eq("customer_id", customerId).eq("status", "sans_reponse").order("sent_on", { ascending: false }),
    db().from("drafts").select("id, kind, job_id, total_ht, total_ttc, lines, created_at").eq("customer_id", customerId).eq("status", "approved"),
    db().from("invoices").select("id, invoice_date, due_date, amount_ttc").eq("customer_id", customerId).is("paid_on", null).order("due_date"),
    db().from("visits").select("id, visit_date, type, result").eq("customer_id", customerId).not("visit_date", "is", null).order("visit_date", { ascending: false }).limit(3),
    decided("quote_accepted"),
  ]);
  fail(customer.error); fail(contracts.error); fail(machines.error); fail(jobRows.error); fail(quotes.error); fail(drafts.error); fail(invoices.error); fail(visits.error);
  if (!customer.data) return null;
  const c = customer.data;

  const rank: Record<Plan, number> = { Premium: 0, Confort: 1, Essentiel: 2 };
  const plan = (contracts.data ?? []).map((x) => asPlan(x.plan)).filter((p): p is Plan => !!p).sort((a, b) => rank[a] - rank[b])[0] ?? null;

  const jobs: Job[] = await enrichJobs((jobRows.data ?? []) as JobRow[]);
  const states = await ticketStates(jobs.map((j) => j.id));
  const interventions = jobs.map((job) => ({ job, status: ticketStatus(job.status, states.get(job.id)) as TicketStatus }));

  const leak = await leakChecksDue(customerId, c.site);
  const due = new Set(leak.machines.map((m) => m.id));

  const offers: PortalQuote[] = [
    ...(drafts.data ?? []).filter((d) => d.kind === "quote").map((d) => ({
      id: String(d.id), source: "app" as const, subject: (d.lines as { label: string }[] | null)?.map((l) => l.label).join(", ") || "Devis suite à intervention",
      sent_on: String(d.created_at).slice(0, 10), amount_ht: Number(d.total_ht), amount_ttc: Number(d.total_ttc), accepted_at: accepted.get(String(d.id))?.at ?? null, job_id: d.job_id as string,
    })),
    ...(quotes.data ?? []).map((q) => ({
      id: q.id as string, source: "export" as const, subject: (q.subject as string | null) ?? "Devis", sent_on: q.sent_on as string | null,
      amount_ht: Number(q.amount_ht ?? 0), amount_ttc: Math.round(Number(q.amount_ht ?? 0) * 120) / 100, accepted_at: accepted.get(q.id as string)?.at ?? null, job_id: null,
    })),
  ];

  return {
    customer: { id: c.id as string, name: c.name as string, contact: c.contact as string | null, email: c.email as string | null, phone: c.phone as string | null, site: c.site as string,
      address: [c.address, [c.postal_code, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") },
    plan, promise: plan ? COVERAGE[plan].promise : null,
    interventions,
    offers,
    invoices: [
      // Invoices approved in the app today, due in 30 days.
      ...(drafts.data ?? []).filter((d) => d.kind === "invoice").map((d) => ({ id: `F-${d.id}`, invoice_date: String(d.created_at).slice(0, 10), due_date: new Date(Date.parse(String(d.created_at)) + 30 * 86_400_000).toISOString().slice(0, 10), amount_ttc: Number(d.total_ttc), late: 0 })),
      ...(invoices.data ?? []).map((i) => ({ id: i.id as string, invoice_date: i.invoice_date as string, due_date: i.due_date as string, amount_ttc: Number(i.amount_ttc ?? 0), late: days(i.due_date as string, TODAY) })),
    ] as PortalInvoice[],
    machines: (machines.data ?? []).map((m) => ({ id: m.id as string, type: m.type, brand: m.brand, model: m.model, location: m.location, leak_check_due: due.has(m.id as string) })) as PortalMachine[],
    leakPrice: leak.price,
    visits: (visits.data ?? []) as PortalVisit[],
  };
}

// Is this quote one the customer can accept? An app quote (a number) must be approved and theirs;
// a quote from the exports must be theirs and still waiting for an answer.
export async function quoteBelongsTo(quoteId: string, customerId: string): Promise<boolean> {
  const query = /^\d+$/.test(quoteId)
    ? db().from("drafts").select("id").eq("id", Number(quoteId)).eq("customer_id", customerId).eq("kind", "quote").eq("status", "approved")
    : db().from("quotes").select("id").eq("id", quoteId).eq("customer_id", customerId).eq("status", "sans_reponse");
  const { data, error } = await query.maybeSingle();
  fail(error);
  return !!data;
}

// A request sent from the customer's space: a new intervention to plan, with what the customer says.
export async function createRequest(input: { customerId: string; equipmentId: string | null; urgent: boolean; type?: string }): Promise<string> {
  const customer = await db().from("customers").select("id, name, site").eq("id", input.customerId).maybeSingle();
  fail(customer.error);
  if (!customer.data) throw new Error("Client inconnu");
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await db().from("jobs").select("id").like("id", "DEM-2026-%").order("id", { ascending: false }).limit(1);
    fail(last.error);
    const next = Number(String(last.data?.[0]?.id ?? "DEM-2026-0000").split("-").pop()) + 1 + attempt;
    const id = `DEM-2026-${String(next).padStart(4, "0")}`;
    const inserted = await db().from("jobs").insert({
      id, planned_date: null, slot: null, site: customer.data.site, customer_id: customer.data.id, customer_name: customer.data.name,
      equipment_id: input.equipmentId, type: input.type ?? "depannage", priority: input.urgent ? "P1" : "P2", technician_id: null, status: "a_planifier", channel: "portail",
    });
    if (!inserted.error) return id;
    if (inserted.error.code !== "23505") fail(inserted.error); // 23505: that number was just taken, try the next one
  }
  throw new Error("Demande non enregistrée, réessayez.");
}
