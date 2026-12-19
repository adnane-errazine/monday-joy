import { planTitle, whatToBill, type Plan } from "@/lib/plans";

// The one loud element of the app: what this customer's contract means for the bill.
// Dark = covered by the contract. Yellow = money to bill.
export function PlanBand({ plan, large = false }: { plan: Plan | null; large?: boolean }) {
  const colour =
    plan === "Premium" ? "bg-ink text-paper" : plan === "Confort" ? "bg-cold text-paper" : plan === "Essentiel" ? "bg-[#cfe1fb] text-ink" : "bg-slip text-ink";
  return (
    <p className={`${colour} ${large ? "px-5 py-4 text-2xl" : "px-4 py-2.5 text-lg"} leading-tight`}>
      <strong className="font-display">{planTitle(plan)} :</strong> {whatToBill(plan)}
    </p>
  );
}
