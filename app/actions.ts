"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { decideDraft, saveReport, type ReportInput } from "@/lib/reports";

export async function sendReport(input: ReportInput) {
  await saveReport(input);
  redirect(`/technicien/${input.jobId}?tech=${encodeURIComponent(input.technicianId)}`);
}

export async function approveDraft(formData: FormData) {
  await decideDraft(Number(formData.get("id")), "approved");
  revalidatePath("/bureau");
}

export async function rejectDraft(formData: FormData) {
  await decideDraft(Number(formData.get("id")), "rejected");
  revalidatePath("/bureau");
}
