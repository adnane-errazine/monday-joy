import { db } from "./db";
import { buildBill, type Bill, type PricedPart } from "./billing";
import { TODAY } from "./brevane";
import { asPlan, type Plan } from "./plans";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// Supabase returns at most 1,000 rows per request: a whole list is read page by page.
export async function everyRow<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from(table).select(columns).order(orderBy).range(from, from + 999);
    fail(error);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

// What the office already decided in the app, by kind of decision. The exports are never rewritten:
// a decision is one line in the journal, and the lists read it back.
export type OfficeAction = "visit_invoiced" | "visit_not_billed" | "quote_sent" | "collection_approved" | "quote_accepted" | "leak_check_accepted" | "request_created" | "access_sent";
export const OFFICE_ACTIONS: OfficeAction[] = ["visit_invoiced", "visit_not_billed", "quote_sent"];

export type Decision = { action: string; at: string; detail: Record<string, unknown> };

export async function decided(...actions: OfficeAction[]): Promise<Map<string, Decision>> {
  const { data, error } = await db().from("action_log").select("target, action, at, detail").in("action", actions).order("at");
  fail(error);
  return new Map((data ?? []).map((e) => [e.target as string, { action: e.action as string, at: e.at as string, detail: (e.detail ?? {}) as Record<string, unknown> }]));
}

export async function recordDecision(action: OfficeAction, target: string, detail: Record<string, unknown> = {}, actor = "bureau") {
  fail((await db().from("action_log").insert({ actor, action, target, detail })).error);
}

export function daysSince(isoDay: string): number {
  return Math.round((Date.parse(TODAY) - Date.parse(isoDay)) / 86_400_000);
}

// ---------- Work done and not invoiced ----------

type UnbilledRow = {
  id: string; site: string; customer_id: string | null; customer_name: string | null; city: string | null; type: string; visit_date: string;
  onsite_min: number; technician_id: string | null; technician_raw: string | null; notes: string | null; equipment_text: string | null;
  plan: string | null; days_left: number; parts: { ref: string; label: string; qty: number | null; sell_price: number }[];
};
export type Unbilled = Omit<UnbilledRow, "plan" | "parts"> & { plan: Plan | null; bill: Bill; decision: string | null };

// Finished visits of the last six weeks without an invoice, with the bill the contract rules give.
// Visits that bill nothing (everything covered by the contract) are left out.
export async function unbilledVisits(): Promise<Unbilled[]> {
  const [rows, done] = await Promise.all([everyRow<UnbilledRow>("unbilled_visits", "*", "id"), decided("visit_invoiced", "visit_not_billed")]);
  return rows
    .map(({ parts, ...row }) => {
      const plan = asPlan(row.plan);
      const priced: PricedPart[] = parts.map((p) => ({ ref: p.ref, label: p.label, qty: Number(p.qty) || 1, sell_price: Number(p.sell_price) }));
      return { ...row, plan, bill: buildBill({ site: row.site, jobType: row.type, plan, labourMinutes: row.onsite_min, parts: priced }), decision: done.get(row.id)?.action ?? null };
    })
    .filter((row) => row.bill.total_ht > 0)
    .sort((a, b) => a.days_left - b.days_left || b.bill.total_ht - a.bill.total_ht);
}

// ---------- Quotes asked for and not sent ----------

export type QuoteToSend = {
  id: string; site: string; customer_id: string | null; customer_name: string; city: string | null; plan: Plan | null;
  requested_on: string; age: number; source: string | null; subject: string | null; amount_ht: number; visit_id: string | null; visit_notes: string | null;
  email: string | null; phone: string | null; contact: string | null; sent: Decision | null;
};

export const QUOTE_SOURCE: Record<string, string> = { entrant: "Demande du client", commercial: "Commercial", prospection: "Prospection", intervention: "Demande d'un technicien" };

export async function quotesToSend(): Promise<QuoteToSend[]> {
  const { data, error } = await db().from("quotes").select("id, site, customer_id, requested_on, source, subject, amount_ht, visit_id").eq("status", "a_envoyer").order("requested_on");
  fail(error);
  const quotes = data ?? [];
  const customerIds = [...new Set(quotes.map((q) => q.customer_id).filter(Boolean))] as string[];
  const visitIds = [...new Set(quotes.map((q) => q.visit_id).filter(Boolean))] as string[];
  const [customers, contracts, visits, done] = await Promise.all([
    db().from("customers").select("id, name, city, email, phone, contact").in("id", customerIds),
    db().from("contracts").select("customer_id, plan").eq("status", "actif").in("customer_id", customerIds),
    db().from("visits").select("id, notes").in("id", visitIds),
    decided("quote_sent"),
  ]);
  fail(customers.error); fail(contracts.error); fail(visits.error);
  const customerOf = new Map((customers.data ?? []).map((c) => [c.id, c]));
  const planOf = new Map<string, Plan>();
  const rank = { Premium: 0, Confort: 1, Essentiel: 2 };
  for (const c of contracts.data ?? []) {
    const plan = asPlan(c.plan);
    if (plan && (!planOf.has(c.customer_id) || rank[plan] < rank[planOf.get(c.customer_id)!])) planOf.set(c.customer_id, plan);
  }
  const notesOf = new Map((visits.data ?? []).map((v) => [v.id, v.notes as string | null]));
  return quotes.map((q) => ({
    id: q.id, site: q.site, customer_id: q.customer_id, customer_name: customerOf.get(q.customer_id)?.name ?? q.customer_id ?? "Client inconnu", city: customerOf.get(q.customer_id)?.city ?? null,
    plan: planOf.get(q.customer_id) ?? null, requested_on: q.requested_on, age: daysSince(q.requested_on), source: q.source, subject: q.subject,
    amount_ht: Number(q.amount_ht ?? 0), visit_id: q.visit_id, visit_notes: q.visit_id ? notesOf.get(q.visit_id) ?? null : null,
    email: customerOf.get(q.customer_id)?.email ?? null, phone: customerOf.get(q.customer_id)?.phone ?? null, contact: customerOf.get(q.customer_id)?.contact ?? null,
    sent: done.get(q.id) ?? null,
  }));
}
