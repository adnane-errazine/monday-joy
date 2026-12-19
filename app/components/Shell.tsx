import Link from "next/link";
import { db } from "@/lib/db";

export type Role = "client" | "technicien" | "bureau" | "tickets" | "planning";

// Header of every screen inside Brévane: three seats, in the order of a repair.
// The customer asks and follows (Client), the technician repairs and reports (Technicien),
// the office checks what was prepared and approves it (Bureau). There is no login in this demonstration:
// the tabs are how you change seats.
export async function Shell({ role, children }: { role?: Role; children: React.ReactNode }) {
  const now = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date());
  const waiting = await db().from("drafts").select("id", { count: "exact", head: true }).eq("status", "draft");
  const tabs: { id: Role; label: string; note?: string; href: string; badge?: number }[] = [
    { id: "client", label: "Espace client", note: "réservé aux clients", href: "/espace-client" },
    { id: "technicien", label: "Espace technicien", href: "/technicien" },
    { id: "bureau", label: "Back-office", href: "/bureau", badge: waiting.count ?? 0 },
  ];

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-1 px-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 py-3">
            <img src="/logo.png" alt="" width={40} height={40} className="h-10 w-10" />
            <span className="text-[19px] font-extrabold">Monday Joy</span>
          </Link>
          <time className="ml-auto text-right text-[14px] leading-tight text-mute first-letter:uppercase lg:order-last">{now.replace(" à ", ", ")}</time>
          <nav aria-label="Onglets" className="-mx-4 flex w-[calc(100%+2rem)] overflow-x-auto px-2 sm:mx-0 sm:w-auto sm:px-0 lg:flex-1">
            {tabs.map((tab) => (
              <Link key={tab.id} href={tab.href} aria-current={role === tab.id ? "page" : undefined}
                className={`flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-3.5 text-[15px] font-extrabold ${role === tab.id ? "border-ink text-ink" : "border-transparent text-ink2 hover:text-ink"}`}>
                {tab.label}
                {tab.note && <span className="text-[13px] font-medium text-mute">{tab.note}</span>}
                {!!tab.badge && <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#e6ebf2] px-1.5 text-xs font-extrabold text-ink">{tab.badge}</span>}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {children}
    </>
  );
}
