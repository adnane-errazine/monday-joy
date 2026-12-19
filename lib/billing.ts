// Billing rules, as plain code. No AI here: the same input always gives the same bill.
// Sources: Brévane's 2026 contract terms and 2026 rate card (out-of-contract service calls).

import { COVERAGE, type Plan } from "./plans";

export const RATES = {
  paris: { travel: 79, labourPerHour: 92 },
  lyon: { travel: 69, labourPerHour: 86 },
} as const;

export const VAT_RATE = 0.2;

export type PricedPart = { ref: string; label: string; qty: number; sell_price: number };

export type BillLine = {
  label: string;
  qty: number;
  unit_price: number;
  total: number;
  billed: boolean; // false = covered, shown to the office but not charged
  reason: string;  // the rule that decided it, in plain French
};

export type Bill = { lines: BillLine[]; total_ht: number; vat: number; total_ttc: number; covered_ht: number };

// Labour is billed per half-hour started, with a one-hour minimum.
export function billableHours(minutes: number): number {
  return Math.max(1, Math.ceil(minutes / 30) / 2);
}

const round = (n: number) => Math.round(n * 100) / 100;

export function buildBill(input: { site: string; jobType: string; plan: Plan | null; labourMinutes: number; parts: PricedPart[] }): Bill {
  const { jobType, plan, labourMinutes, parts } = input;
  const rates = input.site === "lyon" ? RATES.lyon : RATES.paris;
  const isReturn = jobType === "revisite";
  const isPreventive = jobType === "preventive";
  const lines: BillLine[] = [];

  // 1. Travel
  let travel = { billed: true, reason: "Forfait déplacement, client hors contrat" };
  if (isReturn) travel = { billed: false, reason: "Retour chez le client : le déplacement n'est jamais refacturé" };
  else if (plan) travel = { billed: false, reason: `Déplacement inclus au contrat ${plan}` };
  lines.push({ label: "Déplacement", qty: 1, unit_price: rates.travel, total: rates.travel, ...travel });

  // 2. Labour
  const hours = billableHours(labourMinutes);
  let labour = { billed: true, reason: `${labourMinutes} min sur place, facturé par demi-heure entamée (1 h minimum)` };
  if (plan && isPreventive) labour = { billed: false, reason: `Visite préventive incluse au contrat ${plan}` };
  else if (plan && COVERAGE[plan].labour) labour = { billed: false, reason: `Main-d'œuvre incluse au contrat ${plan}` };
  else if (plan && isReturn) labour = { billed: false, reason: "Retour chez le client : main-d'œuvre facturée seulement hors contrat" };
  lines.push({ label: "Main-d'œuvre", qty: hours, unit_price: rates.labourPerHour, total: round(hours * rates.labourPerHour), ...labour });

  // 3. Parts, at catalogue price
  for (const part of parts) {
    const covered = plan !== null && COVERAGE[plan].parts;
    lines.push({
      label: `${part.label.trim()} (${part.ref})`,
      qty: part.qty,
      unit_price: part.sell_price,
      total: round(part.qty * part.sell_price),
      billed: !covered,
      reason: covered ? `Pièces incluses au contrat ${plan}` : "Pièce au prix catalogue",
    });
  }

  const total_ht = round(lines.filter((l) => l.billed).reduce((sum, l) => sum + l.total, 0));
  const covered_ht = round(lines.filter((l) => !l.billed).reduce((sum, l) => sum + l.total, 0));
  const vat = round(total_ht * VAT_RATE);
  return { lines, total_ht, vat, total_ttc: round(total_ht + vat), covered_ht };
}
