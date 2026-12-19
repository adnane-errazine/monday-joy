"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { decideDraft, saveReport, type ReportInput } from "@/lib/reports";
import { SINCE, SYMPTOMS, saveCustomerDetails } from "@/lib/tickets";
import { trackingCode } from "@/lib/tracking";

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

// The customer (or the person taking their call) describes the breakdown on the ticket page.
export async function addCustomerDetails(formData: FormData) {
  const jobId = String(formData.get("jobId") ?? "");
  const code = String(formData.get("code") ?? "");
  if (code !== trackingCode(jobId)) throw new Error("Code incorrect");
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
