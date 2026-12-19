import type { Reminder } from "./collections";

// The AI step of Monday's list: Mistral writes the first friendly reminder in French,
// from the invoice facts only. A person reads it, can change it, and approves it.

const MODEL = process.env.MISTRAL_MODEL || "mistral-small-latest";

const SYSTEM = `Tu rédiges des messages pour Brévane Froid & Cuisine, entreprise de dépannage de froid commercial et de cuisines professionnelles (Gennevilliers et Vénissieux).
Règles : français simple, vouvoiement, poli et direct, phrases courtes. Utilise uniquement les faits fournis, n'invente rien (ni date, ni montant, ni nom).
Salutation : « Bonjour » suivi du prénom et du nom du contact ; n'écris jamais Monsieur ni Madame (ne devine pas le genre).
Montants au format français (1 234,56 €) en TTC. Dates au format jj/mm/aaaa. Pas de formule creuse.
But : première relance amiable pour des factures échues. Liste chaque facture (numéro, date, montant TTC, échéance). Demande le règlement, ou un signe si une facture pose problème.
Signe : Service comptabilité, Brévane Froid & Cuisine. Si le canal est SMS : 320 caractères maximum, pas d'objet.
Réponds uniquement en JSON : {"objet": "...", "texte": "..."}`;

const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function reminderChannel(r: Pick<Reminder, "email">): "e-mail" | "SMS" {
  return r.email ? "e-mail" : "SMS";
}

export type Written = { subject: string; text: string; model: string; channel: string };

export async function writeReminder(r: Omit<Reminder, "approved">): Promise<Written> {
  const channel = reminderChannel(r);
  const facts = {
    client: r.name, contact: r.contact, canal: channel,
    factures: r.invoices.slice(0, 10).map((i) => ({ numero: i.id, date: fr(i.invoice_date), echeance: fr(i.due_date), montant_ttc: i.amount_ttc })),
    autres_factures: Math.max(0, r.invoices.length - 10),
    total_ttc: Math.round(r.amount * 100) / 100,
  };
  return ask(SYSTEM, facts, channel);
}

const QUOTE_SYSTEM = SYSTEM.replace(
  /But : .*\n/,
  "But : message qui accompagne l'envoi d'un devis demandé par le client. Rappelle l'objet et le montant HT, ce que le technicien a constaté si c'est fourni, et dis comment accepter (répondre à ce message ou cliquer sur « Accepter » dans l'espace client). Si le devis a été demandé il y a plus de 2 jours, excuse le délai en une phrase.\n",
).replace("Service comptabilité", "Service devis");

export async function writeQuoteMail(q: { id: string; customer: string; contact: string | null; email: string | null; subject: string | null; amount_ht: number; requested_on: string; age: number; visit_notes: string | null }): Promise<Written> {
  const channel = q.email ? "e-mail" : "SMS";
  const facts = {
    client: q.customer, contact: q.contact, canal: channel, devis: q.id, objet: q.subject, montant_ht: q.amount_ht,
    demande_le: fr(q.requested_on), jours_depuis_la_demande: q.age, constat_du_technicien: q.visit_notes,
  };
  return ask(QUOTE_SYSTEM, facts, channel);
}

async function ask(system: string, facts: Record<string, unknown>, channel: string): Promise<Written> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.MISTRAL_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, temperature: 0.3, response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: `Faits :\n${JSON.stringify(facts)}` }],
      }),
    });
    if (response.status === 429) { await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1))); continue; }
    if (!response.ok) throw new Error(`Modèle indisponible (${response.status})`);
    const data = await response.json();
    const out = JSON.parse(data.choices[0].message.content);
    return { subject: channel === "SMS" ? "" : String(out.objet ?? ""), text: String(out.texte ?? ""), model: data.model ?? MODEL, channel };
  }
  throw new Error("Modèle occupé, réessayez.");
}
