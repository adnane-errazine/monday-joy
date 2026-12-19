import Link from "next/link";

// The entry page, like a sign-in screen: the logo, then one row per space.
const SPACES = [
  { href: "/espace-client", who: "Espace client", what: "Suivi des interventions, devis et factures. Réservé aux clients." },
  { href: "/technicien", who: "Espace technicien", what: "Tournée du jour et rapports d'intervention." },
  { href: "/bureau", who: "Back-office", what: "Interventions, devis, factures et relances." },
];

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-[440px] flex-col items-center gap-6">
        <img src="/logo.png" alt="" width={88} height={88} className="h-[88px] w-[88px]" />
        <div className="text-center">
          <h1 className="text-[30px] font-bold leading-tight">Monday Joy</h1>
          <p className="mt-1 text-[17px] font-semibold">Brévane Froid &amp; Cuisine</p>
          <p className="mt-3 text-[17px] text-ink2">Choisissez votre espace</p>
        </div>
        <ul className="card w-full divide-y divide-line overflow-hidden">
          {SPACES.map((space) => (
            <li key={space.who}>
              <Link href={space.href} className="flex items-center gap-4 px-5 py-4 hover:bg-[#f7f9fc]">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[19px] font-bold">{space.who}</span>
                  <span className="text-[15px] leading-snug text-ink2">{space.what}</span>
                </span>
                <span aria-hidden className="text-[22px] text-mute">›</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-center text-[14px] text-mute">Dépannage et maintenance du froid commercial · Gennevilliers et Vénissieux</p>
      </div>
    </main>
  );
}
