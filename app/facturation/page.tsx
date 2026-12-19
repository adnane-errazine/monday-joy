import { redirect } from "next/navigation";

// The invoice and quote drafts moved to the Bureau screen.
export default function OldBillingPage() {
  redirect("/bureau?vue=factures");
}
