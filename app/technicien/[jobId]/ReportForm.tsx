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
      setMessage("Le micro n'est pas autorisé sur ce téléphone. Écrivez le rapport à la place.");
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
      setMessage(error instanceof Error && error.message ? error.message : "L'aide automatique ne répond pas. Remplissez le rapport à la main.");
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

  const field = "w-full rounded-[14px] border-2 border-ink/15 bg-white p-3 text-lg outline-none focus:border-sea";
  const alert = message && <p role="alert" className="rounded-[14px] border-[1.5px] border-orange bg-[#fff1e6] px-3.5 py-3 text-[17px] font-bold text-[#5a2d10]">{message}</p>;

  if (step === "start") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[17px] leading-snug text-ink2">Dites ce que vous avez fait, les pièces posées et le temps passé. Le bureau reçoit la facture préparée.</p>
        <button onClick={startRecording} className="btn btn-primary btn-big">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          Dicter le rapport
        </button>
        {!typing && (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setTyping(true)} className="btn btn-soft min-h-14 text-[17px]">Écrire</button>
            <button onClick={fillByHand} className="btn btn-soft min-h-14 text-[17px]">Remplir à la main</button>
          </div>
        )}
        {typing && (
          <div className="flex flex-col gap-2">
            <label htmlFor="note" className="text-lg font-extrabold">Votre rapport</label>
            <textarea id="note" value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} className={field} placeholder="Exemple : remplacé le thermostat, 45 minutes, appareil reparti." />
            <button onClick={() => understand({ text: typed })} disabled={typed.trim().length < 5} className="btn btn-primary min-h-14 text-lg">Préparer le rapport</button>
            <button onClick={fillByHand} className="self-start text-[15px] text-ink2 underline">Remplir à la main</button>
          </div>
        )}
        {alert}
      </div>
    );
  }

  if (step === "recording") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[14px] border-[1.5px] border-orange bg-[#fff1e6] p-5 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-orange" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0b0c10" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </span>
        <p className="text-2xl font-extrabold" aria-live="polite">Je vous écoute… <span className="font-mono">{seconds} s</span></p>
        <p className="text-[17px] text-ink2">Parlez normalement, comme à un collègue.</p>
        <button onClick={stopRecording} className="btn btn-primary btn-big w-full">J&apos;ai fini</button>
      </div>
    );
  }

  if (step === "thinking") {
    return (
      <div className="soft p-5" aria-live="polite">
        <p className="text-2xl font-extrabold">Préparation du rapport…</p>
        <p className="mt-1 text-[17px] text-ink2">Quelques secondes.</p>
      </div>
    );
  }

  // Review: everything the technician said, as fields they can correct.
  const stepTitle = (n: number, title: string) => (
    <h3 className="flex items-center gap-2.5 text-xl font-extrabold"><span className="step-dot" aria-hidden>{n}</span>{title}</h3>
  );
  const partEditor = (title: string, lines: Line[], set: (lines: Line[]) => void) => (
    <div className="flex flex-col gap-2">
      {lines.map((line, index) => (
        <div key={line.ref + index} className="soft flex items-center gap-2 py-1.5 pl-3 pr-1.5">
          <span className="min-w-0 flex-1 text-[17px] font-bold leading-snug">{labelOf(line.ref)}<span className="block font-mono text-[13px] font-medium text-mute">{line.ref}</span></span>
          <button aria-label="Une de moins" onClick={() => set(line.qty > 1 ? lines.map((l, i) => (i === index ? { ...l, qty: l.qty - 1 } : l)) : lines.filter((_, i) => i !== index))} className="btn h-[60px] w-[60px] rounded-lg border-2 border-line bg-white p-0 text-[26px]">−</button>
          <span className="w-8 text-center text-[22px] font-extrabold text-sea">{line.qty}</span>
          <button aria-label="Une de plus" onClick={() => set(lines.map((l, i) => (i === index ? { ...l, qty: l.qty + 1 } : l)))} className="btn btn-primary h-[60px] w-[60px] rounded-lg p-0 text-[26px]">+</button>
        </div>
      ))}
      <select aria-label={`Ajouter : ${title}`} value="" onChange={(e) => e.target.value && set([...lines, { ref: e.target.value, qty: 1 }])} className={`${field} min-h-14 font-bold`}>
        <option value="">{lines.length === 0 ? "Aucune. Ajouter une pièce…" : "Ajouter une pièce…"}</option>
        {catalogue.filter((p) => !lines.some((l) => l.ref === p.ref)).map((p) => <option key={p.ref} value={p.ref}>{p.label.trim()} ({p.ref})</option>)}
      </select>
    </div>
  );
  const addMinutes = (delta: number) => setMinutes(String(Math.max(0, (Number(minutes) || 0) + delta)));

  return (
    <div className="flex flex-col gap-4">
      {mode !== "form" && <p className="text-[17px] leading-snug text-ink2">Voici ce qui a été compris. Corrigez si besoin : rien ne part sans votre accord.</p>}
      {alert}
      {transcript && mode !== "form" && <p className="soft px-3.5 py-3 text-[16px] italic leading-snug text-ink2">« {transcript} »</p>}

      {stepTitle(1, "C'est réparé ?")}
      <div className="grid grid-cols-2 gap-2">
        {OUTCOME_ORDER.map((value) => (
          <button key={value} type="button" aria-pressed={outcome === value} onClick={() => setOutcome(value)}
            className={`btn min-h-[72px] px-2 text-[19px] leading-tight ${outcome === value ? "btn-primary" : "btn-soft"}`}>
            {RESULT[value]}
          </button>
        ))}
      </div>

      {stepTitle(2, "Temps sur place")}
      <div className="soft flex items-center gap-2 py-1.5 pl-3 pr-1.5">
        <label htmlFor="minutes" className="flex-1 text-[17px] font-bold">Minutes</label>
        <button aria-label="Un quart d'heure de moins" onClick={() => addMinutes(-15)} className="btn h-[60px] w-[60px] rounded-lg border-2 border-line bg-white p-0 text-[26px]">−</button>
        <input id="minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="w-20 rounded-xl border-2 border-ink/15 bg-white py-3 text-center font-mono text-[22px] font-bold outline-none focus:border-sea" />
        <button aria-label="Un quart d'heure de plus" onClick={() => addMinutes(15)} className="btn btn-primary h-[60px] w-[60px] rounded-lg p-0 text-[26px]">+</button>
      </div>

      {stepTitle(3, "Pièces posées")}
      {partEditor("Pièces posées", used, setUsed)}
      {unknown.length > 0 && (
        <p className="rounded-[14px] border-[1.5px] border-orange bg-[#fff1e6] px-3.5 py-3 text-[16px] font-bold leading-snug text-[#5a2d10]">Pièce citée mais pas trouvée au catalogue : {unknown.join(", ")}. Ajoutez-la dans la liste si besoin.</p>
      )}

      {stepTitle(4, "À prévoir")}
      {partEditor("Pièces à commander ou à prévoir", needed, setNeeded)}
      <input aria-label="À prévoir ensuite" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={field} placeholder="Autre chose à prévoir ? (sinon, laissez vide)" />

      <label htmlFor="summary" className="text-lg font-extrabold">Le rapport, en une phrase</label>
      <textarea id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} className={field} />

      <button onClick={submit} disabled={sending} className="btn btn-primary btn-big mt-1">
        {sending ? "Envoi…" : "Envoyer au bureau"}
      </button>
      <button onClick={() => { setStep("start"); setMessage(null); }} className="self-center text-[15px] text-ink2 underline">Recommencer</button>
    </div>
  );
}
