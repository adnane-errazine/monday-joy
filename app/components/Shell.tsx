import Link from "next/link";
import { db } from "@/lib/db";
import { trackingPath } from "@/lib/tracking";

export type Role = "technicien" | "planning" | "bureau" | "client";

// Header shared by every screen: one platform, one switch between the people who use it.
// There is no login in this demonstration, so the switch is how you change seats.
export async function Shell({ role, children }: { role?: Role; children: React.ReactNode }) {
  const now = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date());
  const waiting = await db().from("drafts").select("id", { count: "exact", head: true }).eq("status", "draft");
  const roles: { id: Role; label: string; href: string; badge?: number }[] = [
    { id: "technicien", label: "Technicien", href: "/technicien" },
    { id: "planning", label: "Planning", href: "/planning" },
    { id: "bureau", label: "Bureau", href: "/bureau", badge: waiting.count ?? 0 },
    { id: "client", label: "Client", href: trackingPath("PLAN-2026-0008") },
  ];

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-lg font-extrabold text-white">B</span>
            <span className="text-[19px] font-extrabold">Brévane</span>
          </Link>
          <time className="text-right text-[15px] leading-tight text-ink2 first-letter:uppercase sm:order-last">{now.replace(" à ", ", ")}</time>
          <nav aria-label="Choisir le rôle" className="flex w-full gap-1 rounded-xl bg-[#eef2f7] p-1 sm:w-auto">
            {roles.map((r) => (
              <Link key={r.id} href={r.href} aria-current={role === r.id ? "page" : undefined}
                className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-[14px] font-extrabold sm:flex-none sm:gap-2 sm:px-5 sm:text-[15px] ${role === r.id ? "bg-ink text-white" : "text-ink2 hover:bg-white"}`}>
                {r.label}
                {!!r.badge && role !== r.id && <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-orange px-1.5 text-xs font-extrabold text-night">{r.badge}</span>}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {children}
    </>
  );
}
