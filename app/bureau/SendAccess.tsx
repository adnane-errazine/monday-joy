"use client";

import { useState } from "react";
import { logAccessSent } from "@/app/actions";

// The customer's access to their space (link, customer number, code), ready to send by WhatsApp or SMS.
// Brévane has no SMS provider: the button opens WhatsApp or the phone's messages with the text filled in,
// and the send is noted in the history.
export function SendAccess({ customerId, phone, text, open: startOpen = false }: { customerId: string; phone: string | null; text: string; open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [done, setDone] = useState<string | null>(null);
  const digits = (phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("0") ? `33${digits.slice(1)}` : digits;
  const sent = (channel: "whatsapp" | "sms" | "copie", label: string) => { setDone(label); void logAccessSent(customerId, channel); };
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-soft">Envoyer l&apos;accès client</button>;
  return (
    <div className="flex w-full flex-col gap-2.5 rounded-[12px] border border-line bg-[#f7f9fc] p-4">
      <p className="label">Message d&apos;accès à l&apos;espace client{phone ? `, pour le ${phone}` : ""}</p>
      <p className="whitespace-pre-wrap rounded-[8px] border border-line bg-white px-3 py-2.5 text-[15px] leading-relaxed">{text}</p>
      <div className="flex flex-wrap items-center gap-2">
        {international && <a href={`https://wa.me/${international}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" onClick={() => sent("whatsapp", "Envoyé par WhatsApp")} className="btn btn-primary">WhatsApp</a>}
        {digits && <a href={`sms:${digits}?&body=${encodeURIComponent(text)}`} onClick={() => sent("sms", "Envoyé par SMS")} className="btn btn-soft">SMS</a>}
        <button onClick={async () => { await navigator.clipboard?.writeText(text); sent("copie", "Copié"); }} className="btn btn-soft">Copier</button>
        {done && <span className="text-[15px] font-bold text-ok">✓ {done}, noté dans l&apos;historique</span>}
      </div>
    </div>
  );
}
