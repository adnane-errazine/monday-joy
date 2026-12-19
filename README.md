**Live demo: https://brevane-2-six.vercel.app** (no login, opens on a phone or a laptop)

# Brévane 2.0

One tool for the people of Brévane Froid & Cuisine: the van technician, the office and the dispatcher.
Built on 19 December 2026 for the Kaoly Hackathon by team Monday Morning Joy (Adnane Errazine, Kseniia Ilchenko).

> Work in progress: this README is completed before submission (AI workflow chart, demo video, findings).

## What is live today

- **Paris and Lyon in one database.** `scripts/load_data.py` reads the raw exports of both sites
  (Sellsy, Sage and the field app in Paris; EBP and re-typed paper slips in Lyon) and loads one set of tables.
- **Technician round** (`/technicien`): pick your name, see the day's jobs, with what the customer's
  contract means for the bill written on every job.

## Run it yourself

```bash
cp .env.example .env.local          # fill in the keys
supabase db query -f db/schema.sql  # create the tables
python3 scripts/load_data.py path/to/kaoly-hackathon-2026/data
npm install && npm run dev
```

## Stack and credits

Next.js on Vercel, Postgres on Supabase, Mistral for the AI steps.
Fonts: Atkinson Hyperlegible and Bricolage Grotesque (SIL Open Font License, via Fontsource).
Data: the synthetic Brévane dataset provided by the organisers.
