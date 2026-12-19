"use client";

import { useEffect, useState, useTransition } from "react";
import { approveMessage } from "@/app/actions";

type Written = { subject: string; text: string; model: string; channel: string };

// The message as the customer will receive it. Shared by the approved view (server) and the draft (below).
export function MailCard({ channel, to, subject, text, children }: { channel: string; to: string | null; subject: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-line bg-white">
      <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-line bg-[#f7f9fc] px-4 py-3 text-[15px]">
        <dt className="text-mute">{channel === "SMS" ? "SMS" : "À"}</dt><dd className="font-semibold">{to ?? "Contact à compléter"}</dd>
        {channel !== "SMS" && <><dt className="text-mute">Objet</dt><dd className="font-semibold">{subject}</dd></>}
      </dl>
      {children ?? <p className="whitespace-pre-wrap px-4 py-4 text-[16px] leading-relaxed">{text}</p>}
    </div>
  );
}

// Opening a line asks the assistant for the message at once: the office reads it, changes it if needed, approves it.
export function MessagePreview({ kind, id, name, amount, to, approveLabel }: { kind: "relance" | "devis"; id: string; name: string; amount: number; to: string | null; approveLabel: string }) {
  const [written, setWritten] = useState<Written | null>(null);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, startSaving] = useTransition();

  async function write() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Erreur");
      setWritten(data);
      setSubject(data.subject);
      setText(data.text);
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void write(); }, [kind, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!written) {
    return (
      <div className="flex flex-col gap-2">
        <p className="label">Message</p>
        <div className="rounded-[12px] border border-dashed border-line px-4 py-6 text-[16px] text-ink2">{loading ? "L'assistant rédige le message…" : error}</div>
        {!loading && <button onClick={write} className="btn btn-soft self-start">Réessayer</button>}
      </div>
    );
  }

  const edited = subject !== written.subject || text !== written.text;
  return (
    <div className="flex flex-col gap-3">
      <p className="label">Message proposé par l&apos;assistant{edited ? ", modifié" : ""}</p>
      <MailCard channel={written.channel} to={to} subject={subject} text={text}>
        {editing ? (
          <div className="flex flex-col gap-2 p-3">
            {written.channel !== "SMS" && <input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Objet" className="rounded-[8px] border-2 border-line p-2.5 text-[16px] font-semibold outline-none focus:border-ink" />}
            <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" rows={written.channel === "SMS" ? 4 : 12} className="rounded-[8px] border-2 border-line p-2.5 text-[16px] leading-relaxed outline-none focus:border-ink" />
          </div>
        ) : undefined}
      </MailCard>
      <div className="flex flex-wrap items-center gap-2.5">
        <button disabled={saving || loading || !text.trim()} className="btn btn-primary"
          onClick={() => startSaving(() => approveMessage({ kind, id, name, amount, channel: written.channel, to, subject, text, edited, model: written.model }))}>
          {saving ? "Enregistrement…" : approveLabel}
        </button>
        <button onClick={() => setEditing(!editing)} disabled={saving} className="btn btn-soft">{editing ? "Aperçu" : "Modifier"}</button>
        <button onClick={write} disabled={loading || saving} className="btn btn-soft">{loading ? "Rédaction…" : "Autre version"}</button>
      </div>
    </div>
  );
}
