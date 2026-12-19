import Link from "next/link";
import QRCode from "qrcode";
import { Shell } from "@/app/components/Shell";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Home() {
  const technicianUrl = `${await siteUrl()}/technicien`;
  const qr = await QRCode.toString(technicianUrl, { type: "svg", margin: 0, color: { dark: "#0f1b2d", light: "#ffffff" } });

  const seats = [
    { href: "/technicien", who: "Technicien", what: "Ma tournée, les pièces à prendre, et le rapport dicté à la fin de la visite.", en: "Field technician: today's round, parts to load, spoken visit report" },
    { href: "/planning", who: "Planning", what: "Les interventions classées selon le délai promis au contrat.", en: "Dispatch: jobs ordered by contract deadline" },
    { href: "/bureau", who: "Bureau", what: "Les factures et devis préparés depuis les rapports, à valider.", en: "Office: invoice and quote drafts to approve" },
    { href: "/suivi/PLAN-2026-0008", who: "Client", what: "La page que reçoit un client pour son ticket, par SMS ou par e-mail. Exemple : ticket 0008, code 1234.", en: "What a customer receives for their ticket: one link, a 4-digit code, no account" },
  ];

  return (
    <Shell>
      <main className="mx-auto w-full max-w-[920px] px-4 py-8 sm:px-8 sm:py-12">
        <h1 className="text-[36px] font-bold leading-[1.08] sm:text-[48px]">Du premier appel à la facture, un seul outil.</h1>
        <p className="mt-3 text-lg text-ink2">Brévane Froid &amp; Cuisine, Paris et Lyon. Qui êtes-vous ?</p>

        <ul className="mt-7 grid gap-3 sm:grid-cols-2">
          {seats.map((seat) => (
            <li key={seat.who}>
              <Link href={seat.href} className="card flex h-full flex-col gap-1 p-5 hover:border-ink">
                <span className="font-display text-[26px] font-bold">{seat.who}</span>
                <span className="text-[17px] leading-snug">{seat.what}</span>
                <span className="text-sm text-mute" lang="en">{seat.en}</span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="card mt-3 hidden items-center gap-5 p-5 sm:flex">
          <div className="h-24 w-24 shrink-0" role="img" aria-label="QR code vers la vue technicien" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="text-[17px] leading-snug">
            Pour essayer le rapport dicté, ouvrez la vue technicien sur votre téléphone.
            <span className="mt-1 block text-sm text-mute" lang="en">Scan to open the technician page on a phone. It is a web page: nothing to install.</span>
          </p>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-mute" lang="en">
          No login. Every screen reads Brévane&apos;s real exports for the week of 1 December 2026. Paris keeps its field app and its reports land in the same database; Lyon uses the technician page instead of paper slips.
        </p>
      </main>
    </Shell>
  );
}
