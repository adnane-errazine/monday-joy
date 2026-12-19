import { db } from "./db";
import { allJobs, technicianNames, type Job } from "./brevane";
import { ticketStates, ticketStatus, type TicketStatus } from "./tickets";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export type TicketRow = {
  job: Job;
  status: TicketStatus;
  technician: string;
  // How the request first reached Brévane, when the export says so.
  channel: string | null;
};

export const CHANNEL: Record<string, string> = { telephone: "Téléphone", email: "E-mail", whatsapp: "WhatsApp", portail: "Portail", interne: "Interne", commercial: "Commercial" };

// Every ticket with its status, for the lists shared by all the tabs.
export async function allTickets(): Promise<TicketRow[]> {
  const jobs = await allJobs();
  const originIds = [...new Set(jobs.map((j) => j.origin_visit_id).filter(Boolean))] as string[];
  const [names, states, origins] = await Promise.all([
    technicianNames(),
    ticketStates(jobs.map((j) => j.id)),
    db().from("visits").select("id, channel").in("id", originIds),
  ]);
  fail(origins.error);
  const channelOf = new Map((origins.data ?? []).map((v) => [v.id as string, v.channel as string | null]));
  return jobs.map((job) => ({
    job,
    status: ticketStatus(job.status, states.get(job.id)),
    technician: job.technician_id ? names.get(job.technician_id) ?? job.technician_id : "Non affecté",
    channel: job.channel ?? (job.origin_visit_id ? channelOf.get(job.origin_visit_id) ?? null : null),
  }));
}

export type JournalLine = { id: number; at: string; text: string };

// What happened on this ticket inside the app: who did what, and when.
export async function ticketJournal(jobId: string, names: Map<string, string>): Promise<JournalLine[]> {
  const drafts = await db().from("drafts").select("id, kind").eq("job_id", jobId);
  fail(drafts.error);
  const kindOf = new Map((drafts.data ?? []).map((d) => [String(d.id), d.kind === "quote" ? "Devis" : "Facture"]));
  const { data, error } = await db().from("action_log").select("id, at, actor, action, target").in("target", [jobId, ...kindOf.keys()]).order("at", { ascending: false }).limit(20);
  fail(error);
  const who = (actor: string) => names.get(actor) ?? (actor === "client" ? "le client" : actor === "bureau" ? "le back-office" : actor);
  return (data ?? [])
    // A draft number can equal nothing else here: job ids start with PLAN.
    .filter((e) => e.target === jobId || e.action.startsWith("draft_"))
    .map((e) => ({
      id: e.id as number,
      at: e.at as string,
      text:
        e.action === "report_sent" ? `Rapport envoyé par ${who(e.actor)}, facture préparée`
        : e.action === "draft_approved" ? `${kindOf.get(e.target)} validé${kindOf.get(e.target) === "Facture" ? "e" : ""}`
        : e.action === "draft_rejected" ? `${kindOf.get(e.target)} refusé${kindOf.get(e.target) === "Facture" ? "e" : ""}`
        : e.action === "details_added" ? `Précisions sur la panne ajoutées par ${who(e.actor)}`
        : e.action === "request_created" ? "Demande envoyée depuis l'espace client"
        : e.action === "leak_check_accepted" ? "Contrôle d'étanchéité accepté par le client"
        : e.action === "quote_accepted" ? "Devis accepté par le client"
        : e.action === "ticket_created" ? "Demande enregistrée"
        : e.action === "ticket_planned" ? "Technicien et créneau fixés par le planning"
        : e.action === "part_received" ? "Pièce reçue, visite à confirmer"
        : e.action,
    }));
}
