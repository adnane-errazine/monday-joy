// The two AI steps, both on Mistral:
//   1. speech to text (Voxtral) for the technician's voice note,
//   2. a language model that turns the note into a structured visit report.
// The model only proposes. lib/reports.ts checks every field, and a person confirms.

const MISTRAL = "https://api.mistral.ai/v1";
const CHAT_MODEL = process.env.MISTRAL_MODEL || "mistral-small-latest";
const SPEECH_MODEL = "voxtral-mini-latest";

export const OUTCOMES = ["resolu", "piece_a_commander", "non_resolu", "devis_a_faire"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export type ProposedReport = {
  outcome: Outcome | null;
  summary: string;
  labour_minutes: number | null;
  parts_used: { ref: string; qty: number }[];
  parts_needed: { ref: string; qty: number }[];
  unknown_parts: string[];
  follow_up: string | null;
};

function headers() {
  return { Authorization: `Bearer ${process.env.MISTRAL_API_KEY}` };
}

export async function transcribe(audio: File): Promise<string> {
  const form = new FormData();
  form.append("file", audio, audio.name || "note.webm");
  form.append("model", SPEECH_MODEL);
  form.append("language", "fr");
  const response = await fetch(`${MISTRAL}/audio/transcriptions`, { method: "POST", headers: headers(), body: form });
  if (!response.ok) throw new Error(`Transcription refusée (${response.status})`);
  const data = await response.json();
  return String(data.text ?? "").trim();
}

const INSTRUCTIONS = `Tu aides le bureau de Brévane Froid & Cuisine (dépannage de froid commercial et de cuisines professionnelles).
Un technicien vient de dicter ou d'écrire son compte rendu à la fin d'une intervention.
Extrais uniquement ce qu'il a dit. N'invente rien : si une information manque, mets null ou une liste vide.

Réponds avec un objet JSON, sans autre texte :
{
  "outcome": "resolu" | "piece_a_commander" | "non_resolu" | "devis_a_faire" | null,
  "summary": "le compte rendu reformulé en une ou deux phrases claires, en français",
  "labour_minutes": nombre de minutes passées sur place, ou null si non dit,
  "parts_used": [{ "ref": "référence du catalogue", "qty": nombre }],
  "parts_needed": [{ "ref": "référence du catalogue", "qty": nombre }],
  "unknown_parts": ["pièce citée mais introuvable dans le catalogue fourni"],
  "follow_up": "ce qu'il faudra faire ensuite, ou null"
}

Règles :
- "parts_used" = pièces posées pendant cette intervention. "parts_needed" = pièces à commander ou à prévoir pour plus tard.
- Utilise uniquement des références présentes dans le catalogue fourni. Le technicien peut épeler une référence ou la dire à l'oral (« la ELECV Pol 107 » = ELECV-POL-107).
- Si la marque ou le numéro cités ne correspondent à aucune référence du catalogue, ne choisis pas une référence voisine : mets la pièce telle qu'elle a été dite dans "unknown_parts".
- Si le technicien cite une pièce sans numéro (« une sonde de température ») et que plusieurs références conviennent, mets-la aussi dans "unknown_parts" : c'est lui qui choisira.
- "resolu" = l'appareil fonctionne. "piece_a_commander" = il faut revenir avec une pièce. "devis_a_faire" = un devis est à proposer au client. "non_resolu" = panne non réparée pour une autre raison.`;

export async function proposeReport(input: { note: string; context: string; catalogue: { ref: string; label: string }[] }): Promise<{ proposal: ProposedReport; model: string }> {
  const catalogue = input.catalogue.map((p) => `${p.ref} : ${p.label.trim()}`).join("\n");
  const response = await fetch(`${MISTRAL}/chat/completions`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CHAT_MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: INSTRUCTIONS },
        { role: "user", content: `Intervention :\n${input.context}\n\nCatalogue des pièces possibles :\n${catalogue}\n\nCompte rendu du technicien :\n"""${input.note}"""` },
      ],
    }),
  });
  if (!response.ok) throw new Error(`Modèle indisponible (${response.status})`);
  const data = await response.json();
  const raw = JSON.parse(data.choices[0].message.content);
  return { proposal: clean(raw), model: data.model ?? CHAT_MODEL };
}

// Never trust the shape of a model's answer: rebuild it field by field.
function clean(raw: Record<string, unknown>): ProposedReport {
  const partList = (value: unknown) =>
    Array.isArray(value)
      ? value
          .map((p) => ({ ref: String(p?.ref ?? "").trim().toUpperCase(), qty: Math.max(1, Math.min(20, Math.round(Number(p?.qty) || 1))) }))
          .filter((p) => p.ref)
      : [];
  const minutes = Number(raw.labour_minutes);
  return {
    outcome: OUTCOMES.includes(raw.outcome as Outcome) ? (raw.outcome as Outcome) : null,
    summary: String(raw.summary ?? "").trim(),
    labour_minutes: Number.isFinite(minutes) && minutes > 0 && minutes <= 720 ? Math.round(minutes) : null,
    parts_used: partList(raw.parts_used),
    parts_needed: partList(raw.parts_needed),
    unknown_parts: Array.isArray(raw.unknown_parts) ? raw.unknown_parts.map(String).filter(Boolean) : [],
    follow_up: raw.follow_up ? String(raw.follow_up).trim() : null,
  };
}
