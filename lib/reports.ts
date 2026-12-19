import { db } from "./db";
import { jobById } from "./brevane";
import { buildBill, type PricedPart } from "./billing";
import { OUTCOMES, type Outcome } from "./ai";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export type CatalogPart = { ref: string; label: string; brand: string | null; sell_price: number };

// Parts that fit this machine: its own brand, plus the universal parts.
export async function candidateParts(brand: string | null): Promise<CatalogPart[]> {
  const { data, error } = await db().from("parts").select("ref, label, brand, sell_price").order("ref");
  fail(error);
  const all = (data ?? []) as CatalogPart[];
  const fitting = all.filter((p) => !p.brand || p.brand === brand);
  return brand && fitting.length > 0 ? fitting : all;
}

export type ReportInput = {
  jobId: string;
  technicianId: string;
  inputMode: "voice" | "text" | "form";
  transcript: string;
  outcome: Outcome;
  summary: string;
  labourMinutes: number;
  partsUsed: { ref: string; qty: number }[];
  partsNeeded: { ref: string; qty: number }[];
  followUp: string | null;
  aiModel: string | null;
};

// The technician confirmed the report: save it, then let the billing rules prepare the drafts.
export async function saveReport(input: ReportInput): Promise<{ reportId: number }> {
  const job = await jobById(input.jobId);
  if (!job) throw new Error("Intervention introuvable");
  if (!OUTCOMES.includes(input.outcome)) throw new Error("Résultat manquant");
  const minutes = Math.round(Number(input.labourMinutes));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 720) throw new Error("Durée manquante");

  // Prices always come from the catalogue in the database, never from the phone.
  const { data: catalogue, error } = await db().from("parts").select("ref, label, sell_price");
  fail(error);
  const byRef = new Map((catalogue ?? []).map((p) => [p.ref, p]));
  const priced = (list: { ref: string; qty: number }[]): PricedPart[] =>
    list
      .filter((p) => byRef.has(p.ref))
      .map((p) => ({ ref: p.ref, label: byRef.get(p.ref)!.label, qty: Math.max(1, Math.min(20, Math.round(p.qty))), sell_price: Number(byRef.get(p.ref)!.sell_price) }));
  const used = priced(input.partsUsed);
  const needed = priced(input.partsNeeded);

  const report = await db()
    .from("visit_reports")
    .insert({
      job_id: job.id,
      technician_id: input.technicianId,
      input_mode: input.inputMode,
      transcript: input.transcript.slice(0, 4000),
      outcome: input.outcome,
      summary: input.summary.slice(0, 2000),
      labour_minutes: minutes,
      parts: { used, needed },
      follow_up: input.followUp?.slice(0, 1000) ?? null,
      ai_model: input.aiModel,
    })
    .select("id")
    .single();
  fail(report.error);
  const reportId = report.data!.id as number;

  // Invoice draft for this visit.
  const bill = buildBill({ site: job.site, jobType: job.type, plan: job.plan, labourMinutes: minutes, parts: used });
  const drafts: Record<string, unknown>[] = [
    { kind: "invoice", report_id: reportId, job_id: job.id, customer_id: job.customer?.id ?? null, plan: job.plan, lines: bill.lines, total_ht: bill.total_ht, vat: bill.vat, total_ttc: bill.total_ttc, rule_notes: { covered_ht: bill.covered_ht } },
  ];

  // Quote request: reaches the office the same minute, with what is already known.
  if (input.outcome === "devis_a_faire") {
    const lines = needed.map((p) => ({ label: `${p.label.trim()} (${p.ref})`, qty: p.qty, unit_price: p.sell_price, total: Math.round(p.qty * p.sell_price * 100) / 100, billed: true, reason: "Pièce au prix catalogue" }));
    const total = Math.round(lines.reduce((sum, l) => sum + l.total, 0) * 100) / 100;
    drafts.push({ kind: "quote", report_id: reportId, job_id: job.id, customer_id: job.customer?.id ?? null, plan: job.plan, lines, total_ht: total, vat: Math.round(total * 20) / 100, total_ttc: Math.round(total * 120) / 100, rule_notes: { to_price: "Main-d'œuvre et matériel à chiffrer par le bureau" } });
  }
  fail((await db().from("drafts").insert(drafts)).error);
  fail((await db().from("action_log").insert({ actor: input.technicianId, action: "report_sent", target: job.id, detail: { report_id: reportId, input_mode: input.inputMode, drafts: drafts.map((d) => d.kind) } })).error);
  return { reportId };
}

export type Draft = {
  id: number; kind: "invoice" | "quote"; report_id: number; job_id: string; customer_id: string | null; plan: string | null;
  lines: { label: string; qty: number; unit_price: number; total: number; billed: boolean; reason: string }[];
  total_ht: number; vat: number; total_ttc: number; rule_notes: Record<string, unknown> | null;
  status: "draft" | "approved" | "rejected"; decided_by: string | null; decided_at: string | null; created_at: string;
};

export type Report = {
  id: number; job_id: string; technician_id: string; input_mode: string; transcript: string; outcome: string; summary: string;
  labour_minutes: number; parts: { used: PricedPart[]; needed: PricedPart[] }; follow_up: string | null; ai_model: string | null; created_at: string;
};

export async function latestReport(jobId: string): Promise<{ report: Report; drafts: Draft[] } | null> {
  const { data, error } = await db().from("visit_reports").select("*").eq("job_id", jobId).order("created_at", { ascending: false }).limit(1);
  fail(error);
  const report = data?.[0] as Report | undefined;
  if (!report) return null;
  const drafts = await db().from("drafts").select("*").eq("report_id", report.id).order("id");
  fail(drafts.error);
  return { report, drafts: (drafts.data ?? []) as Draft[] };
}

export async function reportedJobIds(jobIds: string[]): Promise<Set<string>> {
  if (jobIds.length === 0) return new Set();
  const { data, error } = await db().from("visit_reports").select("job_id").in("job_id", jobIds);
  fail(error);
  return new Set((data ?? []).map((r) => r.job_id as string));
}

// Everything the office needs to check a draft: the draft, the report behind it, the job and the customer.
export async function draftsForOffice(limit = 40) {
  const drafts = await db().from("drafts").select("*").order("created_at", { ascending: false }).limit(limit);
  fail(drafts.error);
  const list = (drafts.data ?? []) as Draft[];
  const reportIds = [...new Set(list.map((d) => d.report_id))];
  const customerIds = [...new Set(list.map((d) => d.customer_id).filter(Boolean))] as string[];
  const jobIds = [...new Set(list.map((d) => d.job_id))];
  const [reports, customers, jobs, technicians] = await Promise.all([
    db().from("visit_reports").select("*").in("id", reportIds),
    db().from("customers").select("id, name, city, site").in("id", customerIds),
    db().from("jobs").select("id, type, planned_date, slot, site").in("id", jobIds),
    db().from("technicians").select("id, first_name, last_name"),
  ]);
  fail(reports.error); fail(customers.error); fail(jobs.error); fail(technicians.error);
  const reportById = new Map((reports.data ?? []).map((r) => [r.id, r as Report]));
  const customerById = new Map((customers.data ?? []).map((c) => [c.id, c]));
  const jobByIdMap = new Map((jobs.data ?? []).map((j) => [j.id, j]));
  const techById = new Map((technicians.data ?? []).map((t) => [t.id, t]));
  return list.map((draft) => {
    const report = reportById.get(draft.report_id) ?? null;
    return { draft, report, customer: draft.customer_id ? customerById.get(draft.customer_id) ?? null : null, job: jobByIdMap.get(draft.job_id) ?? null, technician: report ? techById.get(report.technician_id) ?? null : null };
  });
}

export async function decideDraft(id: number, decision: "approved" | "rejected") {
  fail((await db().from("drafts").update({ status: decision, decided_by: "bureau", decided_at: new Date().toISOString() }).eq("id", id).eq("status", "draft")).error);
  fail((await db().from("action_log").insert({ actor: "bureau", action: `draft_${decision}`, target: String(id), detail: {} })).error);
}

// Where visit reports come from. Paris keeps its field app and Lyon its paper slips:
// both are loaded into the same table, next to the reports sent from the technician page.
export async function reportSources() {
  const tally = (source: string, site: string) => db().from("visits").select("id", { count: "exact", head: true }).eq("report_source", source).eq("site", site);
  const [app, paper, own, lastApp] = await Promise.all([
    tally("app", "paris"),
    tally("papier", "lyon"),
    db().from("visit_reports").select("id", { count: "exact", head: true }),
    db().from("visits").select("visit_date").eq("report_source", "app").order("visit_date", { ascending: false }).limit(1),
  ]);
  fail(app.error); fail(paper.error); fail(own.error); fail(lastApp.error);
  return { parisApp: app.count ?? 0, lyonPaper: paper.count ?? 0, own: own.count ?? 0, lastAppDay: (lastApp.data?.[0]?.visit_date as string | undefined) ?? null };
}

export type LogEntry = { id: number; at: string; actor: string; action: string; target: string };

export async function journal(limit = 8): Promise<LogEntry[]> {
  const { data, error } = await db().from("action_log").select("id, at, actor, action, target").order("at", { ascending: false }).limit(limit);
  fail(error);
  return (data ?? []) as LogEntry[];
}
