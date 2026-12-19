import { db } from "./db";

// One ticket per customer request, from the call to the invoice.
// Everyone looks at the same ticket: the planner, the technician, the office and the customer.
export type TicketStatus = "a_planifier" | "planifie" | "attente_piece" | "en_cours" | "rapport_envoye" | "facture";

export const TICKET: Record<TicketStatus, { label: string; bg: string; fg: string }> = {
  a_planifier: { label: "À planifier", bg: "#fff1c9", fg: "#5c4400" },
  planifie: { label: "Planifié", bg: "#e6ebf2", fg: "#0f1b2d" },
  attente_piece: { label: "En attente de pièce", bg: "#ffe3cf", fg: "#7a3306" },
  en_cours: { label: "En cours", bg: "#d6e8ff", fg: "#0b3a7a" },
  rapport_envoye: { label: "Rapport envoyé", bg: "#e9e2ff", fg: "#3b2a8f" },
  facture: { label: "Facturé", bg: "#d6f3e1", fg: "#0e5a32" },
};

export const TICKET_ORDER: TicketStatus[] = ["a_planifier", "planifie", "attente_piece", "en_cours", "rapport_envoye", "facture"];

export type TicketState = { reported: boolean; invoiced: boolean };

// The planning export gives the first statuses; a report sent from the technician page
// and an invoice approved by the office move the ticket forward.
export function ticketStatus(jobStatus: string, state?: TicketState): TicketStatus {
  if (state?.invoiced) return "facture";
  if (state?.reported) return "rapport_envoye";
  if (jobStatus === "a_planifier") return "a_planifier";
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

// The life of a ticket, and who moves it to the next step.
export const STEPS: { label: string; owner: string }[] = [
  { label: "Reçu", owner: "Accueil" },
  { label: "À planifier", owner: "Planning" },
  { label: "Planifié", owner: "Technicien" },
  { label: "En cours", owner: "Technicien" },
  { label: "Rapport envoyé", owner: "Facturation" },
  { label: "Facturé", owner: "Recouvrement" },
  { label: "Payé", owner: "" },
];
export const STEP_OF: Record<TicketStatus, number> = { a_planifier: 1, planifie: 2, attente_piece: 2, en_cours: 3, rapport_envoye: 4, facture: 5 };

// "PLAN-2026-0064" -> "0064"
export function ticketNumber(jobId: string): string {
  return jobId.split("-").pop() ?? jobId;
}

// What the customer says about the breakdown. The same questions whether the customer
// answers from the tracking link or the person taking the call answers for them.
export const SYMPTOMS = ["Il fait chaud dedans", "Ça coule", "Bruit anormal", "Code erreur à l'écran", "Ne s'allume plus"];
export const SINCE = ["Aujourd'hui", "Hier", "Plus longtemps"];

export type CustomerDetails = { symptom: string | null; stock: string | null; since: string | null; note: string | null; filled_by: string | null; updated_at: string };

export async function customerDetails(jobId: string): Promise<CustomerDetails | null> {
  const { data, error } = await db().from("ticket_details").select("symptom, stock, since, note, filled_by, updated_at").eq("job_id", jobId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as CustomerDetails | null;
}

export async function saveCustomerDetails(jobId: string, input: { symptom: string | null; stock: string | null; since: string | null; note: string | null; filledBy: "client" | "bureau" }) {
  const row = { job_id: jobId, symptom: input.symptom, stock: input.stock, since: input.since, note: input.note, filled_by: input.filledBy, updated_at: new Date().toISOString() };
  const saved = await db().from("ticket_details").upsert(row);
  if (saved.error) throw new Error(saved.error.message);
  const logged = await db().from("action_log").insert({ actor: input.filledBy, action: "details_added", target: jobId, detail: {} });
  if (logged.error) throw new Error(logged.error.message);
}

// One short sentence for the technician and the planner.
export function detailsSentence(details: CustomerDetails | null): string | null {
  if (!details) return null;
  const parts = [details.symptom, details.stock && `produits dedans : ${details.stock}`, details.since && `depuis : ${details.since.toLowerCase()}`].filter(Boolean);
  const text = parts.join(", ");
  return [text && `${text}.`, details.note && `« ${details.note} »`].filter(Boolean).join(" ") || null;
}
