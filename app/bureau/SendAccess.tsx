"use client";

import { useState } from "react";

// After a call: the message with the link to the customer's space, ready to send by WhatsApp or SMS.
// Brévane has no SMS provider: the button opens WhatsApp or the phone's messages with the text filled in.
export function SendAccess({ phone, text }: { phone: string | null; text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const digits = (phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("0") ? `33${digits.slice(1)}` : digits;
  if (!open) return <button onClick={() => setOpen(true)} className="btn btn-soft">Envoyer l&apos;accès client</button>;
  return (
    <div className="flex w-full flex-col gap-2.5 rounded-[12px] border border-line bg-[#f7f9fc] p-4">
      <p className="label">Message d&apos;accès à l&apos;espace client{phone ? `, pour le ${phone}` : ""}</p>
      <p className="whitespace-pre-wrap rounded-[8px] border border-line bg-white px-3 py-2.5 text-[15px] leading-relaxed">{text}</p>
      <div className="flex flex-wrap gap-2">
        {international && <a href={`https://wa.me/${international}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className="btn btn-primary">WhatsApp</a>}
        {digits && <a href={`sms:${digits}?body=${encodeURIComponent(text)}`} className="btn btn-soft">SMS</a>}
        <button onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }} className="btn btn-soft">{copied ? "Copié" : "Copier"}</button>
      </div>
    </div>
  );
}
