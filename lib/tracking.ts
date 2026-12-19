import { createHmac } from "node:crypto";

// The customer follows their ticket from a link: no app, no account.
// The page opens with a four-digit code sent in the same message as the link.
// In this demonstration every ticket opens with the same code, so that anyone can try it.
// With TRACKING_SECRET set, each ticket gets its own code, derived from the ticket number.
export const DEMO_PIN = "1234";

export function trackingCode(jobId: string): string {
  const secret = process.env.TRACKING_SECRET;
  if (!secret) return DEMO_PIN;
  const number = createHmac("sha256", secret).update(`suivi:${jobId}`).digest().readUInt32BE(0) % 10000;
  return String(number).padStart(4, "0");
}

export function usesDemoPin(): boolean {
  return !process.env.TRACKING_SECRET;
}

// Link used inside Brévane, from a ticket: opens the customer's page directly,
// and marks what is typed there as entered by the office.
export function staffViewPath(jobId: string): string {
  return `/suivi/${jobId}?code=${trackingCode(jobId)}&par=bureau`;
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
