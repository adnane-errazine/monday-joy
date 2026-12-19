**Live demo: https://monday-joy.vercel.app** (no login wall: the sign-in screen accepts any identifier and code)

<p align="center"><img src="public/logo.png" alt="Monday Joy" width="120"></p>

<h1 align="center">Monday Joy: AI drafts the quotes, invoices and reminders. People approve.</h1>

<p align="center">
  <a href="https://monday-joy.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/Live%20demo-monday--joy.vercel.app-0f1b2d?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <a href="#5-ai-workflow"><img alt="AI workflow" src="https://img.shields.io/badge/AI%20workflow-diagram-0a6c80?style=for-the-badge"></a>
  <a href="#security"><img alt="Fleuret check" src="https://img.shields.io/badge/Fleuret%20check-12%2F17%20solid-0e6b3c?style=for-the-badge"></a>
</p>
<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind%20CSS-4-06b6d4?logo=tailwindcss&logoColor=white">
  <img alt="Supabase Postgres" src="https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase&logoColor=white">
  <img alt="Mistral AI" src="https://img.shields.io/badge/Mistral-Voxtral%20%2B%20Small-fa520f">
  <img alt="Built with Claude Code" src="https://img.shields.io/badge/Built%20with-Claude%20Code-d97757?logo=anthropic&logoColor=white">
  <img alt="Deployed on Vercel" src="https://img.shields.io/badge/Deployed%20on-Vercel-000000?logo=vercel&logoColor=white">
  <img alt="Kaoly Hackathon 2026" src="https://img.shields.io/badge/Kaoly%20Hackathon-Paris%2C%2019%20Dec%202026-5b667a">
</p>

> **🔴 Live demo: <https://monday-joy.vercel.app>**<br>
> 🧭 Walkthrough: [try it in 60 seconds](#3-try-it-in-60-seconds) · 📊 [The problem in Brévane's numbers](#1-the-problem-in-brévanes-own-data) · 🤖 [AI workflow](#5-ai-workflow)

Built in 7 hours at the **Kaoly Hackathon** (Paris, 19 Dec 2026) by **Team 28, Monday Morning Joy**: Adnane Errazine & Kseniia Ilchenko.

<p align="center"><b>Brévane didn't fail on fridges. It failed on the most boring thing ever: quotes and invoices.</b><br>
Monday Joy drafts the paperwork from what the technician says and from Brévane's own data.<br>A person approves everything before it goes out.</p>

| | |
|---|---|
| **Team** | Monday Morning Joy: Adnane Errazine · Kseniia Ilchenko |
| **Live app** | **https://monday-joy.vercel.app** (Vercel, real Brévane dataset in Supabase) |
| **Repository** | https://github.com/adnane-errazine/monday-joy |
| **Judge access** | No account. *Espace client* opens with a pre-filled sign-in (any identifier and code work). *Espace technicien* and *Back-office* open directly. |
| **AI workflow chart** | [Section 5](#5-ai-workflow) |
| **Security** | [Fleuret check: 12 of 17 solid](#security) |

![Back-office, "À valider ce matin": the quote e-mail written by Mistral, ready to approve](docs/screens/back-office.png)

---

## 1. The problem, in Brévane's own data

Marion, the CEO, asked: *"Tell me where we are losing money, with a number, and what I should do on Monday."*
Brévane (150 people, Paris and Lyon, €14.2M revenue) is under court protection: no hiring, no firing, €10k spending limit, about €1M a year to find.
We read the raw exports (273k rows, both sites, 15 interviews) and measured where the money leaks. The figures below are computed live by the app from the dataset (today = 1 Dec 2026, the end of the exports).

| What we measured | Figure | Where to see it in the app |
|---|---|---|
| Quotes sent more than 2 days after the request | **83 %** (3,939 of 4,752) | Back-office › Devis |
| Acceptance when sent within 2 days vs later | **42 % vs 32 %**; median delay **6 days** | Back-office › Devis |
| Overdue invoices never chased, not once | **978 invoices · €804,455** (of €1.94M overdue) | Back-office › Relances |
| Chance an invoice is paid within a year, by days late | **96 %** (1–30 d) · **91 %** (31–90) · **60 %** (91–180) · **0 %** (180+) | Back-office › Relances |
| Visits this week at a customer with a machine due for the legal leak check | **67 of 190** | Espace technicien, Espace client |

What the interviews claimed versus what the exports proved: staff say "we bill everything", yet finished visits sit unbilled for weeks, mostly in Lyon (Lyon invoices about 15 days after the visit, Paris 2). The Back-office lists every finished job not yet invoiced before the 6-week limit.

**Why a dashboard is not enough:** nobody at Brévane has time to read one. The fix has to *do* the boring work (draft the quote, the reminder, the invoice) and leave people one decision: approve.

## 2. What we built: one loop, from request to cash

```mermaid
flowchart LR
    C["👩‍🍳 Claire, customer<br/>asks for a repair<br/>(text link, no call)"] --> K["🔧 Karim, technician<br/>dictates or taps<br/>what he fixed"]
    K --> AI1["🤖 Mistral<br/>writes the visit report"]
    AI1 --> R["📏 Rules in code<br/>price it by contract"]
    R --> S["🧑‍💼 Office, 8:00<br/>approves in one list"]
    S --> C2["👩‍🍳 Claire<br/>accepts the quote,<br/>sees the invoice"]
    C2 --> M["🤖 Every Monday<br/>unpaid? Mistral writes<br/>the reminder"]
    M --> S
```

| Space | Who | What they do |
|---|---|---|
| **Espace client** | Claire Julien (Le Bistrot Sakura, a real customer of the dataset) | Asks for a repair, follows it, accepts quotes, sees invoices and the transfer reference, requests the legal leak check |
| **Espace technicien** | Karim Vincent (a real Paris technician) | Sees his day, dictates the report in French, offers the leak check on site |
| **Back-office** | The office | **À valider** (the 8:00 list), Interventions, Clients (send a customer their access by WhatsApp or SMS), Devis, Factures, Relances, Historique |

<table>
<tr>
<td width="50%"><img src="docs/screens/client.png" alt="Espace client"><br><sub><b>Espace client</b>: Claire's visit, quotes to accept, invoices.</sub></td>
<td width="50%"><img src="docs/screens/technicien.png" alt="Espace technicien"><br><sub><b>Espace technicien</b>: Karim's day; dictate the report, no typing.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/relances.png" alt="Relances"><br><sub><b>Relances</b>: 978 never-chased invoices ranked by what can still be collected; the reminder is written on open.</sub></td>
<td><img src="docs/screens/clients.png" alt="Clients"><br><sub><b>Clients</b>: look up a customer, send their access by WhatsApp or SMS.</sub></td>
</tr>
</table>

## 3. Try it in 60 seconds

1. Open **[Back-office › À valider](https://monday-joy.vercel.app/bureau)**. The first quote opens with the e-mail **Mistral writes live** from the quote data: recipient, subject, text. Edit it if you like, then **Valider l'envoi**. It appears in **Historique**.
2. Open **[Espace technicien](https://monday-joy.vercel.app/technicien)** (Karim). Pick a visit, tap **Écrire** (or **Dicter**), type *"fuite sur la pompe de vidange, pompe à remplacer, devis à faire, 40 minutes"*, then **Préparer le rapport**. Mistral fills in the report, the parts come from the catalogue, Karim confirms. Back in **À valider**, the quote and invoice are waiting, priced line by line with the contract rule shown.
3. Open **[Espace client](https://monday-joy.vercel.app/espace-client)**, click **Se connecter** (pre-filled for Claire), then **Accepter le devis** or **Nouvelle demande**. The request lands in Back-office › Interventions, marked urgent when products are inside a fridge that stopped.
4. Open **[Relances](https://monday-joy.vercel.app/bureau?vue=relances)**: filter by site or days late, open a customer, read the reminder written for them, approve it.

Nothing is hardcoded: lists, amounts and rates are queried from the dataset on each page load, and the messages are written by Mistral on request.

## 4. Business value

**For Brévane, on Monday, with the same 150 people:**
- **Faster quotes, more of them accepted.** A quote drafted the moment the visit ends and approved the next morning moves Brévane from the 32 % group toward the 42 % group.
- **Cash that is still collectable.** €804k of invoices never chased; 96 % are still paid when chased in the first month, 0 % after six months. The Monday list starts with the money that can still come in.
- **Nothing billable forgotten.** Finished jobs not yet invoiced show up before the 6-week limit.
- **A new sale on every visit.** The legal leak check, offered by the technician on site and in the customer's space (€145 HT per machine in Paris).
- **No hire, no new hardware:** a web app on the phones and PCs they already have.

**Beyond Brévane:** every company that sends a technician out (cooling, heating, lifts, kitchens, then plumbers and electricians) quotes after the visit and invoices later. The loop is the same; only the contract rules change.

## 5. AI workflow

![How we built it with AI, and how AI works in the app](docs/ai-workflow.png)

**Built in one day by a fleet of Claude Code agents** (Opus 5.5) working in parallel sessions (code, ideas, review), while the two of us tried every change live as each role and aligned it with the plan and the mockup.

**In the app, Mistral does three things, and a person decides each time:**

```mermaid
flowchart TB
    subgraph T["Technician's phone"]
      V["🎙️ Voice note, French"] --> VX["Voxtral Mini<br/>speech to text"] --> MS["Mistral Small<br/>fills the report (JSON)"] --> CK["Code: parts must exist<br/>in the catalogue"] --> TC["👤 Technician confirms"]
    end
    TC --> PR["Code: contract terms + 2026 rate card<br/>→ quote / invoice lines, rule shown per line"]
    subgraph O["Back-office"]
      PR --> AV["À valider"]
      QD["Quotes asked for"] --> QM["Mistral Small<br/>writes the quote e-mail"] --> AV
      UN["Invoices never chased"] --> RK["Code: rank by what can<br/>still be collected"] --> RM["Mistral Small<br/>writes the reminder"] --> AV
      AV --> H["👤 Office approves, edits or rejects"]
    end
    H --> LOG[("action_log<br/>every draft, edit, decision")]
    H --> CS["Espace client"]
```

- **Why Mistral:** French first, hosted in the EU.
- **What the AI never does:** set a price, decide who pays, or send anything. Prices come from code; every send needs a person; every decision is logged.

**Architecture:** Next.js 16 (App Router, server actions) on Vercel · Postgres on Supabase (raw exports of both sites loaded by `scripts/load_data.py`) · Mistral API (Voxtral Mini, Mistral Small) called from the server only · business rules in `lib/billing.ts`, `lib/collections.ts`, `lib/leakcheck.ts`.

## Security

[Fleuret](https://fleuret.ai/cassini) external exposure check on `monday-joy.vercel.app` (19 Dec 2026, 15:52 UTC): **12 of 17 checks solid**, 1 not verified, 4 to fix.

| Area | Result |
|---|---|
| Transport | ✅ Certificate valid · ✅ TLS 1.3 |
| Browser hardening | ✅ HSTS (preload) · ✅ Content Security Policy · ✅ framing blocked · ✅ nosniff · ✅ referrer policy · ✅ permissions policy (microphone only, for the report) · ✅ no version banner |
| DNS and e-mail | ⚠️ SPF · ⚠️ DMARC · ⚠️ CAA · ⚠️ second nameserver: records Vercel controls on a `vercel.app` address; they are set once the app has its own domain |

Also: API keys live only in Vercel's environment and are used server-side (the Supabase service key and the Mistral key never reach the browser), and [`/.well-known/security.txt`](https://monday-joy.vercel.app/.well-known/security.txt) says where to report a vulnerability.

## What is not built yet

- **No sending:** no e-mail or SMS provider is connected. Approvals are logged and appear in the customer's space; WhatsApp and SMS open with the text ready for a person to send.
- **No online payment:** "Payer" shows the bank-transfer reference.
- **No automatic scheduling:** a new request waits in Interventions as "À planifier".
- **Demo sign-in:** any identifier and code are accepted, so judges are never blocked.

## Run it yourself

```bash
cp .env.example .env.local          # fill in the keys
supabase db query -f db/schema.sql  # create the tables
python3 scripts/load_data.py path/to/kaoly-hackathon-2026/data
npm install && npm run dev
```

## Stack and credits

Next.js, React, Tailwind CSS, Supabase, Mistral (Voxtral Mini, Mistral Small), Vercel, Claude Code.
Fonts: Inter and JetBrains Mono (SIL Open Font License, via Fontsource).
The bear logo, the colours of the four contract plans and several layout ideas come from Kseniia's mockup, made the same day.
Data: the synthetic Brévane dataset provided by the organisers.
