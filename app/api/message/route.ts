import { reminderFor } from "@/lib/collections";
import { quotesToSend } from "@/lib/office";
import { writeQuoteMail, writeReminder } from "@/lib/reminder";

export const maxDuration = 60;

// The office opens a line: the facts are read again, then Mistral writes the message.
// "relance": first reminder for a customer's overdue invoices. "devis": the e-mail sent with a quote.
export async function POST(request: Request) {
  const { kind, id } = await request.json().catch(() => ({}));
  if (typeof id !== "string" || !id || (kind !== "relance" && kind !== "devis")) return Response.json({ error: "Demande incomplète" }, { status: 400 });
  try {
    if (kind === "relance") {
      const reminder = await reminderFor(id);
      if (!reminder) return Response.json({ error: "Plus aucune facture échue pour ce client." }, { status: 404 });
      return Response.json(await writeReminder(reminder));
    }
    const quote = (await quotesToSend()).find((q) => q.id === id);
    if (!quote) return Response.json({ error: "Devis introuvable." }, { status: 404 });
    return Response.json(await writeQuoteMail({ ...quote, customer: quote.customer_name }));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 502 });
  }
}
