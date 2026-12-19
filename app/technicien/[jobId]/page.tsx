import { redirect } from "next/navigation";

// Old address of a visit: the visit now opens inside the technician's page.
export default async function JobRedirect({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ tech?: string }> }) {
  const { jobId } = await params;
  const { tech } = await searchParams;
  redirect(`/technicien?${tech ? `tech=${encodeURIComponent(tech)}&` : ""}job=${encodeURIComponent(jobId)}`);
}
