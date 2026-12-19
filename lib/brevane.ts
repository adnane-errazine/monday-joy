import { db } from "./db";
import { asPlan, type Plan } from "./plans";

// The export covers jobs planned for this week. It is the app's "this week".
export const WEEK = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];

// The exports stop on 1 December 2026: every delay (days late, days left to invoice) is counted from that day.
export const TODAY = WEEK[0];

export type Technician = { id: string; first_name: string; last_name: string; site: string; jobs: number };

export type Job = {
  id: string;
  planned_date: string;
  slot: string;
  site: string;
  type: string;
  priority: string;
  status: string;
  technician_id: string | null;
  expected_part: string | null;
  origin_visit_id: string | null;
  dispatch_note: string | null;
  channel: string | null; // only on tickets created in the app; export tickets get it from their first visit
  customer: { id: string; name: string; address: string | null; postal_code: string | null; city: string | null; phone: string | null; chain: string | null; contact: string | null } | null;
  customer_name: string;
  machine: { id: string; type: string | null; brand: string | null; model: string | null; location: string | null; refrigerant: string | null; last_leak_check: string | null } | null;
  plan: Plan | null;
};

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// Technicians who have at least one job this week, with how many.
export async function techniciansThisWeek(): Promise<Technician[]> {
  const { data: jobs, error } = await db().from("jobs").select("technician_id");
  fail(error);
  const count = new Map<string, number>();
  for (const job of jobs ?? []) if (job.technician_id) count.set(job.technician_id, (count.get(job.technician_id) ?? 0) + 1);
  const { data: people, error: e2 } = await db().from("technicians").select("id, first_name, last_name, site").in("id", [...count.keys()]);
  fail(e2);
  return (people ?? [])
    .map((p) => ({ ...p, jobs: count.get(p.id) ?? 0 }))
    .sort((a, b) => a.site.localeCompare(b.site) || a.last_name.localeCompare(b.last_name));
}

export type JobRow = Omit<Job, "customer" | "machine" | "plan"> & { customer_id: string; equipment_id: string | null };

// Attach the customer, the machine and the machine's active contract plan to each job.
export async function enrichJobs(rows: JobRow[]): Promise<Job[]> {
  const customerIds = [...new Set(rows.map((r) => r.customer_id))];
  const machineIds = [...new Set(rows.map((r) => r.equipment_id).filter(Boolean))] as string[];
  const [customers, machines] = await Promise.all([
    db().from("customers").select("id, name, address, postal_code, city, phone, chain, contact").in("id", customerIds),
    db().from("equipment").select("id, type, brand, model, location, refrigerant, last_leak_check, contract_id").in("id", machineIds),
  ]);
  fail(customers.error);
  fail(machines.error);
  const contractIds = [...new Set((machines.data ?? []).map((m) => m.contract_id).filter(Boolean))] as string[];
  const contracts = await db().from("contracts").select("id, plan, status").in("id", contractIds);
  fail(contracts.error);

  const customerById = new Map((customers.data ?? []).map((c) => [c.id, c]));
  const machineById = new Map((machines.data ?? []).map((m) => [m.id, m]));
  const activePlan = new Map((contracts.data ?? []).filter((c) => c.status === "actif").map((c) => [c.id, asPlan(c.plan)]));

  return rows.map((row) => {
    const machine = row.equipment_id ? machineById.get(row.equipment_id) ?? null : null;
    return {
      ...row,
      customer: customerById.get(row.customer_id) ?? null,
      machine,
      plan: machine?.contract_id ? activePlan.get(machine.contract_id) ?? null : null,
    };
  });
}

export const JOB_COLUMNS = "id, planned_date, slot, site, type, priority, status, technician_id, expected_part, origin_visit_id, dispatch_note, customer_id, customer_name, equipment_id, channel";

export async function jobsFor(technicianId: string, day: string): Promise<Job[]> {
  const { data, error } = await db().from("jobs").select(JOB_COLUMNS).eq("technician_id", technicianId).eq("planned_date", day).order("slot");
  fail(error);
  return enrichJobs((data ?? []) as JobRow[]);
}

// Every ticket: the planned week from the export, plus the tickets created in the app.
export async function allJobs(): Promise<Job[]> {
  const { data, error } = await db().from("jobs").select(JOB_COLUMNS).order("planned_date", { nullsFirst: true }).order("slot");
  fail(error);
  return enrichJobs((data ?? []) as JobRow[]);
}

export async function technicianNames(site?: string): Promise<Map<string, string>> {
  let query = db().from("technicians").select("id, first_name, last_name, site");
  if (site) query = query.eq("site", site);
  const { data, error } = await query;
  fail(error);
  return new Map((data ?? []).map((p) => [p.id as string, `${p.first_name} ${p.last_name}`]));
}

export async function jobById(id: string): Promise<Job | null> {
  const { data, error } = await db().from("jobs").select(JOB_COLUMNS).eq("id", id).maybeSingle();
  fail(error);
  return data ? (await enrichJobs([data as JobRow]))[0] : null;
}

export type PastVisit = { id: string; visit_date: string | null; type: string | null; result: string | null; notes: string | null; symptom: string | null };

// What happened on this machine before: the last visits, newest first.
export async function machineHistory(machineId: string, limit = 4): Promise<PastVisit[]> {
  const { data, error } = await db()
    .from("visits")
    .select("id, visit_date, type, result, notes, symptom")
    .eq("equipment_id", machineId)
    .order("visit_date", { ascending: false })
    .limit(limit);
  fail(error);
  return data ?? [];
}

// For the customer tracking page: first name only, never the full identity.
export async function technicianFirstName(id: string | null): Promise<string | null> {
  if (!id) return null;
  const { data, error } = await db().from("technicians").select("first_name").eq("id", id).maybeSingle();
  fail(error);
  return data?.first_name ?? null;
}

export async function partLabel(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  const { data, error } = await db().from("parts").select("label").eq("ref", ref).maybeSingle();
  fail(error);
  return data?.label?.trim() ?? null;
}

export type PartToTake = { jobId: string; ref: string; label: string; customer: string; inVan: number };

// What the technician should load before leaving: the part planned for each job of the day,
// and whether the last van inventory (November) already lists it.
export async function partsToTake(technicianId: string, jobs: Job[]): Promise<PartToTake[]> {
  const wanted = jobs.filter((job) => job.expected_part);
  if (wanted.length === 0) return [];
  const refs = [...new Set(wanted.map((job) => job.expected_part!))];
  const [labels, van] = await Promise.all([
    db().from("parts").select("ref, label").in("ref", refs),
    db().from("van_stock").select("part_ref, qty").eq("technician_id", technicianId).in("part_ref", refs),
  ]);
  fail(labels.error);
  fail(van.error);
  const labelOf = new Map((labels.data ?? []).map((p) => [p.ref, p.label.trim()]));
  const inVan = new Map((van.data ?? []).map((v) => [v.part_ref, Number(v.qty)]));
  return wanted.map((job) => ({
    jobId: job.id,
    ref: job.expected_part!,
    label: labelOf.get(job.expected_part!) ?? job.expected_part!,
    customer: job.customer?.name ?? job.customer_name,
    inVan: inVan.get(job.expected_part!) ?? 0,
  }));
}

// No login in this demonstration: the Technicien tab opens on one technician's day.
// Without a remembered choice, it is the technician with the most visits this week.
// The technician the tab opens on: Karim Vincent (Paris), the technician of the pitch, when he has visits this week.
const DEMO_TECHNICIAN = "E082";

export function defaultTechnician(people: Technician[]): Technician | undefined {
  return people.find((p) => p.id === DEMO_TECHNICIAN) ?? [...people].sort((a, b) => b.jobs - a.jobs || a.last_name.localeCompare(b.last_name))[0];
}
