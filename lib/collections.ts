import { db } from "./db";
import { TODAY } from "./brevane";
import { decided } from "./office";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// Monday's list: invoices past their due date that never got a single reminder, one line per customer,
// ranked by what can still be collected. Plain rules on Brévane's own exports: every figure can be checked.

const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);

// Supabase returns at most 1,000 rows a request: count first, then read the pages 8 at a time.
async function every(table: string, columns: string, filter: (q: any) => any, order = "id"): Promise<Row[]> {
  const head = await filter(db().from(table).select(order, { count: "exact", head: true }));
  if (head.error) throw new Error(head.error.message);
  const starts = Array.from({ length: Math.ceil((head.count ?? 0) / 1000) }, (_, i) => i * 1000);
  const out: Row[] = [];
  for (let i = 0; i < starts.length; i += 8) {
    const pages = await Promise.all(starts.slice(i, i + 8).map(async (from) => {
      const { data, error } = await filter(db().from(table).select(columns)).order(order).range(from, from + 999);
      if (error) throw new Error(error.message);
      return (data ?? []) as Row[];
    }));
    for (const page of pages) out.push(...page);
  }
  return out;
}

async function byIds(table: string, columns: string, ids: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db().from(table).select(columns).in("id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
  }
  return out;
}

// ---------- Measured on the past ----------

export type Chance = { from: number; to: number; label: string; invoices: number; paid: number; pct: number };

// Of the invoices due at least a year before the exports, how many were paid within a year,
// once they were already N days late. It does not change during the day: read once per server.
let chances: Promise<Chance[]> | null = null;
export function paymentChances(): Promise<Chance[]> {
  chances ??= (async () => {
    const matured = await every("invoices", "id,due_date,paid_on", (q) => q.lte("due_date", addDays(TODAY, -365)));
    const buckets: [number, number, string][] = [[1, 30, "1 à 30 jours de retard"], [31, 90, "31 à 90 jours de retard"], [91, 180, "91 à 180 jours de retard"], [181, 99_999, "plus de 180 jours de retard"]];
    return buckets.map(([from, to, label]) => {
      const late = matured.filter((i) => !i.paid_on || days(i.due_date, i.paid_on) >= from);
      const paid = late.filter((i) => i.paid_on && days(i.due_date, i.paid_on) <= 365).length;
      return { from, to, label, invoices: late.length, paid, pct: late.length ? paid / late.length : 0 };
    });
  })().catch((error) => { chances = null; throw error; });
  return chances;
}

export function chanceFor(table: Chance[], late: number): Chance {
  return table.find((c) => late >= c.from && late <= c.to) ?? table[table.length - 1];
}

export type QuoteSpeed = { fast: { sent: number; won: number }; slow: { sent: number; won: number }; medianDays: number };

// Quotes sent within two days of the request are accepted more often than the others.
let speed: Promise<QuoteSpeed> | null = null;
export function quoteSpeed(): Promise<QuoteSpeed> {
  speed ??= (async () => {
    const sent = await every("quotes", "id,requested_on,sent_on,status", (q) => q.not("sent_on", "is", null).not("requested_on", "is", null).in("status", ["accepte", "refuse", "sans_reponse"]));
    const delay = (q: Row) => days(q.requested_on, q.sent_on);
    const tally = (rows: Row[]) => ({ sent: rows.length, won: rows.filter((q) => q.status === "accepte").length });
    const delays = sent.map(delay).sort((a, b) => a - b);
    return { fast: tally(sent.filter((q) => delay(q) <= 2)), slow: tally(sent.filter((q) => delay(q) > 2)), medianDays: delays[Math.floor(delays.length / 2)] ?? 0 };
  })().catch((error) => { speed = null; throw error; });
  return speed;
}

// ---------- The list ----------

export type OverdueInvoice = { id: string; invoice_date: string; due_date: string; kind: string; amount_ttc: number; late: number; ref: string | null };
export type Reminder = {
  customer_id: string; name: string; site: string; city: string | null; contact: string | null; email: string | null; phone: string | null;
  invoices: OverdueInvoice[]; amount: number; expected: number; chance: number; late: number;
  approved: { at: string; subject: string; text: string; channel: string } | null;
};

const OVERDUE_COLUMNS = "id,site,invoice_date,customer_id,kind,visit_id,contract_id,amount_ttc,due_date";
const neverReminded = (q: any) => q.is("paid_on", null).lt("due_date", TODAY).or("reminders.is.null,reminders.eq.0");

function build(customerId: string, rows: Row[], customer: Row | undefined, table: Chance[]): Omit<Reminder, "approved"> {
  const invoices = rows
    .map((i) => ({ id: i.id, invoice_date: i.invoice_date, due_date: i.due_date, kind: i.kind, amount_ttc: Number(i.amount_ttc ?? 0), late: days(i.due_date, TODAY), ref: i.visit_id ?? i.contract_id ?? null }))
    .sort((a, b) => b.late - a.late);
  const amount = invoices.reduce((sum, i) => sum + i.amount_ttc, 0);
  const expected = invoices.reduce((sum, i) => sum + i.amount_ttc * chanceFor(table, i.late).pct, 0);
  return {
    customer_id: customerId, name: customer?.name ?? customer?.chain ?? "Client non identifié", site: customer?.site ?? rows[0]?.site ?? "paris",
    city: customer?.city ?? null, contact: customer?.contact ?? null, email: customer?.email ?? null, phone: customer?.phone ?? null,
    invoices, amount, expected, chance: amount ? expected / amount : 0, late: invoices[0]?.late ?? 0,
  };
}

export async function remindersToSend(): Promise<{ list: Reminder[]; invoices: number; amount: number; orphans: number; chances: Chance[] }> {
  const [rows, table, done] = await Promise.all([every("invoices", OVERDUE_COLUMNS, neverReminded), paymentChances(), decided("collection_approved")]);
  const byCustomer = new Map<string, Row[]>();
  for (const row of rows) if (row.customer_id) byCustomer.set(row.customer_id, [...(byCustomer.get(row.customer_id) ?? []), row]);
  const customers = new Map((await byIds("customers", "id,name,chain,site,city,contact,email,phone", [...byCustomer.keys()])).map((c) => [c.id, c]));
  const list = [...byCustomer].map(([id, invoices]) => {
    const approved = done.get(`relance:${id}`);
    const d = approved?.detail ?? {};
    return { ...build(id, invoices, customers.get(id), table), approved: approved ? { at: approved.at, subject: String(d.subject ?? ""), text: String(d.text ?? ""), channel: String(d.channel ?? "") } : null };
  });
  // Work still to do first, the most money that can still be collected first.
  list.sort((a, b) => Number(!!a.approved) - Number(!!b.approved) || b.expected - a.expected);
  // Invoices with no customer number cannot be reminded: they count in the total, not in the list.
  return { list, invoices: rows.length, amount: rows.reduce((sum, r) => sum + Number(r.amount_ttc ?? 0), 0), orphans: rows.filter((r) => !r.customer_id).length, chances: table };
}

// One customer's line, read again when the office asks for the message.
export async function reminderFor(customerId: string): Promise<Omit<Reminder, "approved"> | null> {
  const [rows, table, customer] = await Promise.all([
    every("invoices", OVERDUE_COLUMNS, (q) => neverReminded(q).eq("customer_id", customerId)),
    paymentChances(),
    db().from("customers").select("id,name,chain,site,city,contact,email,phone").eq("id", customerId).maybeSingle(),
  ]);
  if (rows.length === 0) return null;
  return build(customerId, rows, customer.data ?? undefined, table);
}
