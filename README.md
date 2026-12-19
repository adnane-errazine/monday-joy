**Live demo: https://monday-joy.vercel.app** (sign in with any identifier and code; opens on a phone or a laptop)

# Brévane 2.0

One tool for the people of Brévane Froid & Cuisine: the van technician, the office and the dispatcher.
Built on 19 December 2026 for the Kaoly Hackathon by team Monday Morning Joy (Adnane Errazine, Kseniia Ilchenko).

> Work in progress: this README is completed before submission (AI workflow chart, demo video, findings).

## What is live today

One ticket per customer request, seen by four people. No login: the header switches seats.

- **Paris and Lyon in one database.** `scripts/load_data.py` reads the raw exports of both sites
  (Sellsy, Sage and the field app in Paris; EBP and re-typed paper slips in Lyon) and loads one set of tables.
  Paris keeps its field app: its reports land in the same tables. Lyon gets a web page instead of paper.
- **Technician** (`/technicien`): one technician's own day as tickets, the parts to load, and what the
  customer's contract means for the bill on every job. At the end of a visit the technician dictates the report
  in French (Mistral Voxtral transcribes it, Mistral Small turns it into fields), corrects it if needed and sends it.
- **Planning** (`/planning`): every technician of the day with what they are doing and where, next to the
  tickets ordered by the delay promised in the contract. Warnings when a contract customer is served after a
  less urgent one, or when the expected part is not in the van inventory.
- **Office** (`/bureau`): each report becomes an invoice draft (and a quote request when needed). Plain code
  applies the 2026 contract terms and rate card line by line and says which rule decided each line. A person approves.
- **Customer** (`/suivi/...`): a tracking link, no app and no account. The link shows the status and the time
  slot; a four-digit code from the same message shows the details and the approved invoice. The planner sees the
  message that would go out (SMS after a phone call, reply after an e-mail). Nothing is sent in this demo.

## Run it yourself

```bash
cp .env.example .env.local          # fill in the keys
supabase db query -f db/schema.sql  # create the tables
python3 scripts/load_data.py path/to/kaoly-hackathon-2026/data
npm install && npm run dev
```

## Stack and credits

Next.js on Vercel, Postgres on Supabase, Mistral for the AI steps.
Fonts: Manrope, Space Grotesk and JetBrains Mono (SIL Open Font License, via Fontsource).
Colours of the four contract plans and several layout ideas come from Kseniia's mockup, made the same day.
Data: the synthetic Brévane dataset provided by the organisers.
