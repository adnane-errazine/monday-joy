import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanBand } from "@/app/components/PlanBand";
import { jobById, machineHistory } from "@/lib/brevane";
import { JOB_TYPE, RESULT, longDay } from "@/lib/words";

export const dynamic = "force-dynamic";

export default async function JobPage({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ tech?: string }> }) {
  const { jobId } = await params;
  const { tech } = await searchParams;
  const job = await jobById(jobId);
  if (!job) notFound();
  const history = job.machine ? await machineHistory(job.machine.id) : [];
  const back = `/technicien?tech=${tech ?? job.technician_id ?? ""}&jour=${job.planned_date}`;
  const address = job.customer?.address ? `${job.customer.address}, ${job.customer.postal_code ?? ""} ${job.customer.city ?? ""}` : null;

  return (
    <main className="mx-auto w-full max-w-xl pb-10">
      <div className="px-4 pt-6">
        <Link href={back} className="text-steel underline">Ma tournée</Link>
        <p className="mt-3 text-lg text-steel">
          {JOB_TYPE[job.type] ?? job.type}, {job.slot.replace("-", " à ")}
          {job.priority === "P1" && <strong className="ml-2 text-alarm">Urgent</strong>}
        </p>
        <h1 className="mt-1 text-4xl font-bold leading-none">{job.customer?.name ?? job.customer_name}</h1>
      </div>

      <div className="mt-4"><PlanBand plan={job.plan} large /></div>

      <div className="space-y-6 px-4 pt-5 text-lg">
        {address && (
          <section>
            <h2 className="text-xl font-bold">Adresse</h2>
            <p className="leading-snug">{address}</p>
            <div className="mt-2 flex gap-3">
              <a className="border-2 border-ink bg-paper px-4 py-2 font-bold" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}>Itinéraire</a>
              {job.customer?.phone && <a className="border-2 border-ink bg-paper px-4 py-2 font-bold" href={`tel:${job.customer.phone.replace(/\s/g, "")}`}>Appeler le client</a>}
            </div>
          </section>
        )}

        {job.machine && (
          <section>
            <h2 className="text-xl font-bold">Appareil</h2>
            <p className="leading-snug">{job.machine.type}{job.machine.location ? `, ${job.machine.location}` : ""}</p>
            <p className="text-steel">{[job.machine.brand, job.machine.model].filter(Boolean).join(" ")}{job.machine.refrigerant ? `, fluide ${job.machine.refrigerant}` : ""}</p>
          </section>
        )}

        {(job.dispatch_note || job.expected_part) && (
          <section>
            <h2 className="text-xl font-bold">Message du planning</h2>
            {job.expected_part && <p>Pièce à poser : <strong>{job.expected_part}</strong></p>}
            {job.dispatch_note && <p className="leading-snug">{job.dispatch_note}</p>}
          </section>
        )}

        {history.length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Déjà fait sur cet appareil</h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {history.map((visit) => (
                <li key={visit.id} className="py-2.5 leading-snug">
                  <p className="text-base text-steel">{visit.visit_date ? longDay(visit.visit_date) : "Date inconnue"}, {RESULT[visit.result ?? ""] ?? visit.result ?? "sans résultat"}</p>
                  <p>{visit.notes ?? visit.symptom}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
