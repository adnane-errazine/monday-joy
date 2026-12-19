import Link from "next/link";
import { PlanBand } from "@/app/components/PlanBand";
import { RememberTechnician } from "@/app/components/RememberTechnician";
import { jobsFor, techniciansThisWeek, WEEK } from "@/lib/brevane";
import { reportedJobIds } from "@/lib/reports";
import { JOB_STATUS, JOB_TYPE, SITE, longDay, shortDay } from "@/lib/words";

export const dynamic = "force-dynamic";

export default async function TechnicianPage({ searchParams }: { searchParams: Promise<{ tech?: string; jour?: string; changer?: string }> }) {
  const { tech, jour, changer } = await searchParams;
  const people = await techniciansThisWeek();
  const me = people.find((p) => p.id === tech);

  // Step 1: who is taking the road? No login, just pick your name.
  if (!me) {
    return (
      <main className="mx-auto w-full max-w-xl px-5 py-8">
        <RememberTechnician forget={changer === "1"} />
        <Link href="/" className="text-steel underline">Accueil</Link>
        <h1 className="mt-3 text-4xl font-bold leading-none">Qui prend la route ?</h1>
        <p className="mt-2 text-lg text-steel">Touchez votre nom pour voir votre tournée.</p>
        {["paris", "lyon"].map((site) => (
          <section key={site} className="mt-7">
            <h2 className="text-2xl font-bold">{SITE[site]}</h2>
            <ul className="mt-2 divide-y divide-line border-y-2 border-ink bg-paper">
              {people.filter((p) => p.site === site).map((p) => (
                <li key={p.id}>
                  <Link href={`/technicien?tech=${p.id}`} className="flex items-baseline justify-between gap-3 px-4 py-3.5 text-xl active:bg-frost">
                    <span><strong>{p.first_name}</strong> {p.last_name}</span>
                    <span className="shrink-0 text-base text-steel">{p.jobs} intervention{p.jobs > 1 ? "s" : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    );
  }

  // Step 2: the round for one day.
  const day = WEEK.includes(jour ?? "") ? jour! : WEEK[0];
  const jobs = await jobsFor(me.id, day);
  const done = await reportedJobIds(jobs.map((j) => j.id));

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6">
      <RememberTechnician id={me.id} />
      <Link href="/technicien?changer=1" className="text-steel underline">Changer de technicien</Link>
      <h1 className="mt-3 text-4xl font-bold leading-none">Bonjour {me.first_name}</h1>
      <p className="mt-2 text-xl first-letter:uppercase">{longDay(day)}</p>

      <nav aria-label="Jour de la semaine" className="mt-4 grid grid-cols-5 border-2 border-ink bg-paper text-center">
        {WEEK.map((d) => (
          <Link key={d} href={`/technicien?tech=${me.id}&jour=${d}`} aria-current={d === day ? "page" : undefined}
            className={`py-2.5 text-base ${d === day ? "bg-ink font-bold text-paper" : ""}`}>
            {shortDay(d)}
          </Link>
        ))}
      </nav>

      {jobs.length === 0 && <p className="mt-8 text-xl">Aucune intervention prévue ce jour-là.</p>}

      <ol className="mt-5 space-y-4">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link href={`/technicien/${job.id}?tech=${me.id}`} className="block border-2 border-ink bg-paper active:bg-frost">
              <div className="flex">
                <div className="perforation flex w-20 shrink-0 flex-col items-center justify-center px-1 py-3 text-center font-display text-xl font-bold leading-tight">
                  <span>{job.slot.split("-")[0]}</span>
                  <span className="text-base font-normal text-steel">{job.slot.split("-")[1]}</span>
                </div>
                <div className="min-w-0 flex-1 px-4 py-3">
                  <p className="text-base text-steel">
                    {JOB_TYPE[job.type] ?? job.type}
                    {job.priority === "P1" && <strong className="ml-2 text-alarm">Urgent</strong>}
                  </p>
                  <h2 className="mt-0.5 text-2xl font-bold leading-tight">{job.customer?.name ?? job.customer_name}</h2>
                  {job.customer?.address && <p className="mt-1 text-lg leading-snug">{job.customer.address}, {job.customer.city}</p>}
                  {job.machine && <p className="mt-1 text-lg leading-snug">{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</p>}
                  {job.expected_part && <p className="mt-1 text-lg">Pièce à poser : <strong>{job.expected_part}</strong></p>}
                  {done.has(job.id) ? (
                    <p className="mt-1 text-lg font-bold text-done">Compte rendu envoyé</p>
                  ) : (
                    job.status !== "planifiee" && <p className="mt-1 text-base text-steel">{JOB_STATUS[job.status] ?? job.status}</p>
                  )}
                </div>
              </div>
              <PlanBand plan={job.plan} />
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
