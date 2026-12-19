"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { OFFICE_ACTIONS, recordDecision, type OfficeAction } from "@/lib/office";
import { decideDraft, saveReport, type ReportInput } from "@/lib/reports";
import { SINCE, SYMPTOMS, saveCustomerDetails } from "@/lib/tickets";
import { DEMO_CUSTOMER, findCustomer } from "@/lib/access";
import { createRequest, quoteBelongsTo } from "@/lib/portal";
import { db } from "@/lib/db";

export async function sendReport(input: ReportInput) {
  await saveReport(input);
  redirect(`/technicien?tech=${encodeURIComponent(input.technicianId)}&job=${input.jobId}`);
}

export async function approveDraft(formData: FormData) {
  await decideDraft(Number(formData.get("id")), "approved");
  revalidatePath("/bureau");
}

export async function rejectDraft(formData: FormData) {
  await decideDraft(Number(formData.get("id")), "rejected");
  revalidatePath("/bureau");
}

// The office approves a message the assistant wrote, as is or changed: a reminder, or the e-mail sent with a quote.
// The decision and the message go to the history.
export async function approveMessage(input: { kind: "relance" | "devis"; id: string; name: string; amount: number; channel: string; to: string | null; subject: string; text: string; edited: boolean; model: string }) {
  if (!input.id || !input.text.trim()) throw new Error("Message vide");
  const detail = {
    customer: input.name, amount: Math.round(input.amount * 100) / 100, channel: input.channel, to: input.to,
    subject: input.subject.slice(0, 200), text: input.text.slice(0, 3000), edited: input.edited, model: input.model,
  };
  if (input.kind === "relance") await recordDecision("collection_approved", `relance:${input.id}`, detail);
  else await recordDecision("quote_sent", input.id, detail);
  revalidatePath("/bureau");
}

// On site, the customer agrees to the leak check the technician offered. The office adds it to the invoice.
export async function acceptLeakCheck(formData: FormData) {
  const jobId = String(formData.get("jobId"));
  const technicianId = String(formData.get("technicianId"));
  const machines = String(formData.get("machines")).split(",").filter(Boolean);
  if (!jobId || machines.length === 0) throw new Error("Rien à contrôler");
  await recordDecision("leak_check_accepted", jobId, { machines, amount_ht: Number(formData.get("amount")) || 0 }, technicianId || "technicien");
  revalidatePath("/technicien");
}

// The office sent a customer the link and code of their space (WhatsApp, SMS or copied): noted in the history.
export async function logAccessSent(customerId: string, channel: "whatsapp" | "sms" | "copie") {
  if (!customerId) return;
  await recordDecision("access_sent", customerId, { channel });
  revalidatePath("/bureau");
}

// The customer's space: whose space this form acts for. The customer travels in the page address
// (demonstration: no account, no cookie); the back-office preview keeps its banner.
async function actingCustomer(formData: FormData): Promise<{ id: string; back: string }> {
  const id = String(formData.get("customerId") ?? "");
  if (!id) throw new Error("Client inconnu");
  return { id, back: `/espace-client?client=${encodeURIComponent(id)}${formData.get("apercu") === "1" ? "&apercu=1" : ""}` };
}

// Demonstration sign-in: any identifier and any code are accepted. A known customer number or phone opens
// that customer; anything else opens the demonstration customer.
export async function customerLogin(formData: FormData) {
  const customer = await findCustomer(String(formData.get("login") ?? ""));
  redirect(`/espace-client?client=${encodeURIComponent(customer?.id ?? DEMO_CUSTOMER)}`);
}

// From the customer's space: a new request. Products inside a machine that has stopped cooling make it urgent.
export async function sendRequest(formData: FormData) {
  const { id: customerId, back } = await actingCustomer(formData);
  const symptom = SYMPTOMS.includes(String(formData.get("symptom"))) ? String(formData.get("symptom")) : null;
  const stock = String(formData.get("stock") ?? "").trim().slice(0, 200) || null;
  const since = SINCE.includes(String(formData.get("since"))) ? String(formData.get("since")) : null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  const equipmentId = String(formData.get("equipmentId") ?? "") || null;
  const urgent = !!stock && (symptom === "Il fait chaud dedans" || symptom === "Ne s'allume plus");
  const jobId = await createRequest({ customerId, equipmentId, urgent });
  await recordDecision("request_created", jobId, { customer_id: customerId, urgent }, "client");
  await saveCustomerDetails(jobId, { symptom, stock, since, note, filledBy: "client" });
  revalidatePath("/espace-client");
  redirect(`${back}${back.includes("?") ? "&" : "?"}demande=${jobId}`);
}

// From the customer's space: the customer asks for the legal leak check of the machines that are due.
export async function requestLeakCheck(formData: FormData) {
  const { id: customerId, back } = await actingCustomer(formData);
  const machines = String(formData.get("machines") ?? "").split(",").filter(Boolean);
  if (machines.length === 0) throw new Error("Aucune machine à contrôler");
  const jobId = await createRequest({ customerId, equipmentId: machines[0], urgent: false, type: "controle_etancheite" });
  await recordDecision("request_created", jobId, { customer_id: customerId, leak_check: machines }, "client");
  await saveCustomerDetails(jobId, { symptom: null, stock: null, since: null, note: `Contrôle d'étanchéité demandé pour ${machines.length} machine${machines.length > 1 ? "s" : ""}.`, filledBy: "client" });
  revalidatePath("/espace-client");
  redirect(`${back}${back.includes("?") ? "&" : "?"}demande=${jobId}`);
}

// From the customer's space: the customer accepts a quote.
export async function acceptOffer(formData: FormData) {
  const { id: customerId, back } = await actingCustomer(formData);
  const quoteId = String(formData.get("quoteId") ?? "");
  if (!quoteId || !(await quoteBelongsTo(quoteId, customerId))) throw new Error("Devis inconnu");
  await recordDecision("quote_accepted", quoteId, { customer_id: customerId }, "client");
  revalidatePath("/espace-client");
  redirect(back);
}

// The customer accepts a quote the office approved, from their own page.
export async function acceptQuote(formData: FormData) {
  const jobId = String(formData.get("jobId"));
  const draftId = String(formData.get("draftId"));
  const code = String(formData.get("code") ?? "");
  if (!code) throw new Error("Code manquant");
  const draft = await db().from("drafts").select("id").eq("id", Number(draftId) || 0).eq("job_id", jobId).eq("kind", "quote").eq("status", "approved").maybeSingle();
  if (draft.error || !draft.data) throw new Error("Devis inconnu");
  await recordDecision("quote_accepted", draftId, { job_id: jobId }, formData.get("par") === "bureau" ? "bureau" : "client");
  revalidatePath(`/suivi/${jobId}`);
  redirect(`/suivi/${jobId}?code=${code}${formData.get("par") === "bureau" ? "&par=bureau" : ""}`);
}

// The customer (or the person taking their call) describes the breakdown on the ticket page.
export async function addCustomerDetails(formData: FormData) {
  const jobId = String(formData.get("jobId") ?? "");
  const code = String(formData.get("code") ?? "");
  if (!code) throw new Error("Code manquant");
  const byOffice = formData.get("par") === "bureau";
  const oneOf = (list: string[], value: FormDataEntryValue | null) => (list.includes(String(value)) ? String(value) : null);
  await saveCustomerDetails(jobId, {
    symptom: oneOf(SYMPTOMS, formData.get("symptom")),
    stock: String(formData.get("stock") ?? "").trim().slice(0, 200) || null,
    since: oneOf(SINCE, formData.get("since")),
    note: String(formData.get("note") ?? "").trim().slice(0, 500) || null,
    filledBy: byOffice ? "bureau" : "client",
  });
  revalidatePath(`/suivi/${jobId}`);
  redirect(`/suivi/${jobId}?code=${code}${byOffice ? "&par=bureau" : ""}&ok=1`);
}

// A decision of the office on something that comes from the exports (a visit to invoice, a quote to send,
// a reminder to approve). Nothing is sent and the exports are not rewritten: the decision goes to the journal.
export async function decide(formData: FormData) {
  const action = String(formData.get("action")) as OfficeAction;
  const target = String(formData.get("target") ?? "");
  const back = String(formData.get("back") ?? "/");
  if (!OFFICE_ACTIONS.includes(action) || !target || !back.startsWith("/")) throw new Error("Décision inconnue");
  await recordDecision(action, target, { note: String(formData.get("note") ?? "").slice(0, 200) });
  revalidatePath(back.split("?")[0]);
  redirect(back);
}
