import { db } from "./db";
import { TODAY } from "./brevane";

// The legal leak check on refrigerating machines (QHSE memo 2026): a machine holding at least 5 t CO2 eq.
// of refrigerant must be checked every 12 months (every 6 months from 50 t). The duty is the operator's,
// so a technician already on site can offer it. Machines under an active contract are left out: their check is planned.

const GWP: Record<string, number> = { R404A: 3922, R134a: 1430, R452A: 2140, R449A: 1397, R290: 3, R744: 1 };
const PRICE: Record<string, number> = { paris: 145, lyon: 135 }; // rate card 2026, per machine, excl. VAT

export type LeakCheck = { id: string; type: string | null; location: string | null; refrigerant: string; tonnes: number; last: string | null };

export async function leakChecksDue(customerId: string, site: string): Promise<{ machines: LeakCheck[]; price: number }> {
  const { data, error } = await db().from("equipment").select("id, type, location, refrigerant, charge_kg, last_leak_check, contract_id").eq("customer_id", customerId);
  if (error) throw new Error(error.message);
  const contractIds = [...new Set((data ?? []).map((m) => m.contract_id).filter(Boolean))] as string[];
  const active = new Set<string>();
  if (contractIds.length) {
    const contracts = await db().from("contracts").select("id").in("id", contractIds).eq("status", "actif");
    if (contracts.error) throw new Error(contracts.error.message);
    for (const c of contracts.data ?? []) active.add(c.id);
  }
  const machines = (data ?? [])
    .map((m) => ({ ...m, tonnes: (Number(m.charge_kg ?? 0) * (GWP[m.refrigerant ?? ""] ?? 0)) / 1000 }))
    .filter((m) => m.tonnes >= 5 && !(m.contract_id && active.has(m.contract_id)))
    .filter((m) => {
      if (!m.last_leak_check) return true;
      const next = new Date(m.last_leak_check);
      next.setMonth(next.getMonth() + (m.tonnes >= 50 ? 6 : 12));
      return next.toISOString().slice(0, 10) <= TODAY;
    })
    .map((m) => ({ id: m.id, type: m.type, location: m.location, refrigerant: m.refrigerant, tonnes: Math.round(m.tonnes * 10) / 10, last: m.last_leak_check }));
  return { machines, price: PRICE[site] ?? PRICE.paris };
}
