"""Holt Arbeitsmarktdaten der Statistik der Bundesagentur für Arbeit (BA) und
schreibt data/history.json (Archiv) und public/data.json (für Website und Widget).

Quellen (Details und was bei geänderten URLs zu tun ist: README.md):
  - Gesamtwerte Deutschland: BA-API, Tabellen EckwerteZeitreiheALOD und
    EckwerteZeitreiheSTEAD (CSV, komplette Monatsreihe ab 2007).
  - Berufsgruppe 434 (KldB 2010): monatliche Excel-Tabelle
    "Arbeitsmarkt nach Berufen (KldB 2010)", Blatt 1.1 (Deutschland).

Grundsatz: Passt etwas am Format nicht zu dem, was dieses Skript erwartet,
bricht es mit einer klaren Fehlermeldung ab (Exit-Code 2) und schreibt nichts.
Lieber keine neuen Zahlen als falsche.

Aufruf:  python scripts/update.py
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

import openpyxl

# ---------------------------------------------------------------- Konfiguration

ROOT = Path(__file__).resolve().parent.parent
HISTORY_PATH = ROOT / "data" / "history.json"
OUTPUT_PATH = ROOT / "public" / "data.json"

API_CSV_BASE = "https://statistik-dr.arbeitsagentur.de/bifrontend/bids-api/ct/v1/tableFetch/csv/"
API_TABLE_UNEMPLOYED = "EckwerteZeitreiheALOD"
API_COLUMN_UNEMPLOYED = "Arbeitslose"
API_TABLE_VACANCIES = "EckwerteZeitreiheSTEAD"
API_COLUMN_VACANCIES = "Bestand Arbeitsstellen"

# {ym} = Berichtsmonat als JJJJMM, z. B. 202611
BERUFE_URL = (
    "https://statistik.arbeitsagentur.de/Statistikdaten/Detail/{ym}/iiia4/"
    "berufe-heft-kldb2010/berufe-heft-kldb2010-dwol-0-{ym}-xlsx.xlsx"
    "?__blob=publicationFile&v=1"
)
BERUFE_SHEET = "1.1"  # Deutschland, alle Anforderungsniveaus
KLDB_CODE = "434"
KLDB_NAME = "Softwareentwicklung und Programmierung"

SERIES_START = "2025-11"   # erster Monat der Reihe; die Reihe wächst ab hier jeden Monat
MAX_LAG_MONTHS = 2         # älter als das ist die neueste Berufe-Datei -> Fehler
CROSSCHECK_TOLERANCE = 0.005  # Excel "Insgesamt" vs. API, relativ (API rundet auf 10)

SCHEMA_VERSION = 1
USER_AGENT = "jobmarkt-updater/1.0"
TIMEOUT = 60
DOWNLOAD_PAUSE = 5  # Sekunden zwischen zwei Excel-Downloads

MONTH_NAMES = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli",
               "August", "September", "Oktober", "November", "Dezember"]


class FormatError(Exception):
    """Die Quelle sieht anders aus als erwartet."""


class NotPublished(Exception):
    """Die Datei für diesen Monat gibt es (noch) nicht."""


# ---------------------------------------------------------------- Hilfsfunktionen

def ym_add(ym: str, months: int) -> str:
    """'2026-11' + 2 -> '2027-01'"""
    y, m = map(int, ym.split("-"))
    idx = y * 12 + (m - 1) + months
    return f"{idx // 12:04d}-{idx % 12 + 1:02d}"


def ym_range_back(newest: str, count: int) -> list[str]:
    """Die letzten `count` Monate bis einschließlich `newest`, aufsteigend."""
    return [ym_add(newest, -i) for i in range(count - 1, -1, -1)]


def ym_range(first: str, last: str) -> list[str]:
    """Alle Monate von `first` bis einschließlich `last`, aufsteigend."""
    out = []
    while first <= last:
        out.append(first)
        first = ym_add(first, 1)
    return out


def parse_german_month(text: str) -> str:
    """'November 2026' -> '2026-11'"""
    parts = text.strip().split()
    if len(parts) != 2 or parts[0] not in MONTH_NAMES or not parts[1].isdigit():
        raise FormatError(f"Unbekanntes Monatsformat: {text!r}")
    return f"{int(parts[1]):04d}-{MONTH_NAMES.index(parts[0]) + 1:02d}"


def http_get(url: str, attempts: int = 4) -> tuple[bytes, str]:
    """GET mit Wiederholung: der BA-Server bricht Verbindungen gelegentlich ab."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                return resp.read(), resp.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise NotPublished(url) from None
            if (e.code < 500 and e.code != 429) or attempt == attempts:
                raise
            retry_after = e.headers.get("Retry-After", "")
            wait = int(retry_after) if retry_after.isdigit() else 30 * attempt
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            if attempt == attempts:
                raise
            wait = 10 * attempt
        wait = min(wait, 300)
        print(f"  Abruf fehlgeschlagen, neuer Versuch in {wait} s: {url}", file=sys.stderr)
        time.sleep(wait)
    raise AssertionError("unreachable")


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def pct(new: int, old: int | None) -> float | None:
    if not old:
        return None
    return round((new - old) / old * 100, 1)


def change(new: int, old: int | None) -> dict | None:
    if old is None:
        return None
    return {"abs": new - old, "pct": pct(new, old)}


# ---------------------------------------------------------------- BA-API (Gesamtwerte)

def fetch_api_series(table: str, column: str) -> dict[str, int]:
    """Liest eine Eckwerte-Zeitreihe (CSV) und gibt {JJJJ-MM: Wert} zurück."""
    url = API_CSV_BASE + table
    try:
        raw, _ = http_get(url)
    except NotPublished:
        raise FormatError(f"API-Tabelle {table} nicht gefunden (404): {url}") from None
    text = raw.decode("utf-8-sig")
    lines = text.splitlines()

    if not any(l.replace(" ", "").startswith("Region:;Deutschland") for l in lines[:10]):
        raise FormatError(f"{table}: Zeile 'Region:; Deutschland' fehlt im Kopf.")

    header_idx = next((i for i, l in enumerate(lines) if l.startswith("Berichtsmonat;")), None)
    if header_idx is None:
        raise FormatError(f"{table}: Kopfzeile 'Berichtsmonat;…' nicht gefunden.")

    rows = list(csv.reader(io.StringIO("\n".join(lines[header_idx:])), delimiter=";"))
    header = [h.strip() for h in rows[0]]
    if column not in header:
        raise FormatError(f"{table}: Spalte {column!r} fehlt. Gefunden: {header}")
    col = header.index(column)

    series: dict[str, int] = {}
    for row in rows[1:]:
        if not row or not row[0].strip() or row[0].startswith("©"):
            break  # Tabellenende (Leerzeile oder Quellenvermerk)
        month = parse_german_month(row[0])
        value = row[col].strip()
        if not value.isdigit():
            raise FormatError(f"{table}: Kein ganzzahliger Wert für {month}: {value!r}")
        series[month] = int(value)

    if len(series) < 24:
        raise FormatError(f"{table}: Nur {len(series)} Monate geliefert, erwartet ist die ganze Reihe.")
    newest = max(series)
    for m in ym_range_back(newest, 24):
        if m not in series:
            raise FormatError(f"{table}: Monat {m} fehlt in der Reihe.")
    return series


def check_total_plausible(name: str, series: dict[str, int], low: int, high: int) -> None:
    for month, value in series.items():
        if month >= "2020-01" and not (low <= value <= high):
            raise FormatError(f"{name} {month} = {value} liegt außerhalb von {low}–{high}.")


# ---------------------------------------------------------------- Excel (Berufsgruppe 434)

def _is_month(cell, ym: str) -> bool:
    return isinstance(cell, dt.datetime) and f"{cell.year:04d}-{cell.month:02d}" == ym


def parse_berufe_xlsx(path: str, ym: str) -> dict:
    """Liest Blatt 1.1 und gibt die Werte für KldB 434 und 'Insgesamt' zurück."""
    try:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception as e:
        raise FormatError(f"{ym}: Excel-Datei lässt sich nicht öffnen: {e}") from None
    try:
        if BERUFE_SHEET not in wb.sheetnames:
            raise FormatError(f"{ym}: Blatt {BERUFE_SHEET!r} fehlt. Vorhanden: {wb.sheetnames[:8]}…")
        rows = [tuple(r) for r in wb[BERUFE_SHEET].iter_rows(max_row=2000, max_col=19, values_only=True)]
    finally:
        wb.close()

    def cell(r, c):
        return rows[r][c] if r < len(rows) and c < len(rows[r]) else None

    # Kopf: Region und Berichtsmonat
    if not any(cell(r, 0) == "Deutschland" for r in range(10)):
        raise FormatError(f"{ym}: Blatt {BERUFE_SHEET} ist nicht 'Deutschland'.")
    if not any(_is_month(cell(r, 0), ym) for r in range(10)):
        raise FormatError(f"{ym}: Berichtsmonat im Blattkopf passt nicht zu {ym}.")

    # Spaltenköpfe. Erwartet (0-basiert): D=3 Arbeitslose Bestand aktuell, E=4 Vorjahr,
    # L=11 Gemeldete Arbeitsstellen Bestand aktuell, M=12 Vorjahr
    h = next((r for r in range(30) if cell(r, 3) == "Arbeitslose"), None)
    if h is None:
        raise FormatError(f"{ym}: Spaltenkopf 'Arbeitslose' (Spalte D) nicht gefunden.")
    prev = ym_add(ym, -12)
    expected = [
        (h, 11, "Gemeldete Arbeitsstellen"),
        (h + 1, 3, "Bestand"),
        (h + 1, 11, "Bestand"),
    ]
    for r, c, text in expected:
        if cell(r, c) != text:
            raise FormatError(f"{ym}: Zeile {r + 1}, Spalte {c + 1}: erwartet {text!r}, gefunden {cell(r, c)!r}.")
    for c, month in [(3, ym), (4, prev), (11, ym), (12, prev)]:
        if not _is_month(cell(h + 3, c), month):
            raise FormatError(f"{ym}: Zeile {h + 4}, Spalte {c + 1}: erwartet Datum {month}, gefunden {cell(h + 3, c)!r}.")

    def find_row(a, b, label):
        hits = [r for r in rows if r and r[0] == a and (b is None or r[1] == b) and r[2] == "Gesamt"]
        if len(hits) != 1:
            raise FormatError(f"{ym}: Zeile {label} {len(hits)}-mal gefunden, erwartet genau einmal.")
        return hits[0]

    def values(row, label):
        out = {"unemployed": row[3], "unemployed_prev_year": row[4],
               "vacancies": row[11], "vacancies_prev_year": row[12]}
        for k, v in out.items():
            if not isinstance(v, int) or isinstance(v, bool) or v < 0:
                raise FormatError(f"{ym}: {label} {k} ist keine Zahl: {v!r}")
        return out

    total = values(find_row("Insgesamt", None, "'Insgesamt'"), "Insgesamt")
    software = values(find_row(KLDB_CODE, KLDB_NAME, f"'{KLDB_CODE} {KLDB_NAME}'"), KLDB_CODE)

    # Plausibilität: grobe Bereiche, damit verrutschte Spalten auffallen
    for k, lo, hi in [("unemployed", 1_000, 200_000), ("vacancies", 100, 100_000)]:
        if not lo <= software[k] <= hi:
            raise FormatError(f"{ym}: {KLDB_CODE} {k} = {software[k]} liegt außerhalb von {lo}–{hi}.")
    for k, lo, hi in [("unemployed", 1_000_000, 10_000_000), ("vacancies", 100_000, 3_000_000)]:
        if not lo <= total[k] <= hi:
            raise FormatError(f"{ym}: Insgesamt {k} = {total[k]} liegt außerhalb von {lo}–{hi}.")

    return {"software": software, "total": total}


def fetch_berufe_month(ym: str) -> dict:
    url = BERUFE_URL.format(ym=ym.replace("-", ""))
    raw, ctype = http_get(url)  # NotPublished bei 404
    if not raw.startswith(b"PK"):
        raise FormatError(f"{ym}: URL liefert keine Excel-Datei (Content-Type {ctype!r}): {url}")
    fd, tmp = tempfile.mkstemp(suffix=".xlsx")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(raw)
        result = parse_berufe_xlsx(tmp, ym)
    finally:
        os.unlink(tmp)
    result["url"] = url
    return result


# ---------------------------------------------------------------- Ablauf

def load_history() -> dict:
    if HISTORY_PATH.exists():
        h = json.loads(HISTORY_PATH.read_text(encoding="utf-8"))
        if h.get("schema_version") != SCHEMA_VERSION:
            raise FormatError(f"history.json hat schema_version {h.get('schema_version')}, erwartet {SCHEMA_VERSION}.")
        return h
    return {
        "schema_version": SCHEMA_VERSION,
        "description": "Archiv der Monatswerte. software: KldB 434 aus der BA-Tabelle nach Berufen; "
                       "total: Deutschland aus der BA-API. Wird von scripts/update.py gepflegt.",
        "software": {},
        "total": {},
    }


def update_history(history: dict, today: dt.date) -> list[str]:
    log: list[str] = []

    # 1) Gesamtwerte aus der API
    alo = fetch_api_series(API_TABLE_UNEMPLOYED, API_COLUMN_UNEMPLOYED)
    stea = fetch_api_series(API_TABLE_VACANCIES, API_COLUMN_VACANCIES)
    check_total_plausible("Arbeitslose gesamt", alo, 1_000_000, 10_000_000)
    check_total_plausible("Stellen gesamt", stea, 100_000, 3_000_000)
    api_newest = min(max(alo), max(stea))
    # ab 12 Monate vor dem Reihenstart, damit jeder Monat einen Vorjahreswert hat
    for m in ym_range(ym_add(SERIES_START, -12), api_newest):
        if m not in alo or m not in stea:
            raise FormatError(f"API: Monat {m} fehlt in einer der Reihen.")
        entry = {"unemployed": alo[m], "vacancies": stea[m]}
        if history["total"].get(m) != entry:
            log.append(f"total {m}: {history['total'].get(m)} -> {entry}")
            history["total"][m] = entry
    log.append(f"API: neuester Monat {api_newest}")

    # 2) Berufsgruppe 434 aus den Excel-Dateien (nur fehlende Monate laden)
    current = f"{today.year:04d}-{today.month:02d}"
    for ym in ym_range(SERIES_START, current):
        if ym in history["software"]:
            continue
        time.sleep(DOWNLOAD_PAUSE)  # schont den BA-Server (sonst HTTP 429)
        try:
            res = fetch_berufe_month(ym)
        except NotPublished:
            log.append(f"434 {ym}: noch nicht veröffentlicht (404)")
            continue
        # Abgleich mit der API: gleiche Grundgesamtheit, API rundet auf 10
        if ym in alo and ym in stea:
            for k, api in [("unemployed", alo[ym]), ("vacancies", stea[ym])]:
                xl = res["total"][k]
                if abs(xl - api) / api > CROSSCHECK_TOLERANCE:
                    raise FormatError(
                        f"{ym}: 'Insgesamt' {k} in Excel ({xl}) weicht von der API ({api}) um mehr als "
                        f"{CROSSCHECK_TOLERANCE:.1%} ab. Falsche Zeile oder Spalte?")
        s = res["software"]
        history["software"][ym] = {**s, "source_url": res["url"], "fetched_at": now_iso()}
        log.append(f"434 {ym}: Arbeitslose {s['unemployed']}, Stellen {s['vacancies']}")

    if not history["software"]:
        raise FormatError("Keine einzige Berufe-Datei gefunden. Hat sich das URL-Schema geändert? (siehe README)")
    newest = max(history["software"])
    if newest < ym_add(current, -MAX_LAG_MONTHS):
        raise FormatError(
            f"Neueste Berufe-Datei ist von {newest}, heute ist {today}. "
            "Wahrscheinlich hat sich die Download-URL geändert (siehe README).")

    history["software"] = dict(sorted(history["software"].items()))
    history["total"] = dict(sorted(history["total"].items()))
    return log


def build_series(label: str, extra: dict, data: dict[str, dict], prev_year_from_row: bool) -> dict:
    newest = max(data)
    months = [m for m in sorted(data) if m >= SERIES_START]
    cur = data[newest]
    prev_month = data.get(ym_add(newest, -1))
    prev_year = data.get(ym_add(newest, -12))

    latest = {"month": newest}
    for k in ("unemployed", "vacancies"):
        py = prev_year[k] if prev_year else None
        if py is None and prev_year_from_row:
            py = cur.get(f"{k}_prev_year")
        latest[k] = {
            "value": cur[k],
            "change_prev_month": change(cur[k], prev_month[k] if prev_month else None),
            "change_prev_year": change(cur[k], py),
        }
    return {
        "label": label,
        **extra,
        "data_as_of": newest,
        "months": [{"month": m, "unemployed": data[m]["unemployed"], "vacancies": data[m]["vacancies"]}
                   for m in months],
        "latest": latest,
    }


def build_output(history: dict) -> dict:
    software = build_series("Softwareentwicklung und Programmierung", {"kldb2010": KLDB_CODE},
                            history["software"], prev_year_from_row=True)
    total = build_series("Deutschland insgesamt", {}, history["total"], prev_year_from_row=False)
    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": None,  # wird beim Schreiben gesetzt
        "data_as_of": min(software["data_as_of"], total["data_as_of"]),
        "source": {
            "name": "Statistik der Bundesagentur für Arbeit",
            "url": "https://statistik.arbeitsagentur.de",
            "note": "Bestandswerte: Arbeitslose und gemeldete Arbeitsstellen. "
                    "Veränderungen (change_*) sind eigene Berechnungen.",
        },
        "series": {"software": software, "total": total},
    }


def write_json_if_changed(path: Path, data: dict, stamp_key: str | None = None) -> bool:
    """Schreibt nur, wenn sich der Inhalt (ohne Zeitstempel) geändert hat."""
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
    if stamp_key:
        if old is not None and {**old, stamp_key: None} == {**data, stamp_key: None}:
            return False
        data = {**data, stamp_key: now_iso()}
    elif old == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return True


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    try:
        history = load_history()
        log = update_history(history, dt.date.today())
        output = build_output(history)
    except FormatError as e:
        print(f"FEHLER (Format): {e}", file=sys.stderr)
        print("Es wurde nichts geschrieben. Siehe README, Abschnitt 'Wenn die BA etwas ändert'.", file=sys.stderr)
        return 2
    except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
        print(f"FEHLER (Netzwerk): {e}", file=sys.stderr)
        return 1

    for line in log:
        print(line)
    changed_h = write_json_if_changed(HISTORY_PATH, history)
    changed_o = write_json_if_changed(OUTPUT_PATH, output, stamp_key="generated_at")
    print(f"history.json {'aktualisiert' if changed_h else 'unverändert'}, "
          f"data.json {'aktualisiert' if changed_o else 'unverändert'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
