import { createHmac } from "node:crypto";
import { db } from "./db";
import { DEMO_PIN, usesDemoPin } from "./tracking";

// Access to the customer's space: the customer number (or the phone number on file) and a 4-digit code,
// sent by SMS or WhatsApp by the person who took the call (see the back-office).

// Demonstration: the sign-in screen accepts any identifier and any code, and nothing is stored in the browser.
// An unknown identifier opens this real customer of the exports.
export const DEMO_CUSTOMER = "CLI-14306"; // Claire Julien, Le Bistrot Sakura: a visit waiting for a part, quotes to accept

export function customerCode(customerId: string): string {
  const secret = process.env.TRACKING_SECRET;
  if (usesDemoPin() || !secret) return DEMO_PIN;
  const n = createHmac("sha256", secret).update(`espace:${customerId}`).digest().readUInt32BE(0) % 10000;
  return String(n).padStart(4, "0");
}

// Customer number, or the phone number on file (spaces and dots ignored).
export async function findCustomer(login: string): Promise<{ id: string; name: string } | null> {
  const text = login.trim();
  if (!text) return null;
  const byId = await db().from("customers").select("id, name").ilike("id", text).maybeSingle();
  if (byId.data) return byId.data;
  const digits = text.replace(/\D/g, "").replace(/^33/, "0");
  if (digits.length < 9) return null;
  const spaced = digits.replace(/(\d{2})(?=\d)/g, "$1 ");
  const byPhone = await db().from("customers").select("id, name").in("phone", [digits, spaced]).limit(1);
  return byPhone.data?.[0] ?? null;
}

// The message the office sends after a call: the link, the customer number and the code.
export function accessMessage(baseUrl: string, customer: { id: string; contact: string | null }): string {
  const hello = customer.contact ? `Bonjour ${customer.contact.split(" ")[0]}, ` : "Bonjour, ";
  return `${hello}voici votre espace client Brévane pour suivre vos interventions, devis et factures : ${baseUrl}/espace-client?id=${customer.id}\nIdentifiant : ${customer.id}\nCode : ${customerCode(customer.id)}\nBrévane Froid & Cuisine`;
}
