import Link from "next/link";

const ROLES = [
  { href: "/technicien", ready: true, who: "Technicien", what: "Ma tournée du jour, et le compte rendu dicté à la fin de chaque intervention.", en: "Field technician: today's jobs, spoken visit report" },
  { href: "/bureau", ready: false, who: "Bureau", what: "Les factures et devis préparés, à vérifier et à valider.", en: "Office: invoice and quote drafts to approve" },
  { href: "/planning", ready: false, who: "Planning", what: "Les interventions classées selon le délai promis au contrat.", en: "Dispatch: jobs ordered by contract deadline" },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10 sm:py-16">
      <p className="text-steel">Brévane Froid &amp; Cuisine</p>
      <h1 className="mt-1 text-5xl font-bold leading-none sm:text-6xl">Brévane 2.0</h1>
      <p className="mt-5 text-xl">Qui êtes-vous ?</p>

      <ul className="mt-5 space-y-3">
        {ROLES.map((role) => (
          <li key={role.href}>
            {role.ready ? (
              <Link href={role.href} className="block rounded-sm border-2 border-ink bg-paper px-5 py-4 active:bg-frost">
                <span className="font-display text-3xl font-bold">{role.who}</span>
                <span className="mt-1 block text-lg leading-snug">{role.what}</span>
                <span className="mt-1 block text-sm text-steel" lang="en">{role.en}</span>
              </Link>
            ) : (
              <div className="rounded-sm border-2 border-dashed border-line px-5 py-4 text-steel">
                <span className="font-display text-3xl font-bold">{role.who}</span>
                <span className="mt-1 block text-lg leading-snug">{role.what}</span>
                <span className="mt-1 block text-sm">Pas encore en ligne.</span>
              </div>
            )}
          </li>
        ))}
      </ul>

      <p className="mt-8 text-sm text-steel" lang="en">
        No login. Every screen reads Brévane&apos;s exports for the week of 1 December 2026, Paris and Lyon merged into one database.
      </p>
    </main>
  );
}
