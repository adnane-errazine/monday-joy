import { db } from "./db";
import { enrichJobs, JOB_COLUMNS, type Job } from "./brevane";
import { COVERAGE } from "./plans";
import { ticketStates, ticketStatus, type TicketStatus } from "./tickets";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// Who goes first. Plain rule, from the contract terms:
// Premium urgent breakdown (4 h promise), then Confort (24 h), then Essentiel (48 h),
// then customers without a contract. Planned preventive visits come last.
export function contractRank(job: Job): number {
  if (job.type === "preventive") return 4;
  if (job.plan === "Premium") return job.priority === "P1" ? 0 : 1;
  if (job.plan === "Confort") return 1;
  if (job.plan === "Essentiel") return 2;
  return 3;
}

export function promise(job: Job): string {
  if (job.type === "preventive") return "Visite prévue au contrat";
  if (job.plan === "Premium" && job.priority !== "P1") return "24 heures ouvrées";
  return job.plan ? COVERAGE[job.plan].promise : "Aucun";
}

export type DispatchRow = {
  job: Job;
  rank: number;
  technician: string;
  // How many less urgent jobs the same technician does before this one today.
  overtakenBy: number;
  part: null | { ref: string; inVan: number; inWarehouse: number; otherVans: string[] };
  // How the request first reached Brévane (telephone, email, whatsapp…), when the export says so.
  channel: string | null;
  status: TicketStatus;
};

export async function dispatchBoard(day: string, site: string): Promise<DispatchRow[]> {
  const { data, error } = await db().from("jobs").select(JOB_COLUMNS).eq("planned_date", day).eq("site", site);
  fail(error);
  const jobs = await enrichJobs(data ?? []);

  const people = await db().from("technicians").select("id, first_name, last_name, site").eq("site", site);
  fail(people.error);
  const nameOf = new Map((people.data ?? []).map((p) => [p.id, `${p.first_name} ${p.last_name}`]));

  // Where is each expected part: in the assigned van, in another van of the site, in the warehouse?
  const refs = [...new Set(jobs.map((j) => j.expected_part).filter(Boolean))] as string[];
  const [vans, warehouse] = await Promise.all([
    db().from("van_stock").select("technician_id, part_ref, qty").in("part_ref", refs).gt("qty", 0),
    db().from("warehouse_stock").select("part_ref, qty_paris, qty_lyon").in("part_ref", refs),
  ]);
  fail(vans.error);
  fail(warehouse.error);
  const warehouseQty = new Map((warehouse.data ?? []).map((w) => [w.part_ref, site === "lyon" ? w.qty_lyon : w.qty_paris]));

  // The channel is written on the visit that led to this job.
  const originIds = [...new Set(jobs.map((j) => j.origin_visit_id).filter(Boolean))] as string[];
  const origins = await db().from("visits").select("id, channel").in("id", originIds);
  fail(origins.error);
  const channelOf = new Map((origins.data ?? []).map((v) => [v.id, v.channel as string | null]));

  const states = await ticketStates(jobs.map((j) => j.id));

  const slotStart = (job: Job) => job.slot.split("-")[0];
  return jobs
    .map((job) => {
      const rank = contractRank(job);
      const sameTechEarlier = jobs.filter((other) => other.technician_id === job.technician_id && slotStart(other) < slotStart(job));
      const stock = (vans.data ?? []).filter((v) => v.part_ref === job.expected_part);
      return {
        job,
        rank,
        technician: nameOf.get(job.technician_id ?? "") ?? job.technician_id ?? "Non affecté",
        overtakenBy: sameTechEarlier.filter((other) => contractRank(other) > rank).length,
        channel: job.origin_visit_id ? channelOf.get(job.origin_visit_id) ?? null : null,
        status: ticketStatus(job.status, states.get(job.id)),
        part: job.expected_part
          ? {
              ref: job.expected_part,
              inVan: stock.find((v) => v.technician_id === job.technician_id)?.qty ?? 0,
              inWarehouse: warehouseQty.get(job.expected_part) ?? 0,
              otherVans: stock.filter((v) => v.technician_id !== job.technician_id && nameOf.has(v.technician_id)).map((v) => nameOf.get(v.technician_id)!),
            }
          : null,
      };
    })
    .sort((a, b) => a.rank - b.rank || a.job.priority.localeCompare(b.job.priority) || a.job.slot.localeCompare(b.job.slot));
}
