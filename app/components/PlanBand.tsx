import { billSentence } from "@/lib/billing";
import { planColor, planLabel, whatToBill, type Plan } from "@/lib/plans";

// The customer's contract, always in the same colour. It answers the question
// technicians and the office ask on every job: what do we bill here?
export function PlanChip({ plan }: { plan: Plan | null }) {
  return <span className="chip" style={{ background: planColor(plan) }}>{planLabel(plan)}</span>;
}

// With a job type, the sentence follows the billing rules for that kind of visit (return visit, preventive visit).
export function PlanBand({ plan, promise, jobType }: { plan: Plan | null; promise?: string; jobType?: string }) {
  return (
    <div className="rounded-[14px] px-5 py-4 text-night" style={{ background: planColor(plan) }}>
      <p className="text-[32px] font-extrabold leading-none">{planLabel(plan)}</p>
      <p className="mt-2 text-[19px] font-bold leading-snug first-letter:uppercase">{jobType ? billSentence(jobType, plan) : whatToBill(plan)}{jobType === "revisite" && " (visite de retour)"}</p>
      {promise && <p className="mt-0.5 text-[17px]">Délai promis : {promise.toLowerCase()}</p>}
    </div>
  );
}
