#!/usr/bin/env python3
"""Load the Brévane exports into Supabase, merging Paris and Lyon into one set of tables.

Usage:  python3 scripts/load_data.py [path/to/kaoly-hackathon-2026/data] [table ...]

Paris files are clean CSV. Lyon files use ';', a BOM, French decimals ('1 140,00'),
dd/mm/yy dates and 3-letter technician initials. Everything is normalised here, once,
so the app only ever sees one format. Standard library only. Safe to run again (upserts).
"""
import csv, json, os, re, sys, urllib.request, urllib.error
from collections import Counter
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "..", "kaoly-hackathon-2026", "data")
ONLY = set(sys.argv[2:])


def read_env():
    env = dict(os.environ)
    path = os.path.join(ROOT, ".env.local")
    if os.path.exists(path):
        for line in open(path, encoding="utf-8"):
            if "=" in line and not line.startswith("#"):
                key, value = line.strip().split("=", 1)
                env.setdefault(key, value.strip('"'))
    return env


ENV = read_env()
URL = ENV["SUPABASE_URL"].rstrip("/") + "/rest/v1/"
KEY = ENV["SUPABASE_SERVICE_ROLE_KEY"]

# ---------- small parsers ----------

def rows(path, delimiter=",", encoding="utf-8"):
    with open(os.path.join(DATA, path), encoding=encoding, newline="") as f:
        return list(csv.DictReader(f, delimiter=delimiter))

def lyon_rows(path):
    return rows(path, ";", "utf-8-sig")

def text(v):
    v = (v or "").strip()
    return v or None

def integer(v):
    v = text(v)
    try:
        return int(float(v)) if v else None
    except ValueError:
        return None

def number(v):
    """'1140.5' or the French '1 140,50' -> 1140.5"""
    v = text(v)
    if not v:
        return None
    v = re.sub(r"[\s\u00a0\u202f]", "", v).replace(",", ".")
    try:
        return float(v)
    except ValueError:
        return None

def fr_date(v):
    """'02/12/24', '26/05/2025' or '01/12/2024 08:43' -> ISO date"""
    v = text(v)
    if not v:
        return None
    day = v.split(" ")[0]
    for fmt in ("%d/%m/%Y", "%d/%m/%y"):
        try:
            return datetime.strptime(day, fmt).date().isoformat()
        except ValueError:
            pass
    return None

def fr_time(v):
    v = text(v)
    if not v:
        return None
    date = fr_date(v)
    clock = v.split(" ")[1] if " " in v else "00:00"
    return f"{date}T{clock}" if date else None

# Paris files are ISO, but a few Lyon rows inside shared files keep French dates: accept both.
def iso_date(v):
    v = text(v)
    if not v:
        return None
    return v[:10] if re.match(r"\d{4}-\d{2}-\d{2}", v) else fr_date(v)

def iso_time(v):
    v = text(v)
    if not v:
        return None
    return v.replace(" ", "T") if re.match(r"\d{4}-\d{2}-\d{2}", v) else fr_time(v)

def minutes(v):
    """'1h16' or '77' -> minutes"""
    v = text(v)
    if not v:
        return None
    m = re.fullmatch(r"(\d+)h(\d+)", v)
    return int(m.group(1)) * 60 + int(m.group(2)) if m else integer(v)

def site_of(branch):
    return "lyon" if (branch or "").lower().startswith("v") else "paris"

def yes(v):
    return (v or "").strip().lower() in ("oui", "actif")

# ---------- Supabase REST upsert ----------

def upsert(table, records, batch=1000):
    if ONLY and table not in ONLY:
        return
    for start in range(0, len(records), batch):
        body = json.dumps(records[start:start + batch]).encode("utf-8")
        request = urllib.request.Request(URL + table, data=body, method="POST", headers={
            "apikey": KEY, "Authorization": "Bearer " + KEY,
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        })
        try:
            urllib.request.urlopen(request, timeout=120).read()
        except urllib.error.HTTPError as error:
            sys.exit(f"{table}: HTTP {error.code} {error.read().decode()[:400]}")
    print(f"{table:16} {len(records):6} rows")

# ---------- tables ----------

def customers():
    paris = rows("crm/clients_idf_sellsy.csv")
    spelling = {r["segment"].upper(): r["segment"] for r in paris if r["segment"]}
    out = [dict(id=r["id_client"], site="paris", name=r["raison_sociale"], chain=text(r["enseigne_groupe"]),
                segment=text(r["segment"]), address=text(r["adresse"]), postal_code=text(r["code_postal"]),
                city=text(r["ville"]), siret=re.sub(r"\D", "", r["siret"]) or None, contact=text(r["contact_principal"]),
                phone=text(r["telephone"]), email=text(r["email"]), active=yes(r["statut"])) for r in paris]
    for r in lyon_rows("crm/clients_lyon_ebp.csv"):
        category = (r["Catégorie"] or "").strip()
        out.append(dict(id=r["Code"], site="lyon", name=r["Nom"], chain=None,
                        segment=spelling.get(category.upper(), category.capitalize() or None),
                        address=text(r["Adresse 1"]), postal_code=text(r["CP"]), city=text(r["Ville"]),
                        siret=re.sub(r"\D", "", r["Siret"]) or None, contact=None, phone=text(r["Tél"]),
                        email=None, active=yes(r["Actif"])))
    upsert("customers", out)

def technicians():
    staff = rows("rh/salaries.csv")
    out = [dict(id=r["matricule"], first_name=r["prenom"], last_name=r["nom"], initials=r["initiales"],
                job_title=r["poste"], site=site_of(r["site"]), level=text(r["niveau_technique"]),
                active=not text(r["date_sortie"])) for r in staff]
    upsert("technicians", out)
    # Lyon sheets only carry initials. Map them to an employee ID when exactly one
    # Lyon field worker has those initials; otherwise leave the link empty.
    field = [r for r in staff if site_of(r["site"]) == "lyon"
             and re.match(r"(Technicien|Monteur|Chef d'équipe)", r["poste"])]
    count = Counter(r["initiales"] for r in field)
    return {r["initiales"]: r["matricule"] for r in field if count[r["initiales"]] == 1}

def contracts():
    upsert("contracts", [dict(id=r["contrat_id"], customer_id=r["client_ref"], plan=r["formule"],
                              start_date=iso_date(r["date_debut"]), end_date=iso_date(r["date_fin"]),
                              renewal=text(r["reconduction"]), annual_price=number(r["prix_annuel_ht"]),
                              equipment_count=integer(r["nb_equipements"]), status=text(r["statut"]),
                              last_renewal=iso_date(r["dernier_renouvellement"]))
                         for r in rows("contrats/contrats_maintenance.csv")])

def equipment():
    upsert("equipment", [dict(id=r["equipement_id"], customer_id=r["client_ref"], site=site_of(r["agence"]),
                              type=text(r["type"]), brand=text(r["marque"]), model=text(r["modele"]),
                              serial=text(r["numero_serie"]), installed_on=iso_date(r["date_mise_en_service"]),
                              sold_by_brevane=yes(r["vendu_par_brevane"]), refrigerant=text(r["fluide"]),
                              charge_kg=number(r["charge_kg"]), contract_id=text(r["contrat_id"]),
                              last_leak_check=iso_date(r["dernier_controle_etancheite"]),
                              location=text(r["localisation"]))
                         for r in rows("parc/parc_equipements.csv")])

def stock():
    upsert("parts", [dict(ref=r["ref"], label=r["libelle"], family=text(r["famille"]), brand=text(r["marque"]),
                          buy_price=number(r["prix_achat_ht"]), sell_price=number(r["prix_vente_ht"]))
                     for r in rows("stock/catalogue_pieces.csv")])
    # The van inventory lists a few (technician, part) pairs twice: add the quantities up.
    vans = {}
    for r in rows("stock/stock_vehicules.csv"):
        line = vans.setdefault((r["technicien"], r["ref"]), dict(technician_id=r["technicien"], part_ref=r["ref"], qty=0, kit_target=0))
        line["qty"] += integer(r["quantite"]) or 0
        line["kit_target"] = max(line["kit_target"], integer(r["quantite_cible_kit"]) or 0)
    upsert("van_stock", list(vans.values()))
    upsert("warehouse_stock", [dict(part_ref=r["ref"], qty_paris=integer(r["stock_gennevilliers"]),
                                    qty_lyon=integer(r["stock_venissieux"]),
                                    reorder_threshold=integer(r["seuil_reappro"]))
                               for r in rows("stock/stock_magasins.csv")])

def jobs():
    upsert("jobs", [dict(id=r["planif_id"], planned_date=r["date_prevue"], slot=r["creneau_prevu"],
                         site=site_of(r["agence"]), customer_id=r["client_ref"], customer_name=r["client_nom"],
                         equipment_id=text(r["equipement_id"]), type=r["type"], priority=r["priorite"],
                         technician_id=text(r["technicien"]), status=r["statut"],
                         expected_part=text(r["piece_attendue"]), origin_visit_id=text(r["intervention_origine"]),
                         dispatch_note=text(r["notes_dispatch"]))
                    for r in rows("interventions/interventions_planifiees.csv")])

LYON_TYPE = {"DEP": "depannage", "RETOUR": "revisite", "PREV": "preventive",
             "CTRL FLUIDE": "controle_etancheite", "INSTAL": "installation", "VISITE": "visite_devis"}
LYON_CHANNEL = {"TEL": "telephone", "MAIL": "email", "COMM": "commercial", "WhatsApp": "whatsapp", "WEB": "portail"}

def visits(lyon_initials):
    out = []
    for r in rows("interventions/interventions_idf.csv"):
        out.append(dict(id=r["intervention_id"], site="paris", requested_at=iso_time(r["date_demande"]),
                        channel=text(r["canal"]), customer_id=text(r["client_ref"]),
                        equipment_id=text(r["equipement_id"]), equipment_text=None, type=text(r["type"]),
                        priority=text(r["priorite"]), symptom=text(r["symptome_client"]),
                        technician_id=text(r["technicien"]), technician_raw=text(r["technicien"]),
                        started_at=iso_time(r["debut_intervention"]), visit_date=iso_date(r["debut_intervention"]),
                        travel_min=integer(r["trajet_min"]), onsite_min=integer(r["duree_sur_site_min"]),
                        status=text(r["statut"]), result=text(r["resultat"]), fault_code=text(r["code_panne"]),
                        notes=text(r["compte_rendu"]), report_source=text(r["rapport"]),
                        contract_id=text(r["contrat_id"]), origin_visit_id=text(r["intervention_origine"]),
                        entered_on=None))
    for r in lyon_rows("interventions/interventions_lyon.csv"):
        machine = text(r["Matériel"])
        is_id = bool(machine and re.fullmatch(r"EQ-\d+", machine))
        out.append(dict(id=r["N° bon"], site="lyon", requested_at=fr_time(r["Date demande"]),
                        channel=LYON_CHANNEL.get(r["Canal"]), customer_id=text(r["Code client"]),
                        equipment_id=machine if is_id else None, equipment_text=None if is_id else machine,
                        type=LYON_TYPE.get(r["Type"], text(r["Type"])), priority=text(r["Prio"]),
                        symptom=text(r["Panne signalée"]), technician_id=lyon_initials.get(r["Tech"]),
                        technician_raw=text(r["Tech"]), started_at=None, visit_date=fr_date(r["Date interv"]),
                        travel_min=None, onsite_min=minutes(r["Durée"]),
                        status=(text(r["Etat"]) or "").lower().replace(" ", "_") or None,
                        result=(text(r["Résultat"]) or "").replace(" ", "_") or None, fault_code=None,
                        notes=text(r["Observations"]), report_source="papier", contract_id=None,
                        origin_visit_id=None, entered_on=fr_date(r["Saisi le"])))
    # The Paris export holds 326 visits twice (identical rows, re-keyed paper slips): keep one.
    unique = {v["id"]: v for v in out}
    print(f"visits: dropped {len(out) - len(unique)} exact duplicate rows")
    upsert("visits", list(unique.values()))
    upsert("visit_parts", [dict(id=i, visit_id=r["intervention_id"], part_ref=r["ref_piece"],
                                qty=integer(r["quantite"]), source=text(r["origine"]))
                           for i, r in enumerate(rows("interventions/pieces_utilisees.csv"), start=1)])

def money():
    out = [dict(id=r["numero"], site="paris", invoice_date=iso_date(r["date_facture"]), customer_id=text(r["client_ref"]),
                kind=text(r["nature"]), visit_id=text(r["intervention_id"]), contract_id=text(r["contrat_id"]),
                amount_ht=number(r["montant_ht"]), amount_ttc=number(r["montant_ttc"]),
                due_date=iso_date(r["date_echeance"]), paid_on=iso_date(r["date_reglement"]),
                reminders=integer(r["nb_relances"]) or 0) for r in rows("finance/factures_idf_sage.csv")]
    for r in lyon_rows("finance/factures_lyon_ebp.csv"):
        out.append(dict(id=r["N° pièce"], site="lyon", invoice_date=fr_date(r["Date"]), customer_id=text(r["Code client"]),
                        kind=(text(r["Nature"]) or "").lower() or None, visit_id=text(r["Réf. bon"]), contract_id=None,
                        amount_ht=number(r["Total HT"]), amount_ttc=number(r["Total TTC"]),
                        due_date=fr_date(r["Echéance"]), paid_on=fr_date(r["Réglée le"]),
                        reminders=integer(r["Relances"]) or 0))
    upsert("invoices", out)
    upsert("quotes", [dict(id=r["devis_id"], site=site_of(r["agence"]), customer_id=text(r["client_ref"]),
                           requested_on=iso_date(r["date_demande"]), sent_on=iso_date(r["date_envoi"]),
                           source=text(r["origine"]), subject=text(r["objet"]), amount_ht=number(r["montant_ht"]),
                           status=text(r["statut"]), answered_on=iso_date(r["date_reponse"]),
                           drafted_by=text(r["redige_par"]), visit_id=text(r["intervention_liee"]))
                      for r in rows("commerce/devis.csv")])


if __name__ == "__main__":
    customers()
    lyon_initials = technicians()
    contracts()
    equipment()
    stock()
    jobs()
    visits(lyon_initials)
    money()
    print("done")
