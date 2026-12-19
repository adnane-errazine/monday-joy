"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = "brevane.technicien";

// There is no login in this demonstration. The browser remembers whose round was opened last,
// so the Technicien tab comes back to the same person. `chosen` is set when the address names a technician.
export function RememberTechnician({ chosen, shown }: { chosen?: string; shown: string }) {
  const router = useRouter();
  useEffect(() => {
    if (chosen) return localStorage.setItem(KEY, chosen);
    const saved = localStorage.getItem(KEY);
    if (saved && saved !== shown) router.replace(`/technicien?tech=${encodeURIComponent(saved)}`);
  }, [chosen, shown, router]);
  return null;
}
