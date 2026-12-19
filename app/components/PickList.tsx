"use client";

import { useState } from "react";
import type { PartToTake } from "@/lib/brevane";

// Morning checklist: tick each part as it goes into the van.
export function PickList({ items }: { items: PartToTake[] }) {
  const [taken, setTaken] = useState<Record<string, boolean>>({});
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const on = !!taken[item.jobId];
        return (
          <li key={item.jobId}>
            <button type="button" aria-pressed={on} onClick={() => setTaken({ ...taken, [item.jobId]: !on })} className="soft flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-[17px] font-extrabold ${on ? "border-ink bg-ink text-white" : "border-mute bg-white"}`}>{on ? "✓" : ""}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[17px] font-bold leading-snug ${on ? "line-through" : ""}`}>{item.label}</span>
                <span className="block text-[15px] text-ink2">
                  {item.customer}. {item.inVan > 0 ? "Déjà dans le camion." : <strong className="text-rust">À prendre au magasin.</strong>}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
