import Link from "next/link";
import { PickList } from "@/app/components/PickList";
import { RememberTechnician } from "@/app/components/RememberTechnician";
import { Shell } from "@/app/components/Shell";
import { TicketCard } from "@/app/components/Ticket";
import { defaultTechnician, jobsFor, partsToTake, techniciansThisWeek, WEEK } from "@/lib/brevane";
import { ticketNumber, ticketStates, ticketStatus } from "@/lib/tickets";
import { JOB_TYPE, SITE, longDay, shortDay } from "@/lib/words";

export const dynamic = "force-dynamic";

// What a technician sees: their own day, nothing else.
// The list of all technicians belongs to the planner, on the Planning screen.
export default async function TechnicianPage({ searchParams }: { searchParams: Promise<{ tech?: string; jour?: string }> }) {
  const { tech, jour } = await searchParams;
  const people = await techniciansThisWeek();
  const chosen = people.find((p) => p.id === tech);
  const me = chosen ?? defaultTechnician(people);
  if (!me) return <Shell role="technicien"><main className="mx-auto max-w-[720px] px-4 py-8 text-lg">Aucune tournée cette semaine.</main></Shell>;

  const day = WEEK.includes(jour ?? "") ? jour! : WEEK[0];
  const jobs = await jobsFor(me.id, day);
  const [states, toTake] = await Promise.all([ticketStates(jobs.map((j) => j.id)), partsToTake(me.id, jobs)]);
  const sent = jobs.filter((j) => states.get(j.id)?.reported).length;

  return (
    <Shell role="technicien">
      <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-4 py-6 sm:px-8">
        <RememberTechnician chosen={chosen?.id} shown={me.id} />
        <div>
          <h1 className="text-[36px] font-bold leading-none">Bonjour {me.first_name}</h1>
          <p className="mt-2 text-lg text-ink2">
            {me.first_name} {me.last_name}, agence de {SITE[me.site]}. <Link href={`/planning?site=${me.site}`} className="underline">Ce n&apos;est pas vous ?</Link>
          </p>
        </div>

        <nav aria-label="Jour de la semaine" className="grid grid-cols-5 gap-1 rounded-xl bg-[#e6ebf2] p-1 text-center">
          {WEEK.map((d) => (
            <Link key={d} href={`/technicien?tech=${me.id}&jour=${d}`} aria-current={d === day ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center rounded-lg text-[15px] font-extrabold ${d === day ? "bg-ink text-white" : "text-ink2 hover:bg-white"}`}>
              {shortDay(d)}
            </Link>
          ))}
        </nav>

        <section>
          <h2 className="text-[24px] font-bold first-letter:uppercase">{longDay(day)}</h2>
          <p className="text-[17px] text-ink2">
            {jobs.length === 0 ? "Aucune visite prévue." : `${jobs.length} visite${jobs.length > 1 ? "s" : ""}, ${sent} rapport${sent > 1 ? "s" : ""} envoyé${sent > 1 ? "s" : ""}.`}
          </p>
          <ol className="mt-3 flex flex-col gap-3">
            {jobs.map((job) => (
              <li key={job.id}>
                <Link href={`/technicien/${job.id}?tech=${me.id}`} className="block rounded-[14px] hover:outline hover:outline-2 hover:outline-ink">
                  <TicketCard
                    number={ticketNumber(job.id)}
                    status={ticketStatus(job.status, states.get(job.id))}
                    plan={job.plan}
                    urgent={job.priority === "P1"}
                    title={job.customer?.name ?? job.customer_name}
                    what={`${JOB_TYPE[job.type] ?? job.type}${job.machine?.type ? `, ${job.machine.type.toLowerCase()}` : ""}`}
                    when={`${job.slot.replace("-", " à ")}${job.customer?.city ? `, ${job.customer.city}` : ""}`}
                  />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        {toTake.length > 0 && (
          <section className="card p-4">
            <h2 className="text-[22px] font-bold">Pièces à prendre avant de partir</h2>
            <p className="mb-3 mt-0.5 text-[15px] text-ink2">Prévues par le planning. Stock du camion : relevé de novembre.</p>
            <PickList items={toTake} />
          </section>
        )}
      </main>
    </Shell>
  );
}
