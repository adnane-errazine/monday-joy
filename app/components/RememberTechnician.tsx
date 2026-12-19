"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = "brevane.technicien";

// The phone remembers who uses it, so the installed app opens straight on that person's round.
// No account and no password: the name is kept on the phone only.
export function RememberTechnician({ id, forget = false }: { id?: string; forget?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (id) return localStorage.setItem(KEY, id);
    if (forget) return localStorage.removeItem(KEY);
    const saved = localStorage.getItem(KEY);
    if (saved) router.replace(`/technicien?tech=${encodeURIComponent(saved)}`);
  }, [id, forget, router]);
  return null;
}
