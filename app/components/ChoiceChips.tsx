"use client";

import { useState } from "react";

// One answer among a few, as big buttons. Clicking the chosen one again clears it.
export function ChoiceChips({ name, options, value }: { name: string; options: string[]; value?: string | null }) {
  const [chosen, setChosen] = useState<string | null>(value ?? null);
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      <input type="hidden" name={name} value={chosen ?? ""} />
      {options.map((option) => {
        const on = chosen === option;
        return (
          <button key={option} type="button" role="radio" aria-checked={on} onClick={() => setChosen(on ? null : option)}
            className={`flex min-h-12 items-center rounded-[10px] border-2 px-4 text-[17px] font-bold ${on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink2"}`}>
            {option}
          </button>
        );
      })}
    </div>
  );
}
