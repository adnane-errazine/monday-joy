import { NextResponse } from "next/server";
import { proposeReport, transcribe } from "@/lib/ai";
import { jobById } from "@/lib/brevane";
import { candidateParts } from "@/lib/reports";
import { JOB_TYPE } from "@/lib/words";

export const maxDuration = 60;

// Voice note or typed note in, proposed visit report out. Nothing is saved here:
// the technician reads the proposal and confirms it on the next screen.
export async function POST(request: Request) {
  const form = await request.formData();
  const jobId = String(form.get("jobId") ?? "");
  const audio = form.get("audio");
  const typed = String(form.get("text") ?? "").trim();

  const job = await jobById(jobId);
  if (!job) return NextResponse.json({ error: "Intervention introuvable." }, { status: 404 });

  try {
    let note = typed;
    if (audio instanceof File && audio.size > 0) {
      if (audio.size > 4_000_000) return NextResponse.json({ error: "Enregistrement trop long. Dictez moins d'une minute et demie." }, { status: 413 });
      note = await transcribe(audio);
    }
    if (note.length < 5) return NextResponse.json({ error: "Je n'ai rien entendu. Réessayez, ou écrivez le compte rendu." }, { status: 422 });

    const catalogue = await candidateParts(job.machine?.brand ?? null);
    const context = [
      `Type : ${JOB_TYPE[job.type] ?? job.type}`,
      job.machine ? `Appareil : ${job.machine.type ?? ""} ${job.machine.brand ?? ""} ${job.machine.model ?? ""}`.trim() : null,
      job.expected_part ? `Pièce attendue pour cette visite : ${job.expected_part}` : null,
    ].filter(Boolean).join("\n");
    const { proposal, model } = await proposeReport({ note: note.slice(0, 3000), context, catalogue });

    // Code check after the model: a reference must exist in the catalogue, or it is set aside.
    const known = new Set(catalogue.map((p) => p.ref));
    const setAside = [...proposal.parts_used, ...proposal.parts_needed].filter((p) => !known.has(p.ref)).map((p) => p.ref);
    proposal.parts_used = proposal.parts_used.filter((p) => known.has(p.ref));
    proposal.parts_needed = proposal.parts_needed.filter((p) => known.has(p.ref));
    proposal.unknown_parts = [...proposal.unknown_parts, ...setAside];

    return NextResponse.json({ transcript: note, proposal, model });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "L'aide automatique ne répond pas. Remplissez le compte rendu à la main." }, { status: 502 });
  }
}
