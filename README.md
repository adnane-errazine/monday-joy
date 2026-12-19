**Live demo: https://monday-joy.vercel.app** (sign in with any identifier and code; opens on a phone or a laptop)

# Monday Joy

Quotes, invoices and payment reminders for companies that send technicians out, built on the data of Brévane Froid & Cuisine.
Built on 19 December 2026 for the Kaoly Hackathon by team Monday Morning Joy (Adnane Errazine, Kseniia Ilchenko).

Brévane fixes a fridge in an hour, then takes days to send the quote and months to get paid.
Monday Joy drafts the paperwork from what the technician says and from Brévane's own data; a person approves everything before it goes out.

## AI workflow

![How we built it with AI, and how AI works in the app](docs/ai-workflow.png)

In the app, Mistral does three things, and a person decides each time:

1. **Visit report.** The technician dictates in French. Voxtral Mini transcribes, Mistral Small fills in the report, code checks that the parts exist, and the technician confirms. Plain code then prices the quote or invoice from the 2026 contract terms and rate card.
2. **Quote e-mail.** For each quote a customer asked for, Mistral writes the e-mail that goes with it. The office reads it, edits it if needed, and approves.
3. **Payment reminder.** Code ranks the overdue invoices that were never chased by what can still be collected (last year's payment rate by days late). Mistral writes the first reminder; the office approves.

Every decision goes to one history table. Mistral was chosen for French and EU hosting.

## What is live

- **Espace client** (`/espace-client`): the customer asks for a repair, follows it, accepts quotes, sees invoices with the bank-transfer reference, and can request the legal leak check. The demo sign-in accepts any identifier and code; it opens on Claire Julien (Le Bistrot Sakura).
- **Espace technicien** (`/technicien`): the day's visits (opens on Karim Vincent), the parts to take, the contract rule for the bill, the spoken report, and a leak-check offer when a customer's machine is due.
- **Back-office** (`/bureau`):
  - **À valider**: the 8:00 list of everything waiting for approval, with a preview of what goes out and to whom.
  - **Interventions**, **Clients** (look up any customer and send their access by WhatsApp or SMS), **Devis** (acceptance 42 % when sent within 2 days, 32 % later), **Factures** (finished jobs not yet invoiced before the 6-week limit), **Relances** (overdue invoices never chased), **Historique**.
- **Paris and Lyon in one database:** `scripts/load_data.py` loads the raw exports of both sites into one set of tables.
- **Nothing is e-mailed or texted in this demo.** Approvals are logged and appear in the customer's space; WhatsApp and SMS open with the text ready for a person to send.

## Run it yourself

```bash
cp .env.example .env.local          # fill in the keys
supabase db query -f db/schema.sql  # create the tables
python3 scripts/load_data.py path/to/kaoly-hackathon-2026/data
npm install && npm run dev
```

## Stack and credits

Next.js on Vercel, Postgres on Supabase, Mistral for the AI steps.
Fonts: Inter and JetBrains Mono (SIL Open Font License, via Fontsource).
The bear logo, the colours of the four contract plans and several layout ideas come from Kseniia's mockup, made the same day.
Data: the synthetic Brévane dataset provided by the organisers.
