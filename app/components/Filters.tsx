"use client";

// A filter: a list of choices. "any" is the label of the empty choice ("Tous"); null means a choice is always set (a sort order).
export type FilterDef = { name: string; label: string; value: string; options: [value: string, label: string][]; any?: string | null };

// The same filter row on every list. Filters add up: a choice reloads the page with every filter in the address,
// so a filtered list can be linked to and shared. The filters in use show below as chips, each one removable.
export function Filters({ action, keep = {}, filters, search }: {
  action: string;
  keep?: Record<string, string>;
  filters: FilterDef[];
  search?: { value: string; placeholder: string };
}) {
  const field = "h-11 rounded-lg border border-line bg-white px-3 text-[15px] font-semibold text-ink";
  const current: Record<string, string> = { ...keep };
  for (const f of filters) if (f.value) current[f.name] = f.value;
  if (search?.value) current.q = search.value;
  const without = (name: string) => {
    const params = new URLSearchParams(Object.entries(current).filter(([key]) => key !== name));
    return `${action}${params.size ? `?${params}` : ""}`;
  };
  const chips = [
    ...filters.filter((f) => f.value && f.any !== null).map((f) => ({ name: f.name, text: `${f.label} : ${f.options.find(([v]) => v === f.value)?.[1] ?? f.value}` })),
    ...(search?.value ? [{ name: "q", text: `« ${search.value} »` }] : []),
  ];
  const reset = `${action}${Object.keys(keep).length ? `?${new URLSearchParams(keep)}` : ""}`;

  return (
    <div className="mt-4 flex flex-col gap-2.5">
      <form method="get" action={action} className="flex flex-wrap items-end gap-2.5"
        onChange={(event) => { if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit(); }}>
        {Object.entries(keep).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        {search && (
          <label className="flex flex-col gap-1 text-[13px] font-bold text-mute">
            Recherche
            <input type="search" name="q" defaultValue={search.value} placeholder={search.placeholder} className={`${field} min-w-[240px]`} />
          </label>
        )}
        {filters.map((filter) => (
          <label key={filter.name} className="flex flex-col gap-1 text-[13px] font-bold text-mute">
            {filter.label}
            <select name={filter.name} defaultValue={filter.value} className={`${field} min-w-[160px]`}>
              {filter.any !== null && <option value="">{filter.any ?? "Tous"}</option>}
              {filter.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        ))}
      </form>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <a key={chip.name} href={without(chip.name)} className="flex h-8 items-center gap-2 rounded-full border border-line bg-white px-3 text-[14px] font-semibold text-ink hover:border-ink">
              {chip.text}<span aria-label="Retirer" className="text-mute">×</span>
            </a>
          ))}
          <a href={reset} className="text-[14px] font-bold text-sea underline">Tout effacer</a>
        </div>
      )}
    </div>
  );
}
