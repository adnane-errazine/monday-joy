import { createHmac } from "node:crypto";

// The customer follows a job from a link: no app, no account.
// The link alone shows the status and the time slot. A four-digit code sent in the same
// message unlocks the rest (technician, machine, invoice). The code is derived from the
// job number and a server secret, so nothing has to be stored.
export function trackingCode(jobId: string): string {
  const secret = process.env.TRACKING_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const number = createHmac("sha256", secret).update(`suivi:${jobId}`).digest().readUInt32BE(0) % 10000;
  return String(number).padStart(4, "0");
}

export function trackingPath(jobId: string): string {
  return `/suivi/${jobId}?code=${trackingCode(jobId)}`;
}

// The link goes back the way the request came in: a call gets an SMS, an e-mail gets a reply.
export function trackingMessage(channel: string | null, when: string, url: string, code: string): { how: string; text: string } {
  if (channel === "email")
    return { how: "Réponse à son e-mail", text: `Bonjour, nous avons bien reçu votre demande. Votre intervention est prévue ${when}. Vous pouvez la suivre ici : ${url} (code ${code}). Brévane Froid & Cuisine` };
  if (channel === "whatsapp")
    return { how: "Réponse WhatsApp", text: `Brévane : c'est noté. Intervention prévue ${when}. Suivi : ${url} (code ${code})` };
  return {
    how: channel === "telephone" ? "SMS, la demande est arrivée par téléphone" : "SMS au contact du client",
    text: `Brévane : votre intervention est prévue ${when}. Suivi : ${url} Code : ${code}`,
  };
}
