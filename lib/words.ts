// French wording for the codes found in the Brévane exports.

export const JOB_TYPE: Record<string, string> = {
  depannage: "Dépannage",
  revisite: "Retour chez le client",
  preventive: "Entretien préventif",
  controle_etancheite: "Contrôle d'étanchéité",
  installation: "Installation",
  visite_devis: "Visite pour devis",
};

export const JOB_STATUS: Record<string, string> = {
  planifiee: "Planifiée",
  en_cours: "En cours",
  en_attente_piece: "En attente de pièce",
};

export const RESULT: Record<string, string> = {
  resolu: "Réparé",
  piece_a_commander: "Pièce à commander",
  non_resolu: "Non réparé",
  devis_a_faire: "Devis à faire",
};

export const SITE: Record<string, string> = { paris: "Gennevilliers", lyon: "Vénissieux" };

export function longDay(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

export function shortDay(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

export function euros(amount: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(amount);
}

// "08:00-10:00" -> "entre 8 h et 10 h"
export function slotWords(slot: string): string {
  const hour = (t: string) => { const [h, m] = t.split(":"); return `${Number(h)} h${m === "00" ? "" : ` ${m}`}`; };
  const [from, to] = slot.split("-");
  return `entre ${hour(from)} et ${hour(to)}`;
}

// "2026-12-19T12:41:00Z" -> "19 déc. à 13:41" (Paris time)
export function dayAndTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} à ${get("hour")}:${get("minute")}`;
}

export function count(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n);
}
