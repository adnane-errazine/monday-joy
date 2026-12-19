"use client";

import { useRef, useState, useTransition } from "react";
import { sendReport } from "@/app/actions";
import type { ProposedReport, Outcome } from "@/lib/ai";
import { RESULT } from "@/lib/words";

type Part = { ref: string; label: string };
type Line = { ref: string; qty: number };
type Step = "start" | "recording" | "thinking" | "review";

const OUTCOME_ORDER: Outcome[] = ["resolu", "piece_a_commander", "devis_a_faire", "non_resolu"];

// End of a job: the technician talks for twenty seconds, reads what was understood,
// corrects it if needed, and sends it to the office. Every field can also be filled by hand.
export function ReportForm({ jobId, technicianId, catalogue }: { jobId: string; technicianId: string; catalogue: Part[] }) {
  const [step, setStep] = useState<Step>("start");
  const [message, setMessage] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [seconds, setSeconds] = useState(0);

  // The report being reviewed
  const [mode, setMode] = useState<"voice" | "text" | "form">("form");
  const [transcript, setTranscript] = useState("");
  const [model, setModel] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [summary, setSummary] = useState("");
  const [minutes, setMinutes] = useState("");
  const [used, setUsed] = useState<Line[]>([]);
  const [needed, setNeeded] = useState<Line[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [followUp, setFollowUp] = useState("");
  const [sending, startSending] = useTransition();

  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const labelOf = (ref: string) => catalogue.find((p) => p.ref === ref)?.label.trim() ?? ref;

  async function startRecording() {
    setMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (event) => chunks.current.push(event.data);
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const type = rec.mimeType || "audio/webm";
        const file = new File(chunks.current, type.includes("mp4") ? "note.m4a" : "note.webm", { type });
        understand({ audio: file });
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      timer.current = setInterval(() => setSeconds((s) => { if (s >= 89) stopRecording(); return s + 1; }), 1000);
      setStep("recording");
    } catch {
      setMessage("Le micro n'est pas autorisé sur ce téléphone. Écrivez le compte rendu à la place.");
      setTyping(true);
    }
  }

  function stopRecording() {
    if (timer.current) clearInterval(timer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  // Send the note to the server and show what was understood.
  async function understand(input: { audio?: File; text?: string }) {
    setStep("thinking");
    setMessage(null);
    const form = new FormData();
    form.append("jobId", jobId);
    if (input.audio) form.append("audio", input.audio);
    if (input.text) form.append("text", input.text);
    try {
      const response = await fetch("/api/report", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const proposal: ProposedReport = data.proposal;
      setMode(input.audio ? "voice" : "text");
      setTranscript(data.transcript);
      setModel(data.model);
      setOutcome(proposal.outcome);
      setSummary(proposal.summary || data.transcript);
      setMinutes(proposal.labour_minutes ? String(proposal.labour_minutes) : "");
      setUsed(proposal.parts_used);
      setNeeded(proposal.parts_needed);
      setUnknown(proposal.unknown_parts);
      setFollowUp(proposal.follow_up ?? "");
      setStep("review");
    } catch (error) {
      // The AI step failed: the technician keeps control and fills the form by hand.
      setMessage(error instanceof Error && error.message ? error.message : "L'aide automatique ne répond pas. Remplissez le compte rendu à la main.");
      setMode("form");
      setTranscript(input.text ?? "");
      setSummary(input.text ?? "");
      setStep("review");
    }
  }

  function fillByHand() {
    setMode("form");
    setStep("review");
  }

  function submit() {
    if (!outcome) return setMessage("Choisissez le résultat de l'intervention.");
    if (!Number(minutes)) return setMessage("Indiquez le temps passé sur place.");
    setMessage(null);
    startSending(() =>
      sendReport({ jobId, technicianId, inputMode: mode, transcript, outcome, summary, labourMinutes: Number(minutes), partsUsed: used, partsNeeded: needed, followUp: followUp || null, aiModel: mode === "form" ? null : model }),
    );
  }

  if (step === "start") {
    return (
      <section className="border-2 border-ink bg-paper p-4">
        <h2 className="text-2xl font-bold">Intervention terminée ?</h2>
        <p className="mt-1 text-lg leading-snug">Dites ce que vous avez fait, les pièces posées et le temps passé. Le bureau reçoit la facture préparée.</p>
        <button onClick={startRecording} className="mt-4 w-full bg-cold px-4 py-5 text-2xl font-bold text-paper active:opacity-80">Dicter le compte rendu</button>
        {!typing && (
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-lg">
            <button onClick={() => setTyping(true)} className="underline">Écrire à la place</button>
            <button onClick={fillByHand} className="underline">Remplir le formulaire</button>
          </div>
        )}
        {typing && (
          <div className="mt-4">
            <label htmlFor="note" className="text-lg font-bold">Votre compte rendu</label>
            <textarea id="note" value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} className="mt-1 w-full border-2 border-ink p-3 text-lg" placeholder="Exemple : remplacé le thermostat, 45 minutes, appareil reparti." />
            <button onClick={() => understand({ text: typed })} disabled={typed.trim().length < 5} className="mt-2 w-full border-2 border-ink bg-ink px-4 py-3 text-xl font-bold text-paper disabled:opacity-40">Préparer le compte rendu</button>
          </div>
        )}
        {message && <p role="alert" className="mt-3 text-lg text-alarm">{message}</p>}
      </section>
    );
  }

  if (step === "recording") {
    return (
      <section className="border-2 border-alarm bg-paper p-4 text-center">
        <p className="text-2xl font-bold text-alarm" aria-live="polite">Je vous écoute… {seconds} s</p>
        <p className="mt-1 text-lg">Parlez normalement, comme à un collègue.</p>
        <button onClick={stopRecording} className="mt-4 w-full bg-alarm px-4 py-5 text-2xl font-bold text-paper active:opacity-80">J&apos;ai fini</button>
      </section>
    );
  }

  if (step === "thinking") {
    return (
      <section className="border-2 border-ink bg-paper p-4" aria-live="polite">
        <p className="text-2xl font-bold">Préparation du compte rendu…</p>
        <p className="mt-1 text-lg">Quelques secondes.</p>
      </section>
    );
  }

  // Review: everything the technician said, as fields they can correct.
  const partEditor = (title: string, lines: Line[], set: (lines: Line[]) => void) => (
    <fieldset className="mt-5">
      <legend className="text-xl font-bold">{title}</legend>
      {lines.length === 0 && <p className="text-lg text-steel">Aucune.</p>}
      <ul className="mt-1 space-y-2">
        {lines.map((line, index) => (
          <li key={line.ref + index} className="flex items-center gap-2 border border-line p-2 text-lg">
            <span className="min-w-0 flex-1 leading-snug">{labelOf(line.ref)}<span className="block text-base text-steel">{line.ref}</span></span>
            <button aria-label="Une de moins" onClick={() => set(line.qty > 1 ? lines.map((l, i) => (i === index ? { ...l, qty: l.qty - 1 } : l)) : lines.filter((_, i) => i !== index))} className="h-11 w-11 border-2 border-ink text-2xl font-bold">−</button>
            <span className="w-6 text-center font-bold">{line.qty}</span>
            <button aria-label="Une de plus" onClick={() => set(lines.map((l, i) => (i === index ? { ...l, qty: l.qty + 1 } : l)))} className="h-11 w-11 border-2 border-ink text-2xl font-bold">+</button>
          </li>
        ))}
      </ul>
      <select aria-label={`Ajouter : ${title}`} value="" onChange={(e) => e.target.value && set([...lines, { ref: e.target.value, qty: 1 }])} className="mt-2 w-full border-2 border-ink bg-paper p-3 text-lg">
        <option value="">Ajouter une pièce…</option>
        {catalogue.filter((p) => !lines.some((l) => l.ref === p.ref)).map((p) => <option key={p.ref} value={p.ref}>{p.label.trim()} ({p.ref})</option>)}
      </select>
    </fieldset>
  );

  return (
    <section className="border-2 border-ink bg-paper p-4">
      <h2 className="text-2xl font-bold">{mode === "form" ? "Compte rendu" : "Voici ce qui a été compris"}</h2>
      {mode !== "form" && <p className="mt-1 text-lg leading-snug">Vérifiez et corrigez si besoin. Rien ne part sans votre accord.</p>}
      {message && <p role="alert" className="mt-3 text-lg text-alarm">{message}</p>}

      {transcript && mode !== "form" && (
        <p className="mt-3 border-l-4 border-line pl-3 text-base italic leading-snug text-steel">« {transcript} »</p>
      )}

      <fieldset className="mt-5">
        <legend className="text-xl font-bold">Résultat</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {OUTCOME_ORDER.map((value) => (
            <button key={value} type="button" aria-pressed={outcome === value} onClick={() => setOutcome(value)}
              className={`border-2 border-ink px-2 py-3 text-lg font-bold leading-tight ${outcome === value ? "bg-ink text-paper" : "bg-paper"}`}>
              {RESULT[value]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="minutes" className="text-xl font-bold">Temps passé sur place</label>
        <div className="mt-1 flex items-center gap-2 text-lg">
          <input id="minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="w-24 border-2 border-ink p-3 text-center text-xl font-bold" />
          <span>minutes</span>
        </div>
      </div>

      {partEditor("Pièces posées", used, setUsed)}
      {partEditor("Pièces à commander ou à prévoir", needed, setNeeded)}
      {unknown.length > 0 && (
        <p className="mt-3 bg-slip p-3 text-lg leading-snug">Pièce citée mais pas trouvée au catalogue : <strong>{unknown.join(", ")}</strong>. Ajoutez-la dans la liste si besoin.</p>
      )}

      <div className="mt-5">
        <label htmlFor="summary" className="text-xl font-bold">Compte rendu</label>
        <textarea id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} className="mt-1 w-full border-2 border-ink p-3 text-lg" />
      </div>
      <div className="mt-4">
        <label htmlFor="follow" className="text-xl font-bold">À prévoir ensuite</label>
        <input id="follow" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="mt-1 w-full border-2 border-ink p-3 text-lg" placeholder="Rien" />
      </div>

      <button onClick={submit} disabled={sending} className="mt-6 w-full bg-done px-4 py-5 text-2xl font-bold text-paper active:opacity-80 disabled:opacity-50">
        {sending ? "Envoi…" : "Envoyer au bureau"}
      </button>
      <button onClick={() => { setStep("start"); setMessage(null); }} className="mt-3 w-full py-2 text-lg underline">Recommencer</button>
    </section>
  );
}
