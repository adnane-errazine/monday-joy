import Link from "next/link";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/site";

const ROLES = [
  { href: "/technicien", who: "Technicien", what: "Ma tournée du jour, et le compte rendu dicté à la fin de chaque intervention.", en: "Field technician: today's jobs, spoken visit report" },
  { href: "/bureau", who: "Bureau", what: "Les factures et devis préparés, à vérifier et à valider.", en: "Office: invoice and quote drafts to approve" },
  { href: "/planning", who: "Planning", what: "Les interventions classées selon le délai promis au contrat.", en: "Dispatch: jobs ordered by contract deadline" },
];

export default async function Home() {
  // A QR code to the technician view, so it can be opened (and installed) on a real phone.
  const technicianUrl = `${await siteUrl()}/technicien`;
  const qr = await QRCode.toString(technicianUrl, { type: "svg", margin: 0, color: { dark: "#0b2239", light: "#ffffff" } });

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10 sm:py-16">
      <p className="text-steel">Brévane Froid &amp; Cuisine</p>
      <h1 className="mt-1 text-5xl font-bold leading-none sm:text-6xl">Brévane 2.0</h1>
      <p className="mt-5 text-xl">Qui êtes-vous ?</p>

      <ul className="mt-5 space-y-3">
        {ROLES.map((role) => (
          <li key={role.href}>
            <Link href={role.href} className="block rounded-sm border-2 border-ink bg-paper px-5 py-4 active:bg-frost">
              <span className="font-display text-3xl font-bold">{role.who}</span>
              <span className="mt-1 block text-lg leading-snug">{role.what}</span>
              <span className="mt-1 block text-sm text-steel" lang="en">{role.en}</span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-lg leading-snug">
        Client ? Pas d&apos;application à installer : vous recevez un lien de suivi.{" "}
        <Link href="/suivi/PLAN-2026-0008" className="underline">Voir un exemple</Link>
      </p>

      <div className="mt-8 hidden items-center gap-5 border-t-2 border-ink pt-6 sm:flex">
        <div className="h-32 w-32 shrink-0 bg-paper p-2" role="img" aria-label="QR code vers la vue technicien" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="text-lg leading-snug">
          Ouvrez la vue technicien sur votre téléphone, puis « Ajouter à l&apos;écran d&apos;accueil » : elle s&apos;installe comme une application.
          <span className="mt-1 block text-sm text-steel" lang="en">Scan to open the technician view on your phone and try the voice report.</span>
        </p>
      </div>

      <p className="mt-8 text-sm text-steel" lang="en">
        No login. Every screen reads Brévane&apos;s exports for the week of 1 December 2026, Paris and Lyon merged into one database.
      </p>
    </main>
  );
}
