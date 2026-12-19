-- Brévane 2.0: one set of tables for Paris (Sellsy / Sage / field app) and Lyon (EBP / paper).
-- Reference tables are filled by scripts/load_data.py from the organisers' raw exports.
-- The last three tables are written by the app itself.

-- ---------- Reference data (from the Brévane exports) ----------

create table if not exists customers (
  id          text primary key,          -- CLI-xxxxx (Paris) or 411LYxxxx (Lyon)
  site        text not null,             -- 'paris' | 'lyon'
  name        text not null,
  chain       text,
  segment     text,
  address     text,
  postal_code text,
  city        text,
  siret       text,                      -- digits only, spaces stripped
  contact     text,
  phone       text,
  email       text,
  active      boolean
);

create table if not exists technicians (
  id         text primary key,           -- employee ID (matricule), e.g. E061
  first_name text,
  last_name  text,
  initials   text,                       -- Lyon paper sheets only carry these
  job_title  text,
  site       text,                       -- 'paris' | 'lyon'
  level      text,
  active     boolean
);

create table if not exists contracts (
  id              text primary key,
  customer_id     text,
  plan            text,                  -- Essentiel | Confort | Premium
  start_date      date,
  end_date        date,
  renewal         text,                  -- expresse | tacite
  annual_price    numeric,
  equipment_count int,
  status          text,                  -- actif | échu non renouvelé | résilié
  last_renewal    date
);

create table if not exists equipment (
  id              text primary key,      -- EQ-xxxxxx
  customer_id     text,
  site            text,
  type            text,
  brand           text,
  model           text,
  serial          text,
  installed_on    date,
  sold_by_brevane boolean,
  refrigerant     text,
  charge_kg       numeric,
  contract_id     text,                  -- the authoritative link machine -> contract
  last_leak_check date,
  location        text
);

create table if not exists parts (
  ref        text primary key,
  label      text,
  family     text,
  brand      text,
  buy_price  numeric,
  sell_price numeric
);

create table if not exists van_stock (
  technician_id text,
  part_ref      text,
  qty           int,
  kit_target    int,                     -- the 2019 kit target
  primary key (technician_id, part_ref)
);

create table if not exists warehouse_stock (
  part_ref          text primary key,
  qty_paris         int,
  qty_lyon          int,
  reorder_threshold int
);

-- Two years of past visits, both sites, same columns.
create table if not exists visits (
  id              text primary key,      -- INT-IDF-... or LYyy-...
  site            text not null,
  requested_at    timestamp,
  channel         text,
  customer_id     text,
  equipment_id    text,
  equipment_text  text,                  -- Lyon free text when no machine ID was written
  type            text,
  priority        text,
  symptom         text,
  technician_id   text,                  -- null when Lyon initials are ambiguous
  technician_raw  text,
  started_at      timestamp,             -- Paris only: Lyon sheets have no time
  visit_date      date,
  travel_min      int,
  onsite_min      int,
  status          text,
  result          text,
  fault_code      text,
  notes           text,
  report_source   text,                  -- app | papier
  contract_id     text,
  origin_visit_id text,
  entered_on      date                   -- Lyon: when the paper sheet was typed in
);

create table if not exists visit_parts (
  id       bigint primary key,
  visit_id text,
  part_ref text,
  qty      int,
  source   text                          -- magasin | vehicule
);

-- The live work queue: visits planned for 1-5 December 2026.
create table if not exists jobs (
  id              text primary key,      -- PLAN-2026-xxxx
  planned_date    date,
  slot            text,
  site            text,
  customer_id     text,
  customer_name   text,
  equipment_id    text,
  type            text,
  priority        text,
  technician_id   text,
  status          text,
  expected_part   text,
  origin_visit_id text,
  dispatch_note   text
);

create table if not exists invoices (
  id           text primary key,
  site         text,
  invoice_date date,
  customer_id  text,
  kind         text,
  visit_id     text,
  contract_id  text,
  amount_ht    numeric,
  amount_ttc   numeric,
  due_date     date,
  paid_on      date,
  reminders    int
);

create table if not exists quotes (
  id           text primary key,
  site         text,
  customer_id  text,
  requested_on date,
  sent_on      date,
  source       text,
  subject      text,
  amount_ht    numeric,
  status       text,
  answered_on  date,
  drafted_by   text,
  visit_id     text
);

-- ---------- Written by the app ----------

-- What the technician said at the end of a job, and what the AI understood.
create table if not exists visit_reports (
  id             bigint generated always as identity primary key,
  job_id         text references jobs(id),
  technician_id  text,
  input_mode     text,                   -- voice | text
  transcript     text,
  outcome        text,                   -- resolu | piece_a_commander | non_resolu | devis_a_faire
  summary        text,
  labour_minutes int,
  parts          jsonb,                  -- [{ref, label, qty, from_van}]
  follow_up      text,
  ai_model       text,
  created_at     timestamptz default now()
);

-- Invoice and quote drafts. Nothing leaves the company until a person approves.
create table if not exists drafts (
  id          bigint generated always as identity primary key,
  kind        text not null,             -- invoice | quote
  report_id   bigint references visit_reports(id),
  job_id      text,
  customer_id text,
  plan        text,                      -- contract plan the rules were applied with
  lines       jsonb,                     -- [{label, qty, unit_price, total, billed, reason}]
  total_ht    numeric,
  vat         numeric,
  total_ttc   numeric,
  rule_notes  jsonb,
  status      text default 'draft',      -- draft | approved | rejected
  decided_by  text,
  decided_at  timestamptz,
  created_at  timestamptz default now()
);

create table if not exists action_log (
  id     bigint generated always as identity primary key,
  at     timestamptz default now(),
  actor  text,
  action text,
  target text,
  detail jsonb
);

-- ---------- Indexes ----------
create index if not exists jobs_day_tech        on jobs (planned_date, technician_id);
create index if not exists visits_customer      on visits (customer_id);
create index if not exists visits_equipment     on visits (equipment_id);
create index if not exists visits_origin        on visits (origin_visit_id);
create index if not exists visit_parts_visit    on visit_parts (visit_id);
create index if not exists equipment_customer   on equipment (customer_id);
create index if not exists contracts_customer   on contracts (customer_id);
create index if not exists invoices_visit       on invoices (visit_id);
create index if not exists invoices_customer    on invoices (customer_id);

-- ---------- Access ----------
-- Row level security on, no policies: only the server (service role key) can read or write.
alter table customers       enable row level security;
alter table technicians     enable row level security;
alter table contracts       enable row level security;
alter table equipment       enable row level security;
alter table parts           enable row level security;
alter table van_stock       enable row level security;
alter table warehouse_stock enable row level security;
alter table visits          enable row level security;
alter table visit_parts     enable row level security;
alter table jobs            enable row level security;
alter table invoices        enable row level security;
alter table quotes          enable row level security;
alter table visit_reports   enable row level security;
alter table drafts          enable row level security;
alter table action_log      enable row level security;

-- What the customer says about the breakdown, on their ticket page.
-- Filled in by the customer from the tracking link, or by the person who takes their call.
create table if not exists ticket_details (
  job_id     text primary key references jobs(id),
  symptom    text,
  stock      text,                       -- are there products inside?
  since      text,
  note       text,
  filled_by  text,                       -- client | bureau
  updated_at timestamptz default now()
);
alter table ticket_details enable row level security;

-- ---------- Office tabs: collections, work to invoice, new requests ----------
-- The exports stop on 1 December 2026: that day is "today" for every delay computed below.
-- security_invoker: the views obey the row level security of their tables, so only the server reads them.

-- A ticket created from a new request has no technician yet (status 'a_planifier').
alter table jobs add column if not exists channel    text;
alter table jobs add column if not exists created_at timestamptz;

-- Customers who wrote to accounting that an invoice is wrong (from the compta@ mailbox).
create table if not exists invoice_disputes (
  invoice_id  text primary key,
  received_on date,
  sender      text,
  message     text
);
alter table invoice_disputes enable row level security;

-- Unpaid invoices past their due date, one row per customer.
create or replace view receivables with (security_invoker = true) as
with open as (
  select id, customer_id, site, amount_ttc, coalesce(reminders, 0) as reminders, (date '2026-12-01' - due_date) as days_late
  from invoices
  where paid_on is null and due_date < date '2026-12-01' and customer_id is not null
), best_plan as (
  select customer_id, min(case plan when 'Premium' then 1 when 'Confort' then 2 else 3 end) as rank
  from contracts where status = 'actif' group by customer_id
)
select o.customer_id, max(o.site) as site, c.name, c.chain, c.city,
       case p.rank when 1 then 'Premium' when 2 then 'Confort' when 3 then 'Essentiel' end as plan,
       count(*)::int as invoices, sum(o.amount_ttc)::float8 as total_ttc,
       max(o.days_late)::int as oldest_days, max(o.reminders)::int as max_reminders,
       (count(*) filter (where o.reminders = 0))::int as never_reminded,
       coalesce(sum(o.amount_ttc) filter (where o.reminders = 0), 0)::float8 as never_reminded_ttc,
       (count(*) filter (where o.days_late > 90))::int as over_90,
       coalesce(sum(o.amount_ttc) filter (where o.days_late > 90), 0)::float8 as over_90_ttc,
       (count(d.invoice_id))::int as disputed
from open o
left join customers c on c.id = o.customer_id
left join best_plan p on p.customer_id = o.customer_id
left join invoice_disputes d on d.invoice_id = o.id
group by o.customer_id, c.name, c.chain, c.city, p.rank;

-- Finished visits of the last six weeks that no invoice refers to.
-- Paris visits carry their contract; Lyon paper slips do not, so the customer's active contract is used.
create or replace view unbilled_visits with (security_invoker = true) as
with best_plan as (
  select customer_id, min(case plan when 'Premium' then 1 when 'Confort' then 2 else 3 end) as rank
  from contracts where status = 'actif' group by customer_id
)
select v.id, v.site, v.customer_id, c.name as customer_name, c.city, v.type, v.visit_date,
       coalesce(v.onsite_min, 0) as onsite_min, v.technician_id, v.technician_raw, v.notes, v.equipment_text,
       coalesce(ct.plan, case when v.site = 'lyon' then (case p.rank when 1 then 'Premium' when 2 then 'Confort' when 3 then 'Essentiel' end) end) as plan,
       (42 - (date '2026-12-01' - v.visit_date))::int as days_left,
       coalesce((select jsonb_agg(jsonb_build_object('ref', vp.part_ref, 'label', pa.label, 'qty', vp.qty, 'sell_price', pa.sell_price))
                 from visit_parts vp join parts pa on pa.ref = vp.part_ref where vp.visit_id = v.id), '[]'::jsonb) as parts
from visits v
left join customers c on c.id = v.customer_id
left join contracts ct on ct.id = v.contract_id
left join best_plan p on p.customer_id = v.customer_id
where v.status = 'terminee' and v.type in ('depannage', 'revisite', 'preventive')
  and v.visit_date > date '2026-12-01' - 42 and v.visit_date < date '2026-12-01'
  and not exists (select 1 from invoices i where i.visit_id = v.id);
