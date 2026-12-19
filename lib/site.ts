import { headers } from "next/headers";

// The address this app is being served from, so links and QR codes always match the live domain.
export async function siteUrl(): Promise<string> {
  const host = (await headers()).get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}
