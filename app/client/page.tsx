import { redirect } from "next/navigation";

// The list of every intervention is an office tool: it lives in the back-office.
export default async function OldClientList({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  redirect(`/bureau?vue=interventions${t ? `&t=${encodeURIComponent(t)}` : ""}`);
}
