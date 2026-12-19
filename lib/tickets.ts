import { db } from "./db";

// One ticket per customer request, from the call to the invoice.
// Everyone looks at the same ticket: the planner, the technician, the office and the customer.
export type TicketStatus = "planifie" | "attente_piece" | "en_cours" | "rapport_envoye" | "facture";

export const TICKET: Record<TicketStatus, { label: string; bg: string; fg: string }> = {
  planifie: { label: "Planifié", bg: "#e6ebf2", fg: "#0f1b2d" },
  attente_piece: { label: "En attente de pièce", bg: "#ffe3cf", fg: "#7a3306" },
  en_cours: { label: "En cours", bg: "#d6e8ff", fg: "#0b3a7a" },
  rapport_envoye: { label: "Rapport envoyé", bg: "#e9e2ff", fg: "#3b2a8f" },
  facture: { label: "Facturé", bg: "#d6f3e1", fg: "#0e5a32" },
};

export const TICKET_ORDER: TicketStatus[] = ["planifie", "attente_piece", "en_cours", "rapport_envoye", "facture"];

export type TicketState = { reported: boolean; invoiced: boolean };

// The planning export gives the first statuses; a report sent from the technician page
// and an invoice approved by the office move the ticket forward.
export function ticketStatus(jobStatus: string, state?: TicketState): TicketStatus {
  if (state?.invoiced) return "facture";
  if (state?.reported) return "rapport_envoye";
  if (jobStatus === "en_cours") return "en_cours";
  if (jobStatus === "en_attente_piece") return "attente_piece";
  return "planifie";
}

export async function ticketStates(jobIds: string[]): Promise<Map<string, TicketState>> {
  const states = new Map<string, TicketState>();
  if (jobIds.length === 0) return states;
  const [reports, invoices] = await Promise.all([
    db().from("visit_reports").select("job_id").in("job_id", jobIds),
    db().from("drafts").select("job_id").in("job_id", jobIds).eq("kind", "invoice").eq("status", "approved"),
  ]);
  if (reports.error) throw new Error(reports.error.message);
  if (invoices.error) throw new Error(invoices.error.message);
  for (const r of reports.data ?? []) states.set(r.job_id, { reported: true, invoiced: false });
  for (const d of invoices.data ?? []) states.set(d.job_id, { reported: true, invoiced: true });
  return states;
}

// "PLAN-2026-0064" -> "0064"
export function ticketNumber(jobId: string): string {
  return jobId.split("-").pop() ?? jobId;
}
