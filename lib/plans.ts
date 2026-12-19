// The three maintenance plans, from Brévane's 2026 contract terms.
// "true" means the item is included in the plan, so the customer is not billed for it.

export type Plan = "Premium" | "Confort" | "Essentiel";

export const COVERAGE: Record<Plan, { travel: boolean; labour: boolean; parts: boolean; promise: string }> = {
  Premium: { travel: true, labour: true, parts: true, promise: "4 heures sur une panne urgente" },
  Confort: { travel: true, labour: true, parts: false, promise: "24 heures ouvrées" },
  Essentiel: { travel: true, labour: false, parts: false, promise: "48 heures ouvrées" },
};

export function asPlan(value: string | null | undefined): Plan | null {
  return value === "Premium" || value === "Confort" || value === "Essentiel" ? value : null;
}

// The sentence the technician reads on the job: what this customer pays for.
export function whatToBill(plan: Plan | null): string {
  if (plan === "Premium") return "rien à facturer";
  if (plan === "Confort") return "seules les pièces sont à facturer";
  if (plan === "Essentiel") return "main-d'œuvre et pièces à facturer";
  return "déplacement, main-d'œuvre et pièces à facturer";
}

export function planTitle(plan: Plan | null): string {
  return plan ? `Contrat ${plan}` : "Hors contrat";
}

// One colour per plan, the same on every screen: gold, cyan, lilac, and orange when there is no contract.
const PLAN_COLOR: Record<Plan | "none", string> = { Premium: "#f5c04e", Confort: "#5be3ff", Essentiel: "#b9a6ff", none: "#ff8a3d" };

export function planColor(plan: Plan | null): string {
  return PLAN_COLOR[plan ?? "none"];
}

export function planLabel(plan: Plan | null): string {
  return plan ? plan.toUpperCase() : "SANS CONTRAT";
}
