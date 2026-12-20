# Jobmarkt: Softwareentwicklung in Deutschland

Statische Website, die die letzten 12 Monate des deutschen Arbeitsmarkts zeigt:

- **Softwareentwicklung und Programmierung** (KldB 2010, Berufsgruppe 434): Arbeitslose und gemeldete offene Stellen
- **Deutschland insgesamt**: Arbeitslose und gemeldete offene Stellen

Seite: https://kungfubrot.github.io/jobmarkt/
Rohdaten (z. B. für ein Android-Widget): https://kungfubrot.github.io/jobmarkt/data.json

Daten: [Statistik der Bundesagentur für Arbeit](https://statistik.arbeitsagentur.de). Veränderungen zum Vormonat und Vorjahr sowie die Zahl der Arbeitslosen je Stelle sind eigene Berechnungen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `scripts/update.py` | Holt die Daten, prüft das Format, schreibt `data/history.json` und `public/data.json` |
| `data/history.json` | Archiv aller bisher geholten Monatswerte (wächst monatlich) |
| `public/` | Die Website: `index.html`, `style.css`, `app.js`, `data.json`. Kein Build-Schritt, Chart.js kommt von cdn.jsdelivr.net |
| `.github/workflows/update.yml` | Aktualisiert die Daten automatisch und deployt die Seite auf GitHub Pages |

Lokal ausprobieren:

```sh
pip install -r requirements.txt
python scripts/update.py
python -m http.server 8000 --directory public   # dann http://localhost:8000
```

## Datenquellen

### Deutschland insgesamt: BA-API (Eckwerte-Zeitreihen)

Dokumentation: [statistik.arbeitsagentur.de → Service → API](https://statistik.arbeitsagentur.de/DE/Navigation/Service/API/API-Start-Nav.html)

| Reihe | URL | Spalte |
|---|---|---|
| Arbeitslose | `https://statistik-dr.arbeitsagentur.de/bifrontend/bids-api/ct/v1/tableFetch/csv/EckwerteZeitreiheALOD` | `Arbeitslose` |
| Gemeldete Stellen | `https://statistik-dr.arbeitsagentur.de/bifrontend/bids-api/ct/v1/tableFetch/csv/EckwerteZeitreiheSTEAD` | `Bestand Arbeitsstellen` |

Die CSV-Dateien enthalten die komplette Monatsreihe ab Januar 2007 (neueste zuerst). Die Werte sind auf Vielfache von 10 gerundet. Die API hat keine Aufschlüsselung nach Berufen.

### Softwareentwicklung (KldB 434): Excel-Tabelle „Arbeitsmarkt nach Berufen“

Übersicht aller Monate: [Einzelheftsuche „Arbeitsmarkt nach Berufen (KldB 2010) – Deutschland, West/Ost und Länder (Monatszahlen)“](https://statistik.arbeitsagentur.de/SiteGlobals/Forms/Suche/Einzelheftsuche/Einzelheftsuche_Formular.html?nn=32364&topic_f=berufe-heft-kldb2010)

Download-URL je Berichtsmonat (`JJJJMM`, z. B. `202611`):

```
https://statistik.arbeitsagentur.de/Statistikdaten/Detail/JJJJMM/iiia4/berufe-heft-kldb2010/berufe-heft-kldb2010-dwol-0-JJJJMM-xlsx.xlsx?__blob=publicationFile&v=1
```

Gelesen wird Blatt `1.1` (Deutschland, alle Anforderungsniveaus), Zeile `434 | Softwareentwicklung und Programmierung | Gesamt`:

| Spalte | Inhalt |
|---|---|
| D | Arbeitslose, Bestand, Berichtsmonat |
| E | Arbeitslose, Bestand, Vorjahresmonat |
| L | Gemeldete Arbeitsstellen, Bestand, Berichtsmonat |
| M | Gemeldete Arbeitsstellen, Bestand, Vorjahresmonat |

Arbeitslose werden hier nach ihrem **Zielberuf** gezählt. Jede Datei hat rund 5 MB; das Skript lädt nur Monate, die noch nicht in `data/history.json` stehen. Beim ersten Lauf holt es die letzten 13 Monate nach.

## Schema von `public/data.json`

Version 1. Bei inkompatiblen Änderungen wird `schema_version` erhöht; neue Felder können ohne Versionswechsel dazukommen.

```jsonc
{
  "schema_version": 1,
  "generated_at": "2026-12-20T11:41:17Z", // UTC; ändert sich nur, wenn sich Daten ändern
  "data_as_of": "2026-11",                // jüngster Berichtsmonat, den beide Reihen haben
  "source": {
    "name": "Statistik der Bundesagentur für Arbeit",
    "url": "https://statistik.arbeitsagentur.de",
    "note": "…"
  },
  "series": {
    "software": {                         // KldB 2010, Berufsgruppe 434
      "label": "Softwareentwicklung und Programmierung",
      "kldb2010": "434",
      "data_as_of": "2026-11",
      "months": [                         // aufsteigend, bis zu 13 Monate
        { "month": "2025-11", "unemployed": 18842, "vacancies": 1856 }
      ],
      "latest": {
        "month": "2026-11",
        "unemployed": {
          "value": 20723,
          "change_prev_month": { "abs": -421, "pct": -2.0 },  // eigene Berechnung
          "change_prev_year":  { "abs": 1881, "pct": 10.0 }   // eigene Berechnung
        },
        "vacancies": { "value": 1769, "change_prev_month": { … }, "change_prev_year": { … } }
      }
    },
    "total": { … }                        // gleicher Aufbau ohne "kldb2010"
  }
}
```

| Feld | Bedeutung |
|---|---|
| `month` | Berichtsmonat `JJJJ-MM` (Stichtag ist Mitte des Monats) |
| `unemployed` | Arbeitslose, Bestand, nicht saisonbereinigt |
| `vacancies` | Bei der BA gemeldete Arbeitsstellen, Bestand, nicht saisonbereinigt |
| `change_prev_month`, `change_prev_year` | `abs` = Differenz, `pct` = Prozent mit einer Nachkommastelle. `null`, wenn der Vergleichswert fehlt |

Die beiden Reihen können kurz unterschiedliche `data_as_of` haben, wenn die BA die Gesamtwerte früher veröffentlicht als die Tabelle nach Berufen.

`data/history.json` hat dieselben Monatsfelder, zusätzlich bei `software` die Vorjahreswerte aus der Excel-Zeile, die Download-URL und den Abrufzeitpunkt.

## Automatische Aktualisierung

Die GitHub Action `update.yml` läuft am 1. bis 10. jedes Monats täglich und sonst montags (jeweils 05:17 UTC), außerdem bei Pushes auf `main` und von Hand („Run workflow“). Sie

1. führt `scripts/update.py` aus,
2. committet `data/` und `public/data.json` nur, wenn sich etwas geändert hat,
3. deployt `public/` mit `actions/deploy-pages` (bei geplanten Läufen nur nach einem Daten-Commit).

Secrets sind nicht nötig. In den Repo-Einstellungen muss unter **Settings → Pages → Source** „GitHub Actions“ gewählt sein.

GitHub pausiert geplante Workflows in Repos ohne Aktivität seit 60 Tagen. Der monatliche Daten-Commit hält das Repo aktiv; falls die BA einmal länger nichts liefert, den Workflow unter **Actions** wieder aktivieren.

## Wenn die BA etwas ändert

Das Skript prüft vor dem Schreiben, ob die Quellen noch so aussehen wie erwartet: Blattname, Spaltenköpfe, Datumsangaben, die Zeile 434, plausible Größenordnungen und ob „Insgesamt“ in der Excel-Datei zur API passt (Abweichung höchstens 0,5 %). Passt etwas nicht, bricht es mit `FEHLER (Format): …` und Exit-Code 2 ab und schreibt nichts. Die Seite zeigt dann weiter die letzten guten Daten, und GitHub meldet den fehlgeschlagenen Lauf per Mail.

Auch wenn die neueste Berufe-Datei älter als zwei Monate ist, bricht das Skript ab, weil das meist auf eine geänderte URL hindeutet.

So findest du die neuen Angaben; alle stehen oben in `scripts/update.py`:

| Meldung | Was tun | Konstante |
|---|---|---|
| API-Tabelle nicht gefunden, Spalte fehlt | Auf der [API-Seite](https://statistik.arbeitsagentur.de/DE/Navigation/Service/API/API-Start-Nav.html) unter „Eckwerte Arbeitslosigkeit Zeitreihen“ und „Eckwerte gemeldete Arbeitsstellen Zeitreihen“ die neuen Tabellennamen und Spalten nachsehen | `API_CSV_BASE`, `API_TABLE_*`, `API_COLUMN_*` |
| Keine Berufe-Datei gefunden, neueste Datei zu alt, keine Excel-Datei | In der [Einzelheftsuche](https://statistik.arbeitsagentur.de/SiteGlobals/Forms/Suche/Einzelheftsuche/Einzelheftsuche_Formular.html?nn=32364&topic_f=berufe-heft-kldb2010) den Link zur neuesten Excel-Datei kopieren und das Muster mit `{ym}` übernehmen. Ist das Produkt umbenannt, auf statistik.arbeitsagentur.de nach „Arbeitsmarkt nach Berufen“ suchen | `BERUFE_URL` |
| Blatt fehlt, Spaltenkopf oder Datum passt nicht | Excel-Datei öffnen und prüfen, wo Deutschland und die Spalten jetzt stehen; Blattname und Spaltennummern in `parse_berufe_xlsx` anpassen | `BERUFE_SHEET` |
| Zeile 434 nicht gefunden | Prüfen, ob die Berufsgruppe umbenannt oder umnummeriert wurde ([KldB 2010](https://statistik.arbeitsagentur.de/DE/Navigation/Grundlagen/Klassifikationen/Klassifikation-der-Berufe/KldB2010-Fassung2020/KldB2010-Fassung2020-Nav.html)) | `KLDB_CODE`, `KLDB_NAME` |
| Abweichung zur API | Meist ist eine Spalte verrutscht. Werte in der Excel-Datei mit der API vergleichen | `parse_berufe_xlsx` |
| HTTP 429 | Der BA-Server drosselt. Das Skript wiederholt selbst; sonst `DOWNLOAD_PAUSE` erhöhen | `DOWNLOAD_PAUSE` |

Danach lokal `python scripts/update.py` ausführen und prüfen, ob die Zahlen mit der Excel-Datei übereinstimmen, dann pushen.

## Lizenz und Quellenangabe

Die Daten stammen von der Statistik der Bundesagentur für Arbeit und unterliegen deren [Nutzungsbedingungen](https://statistik.arbeitsagentur.de/DE/Home/Service/Impressum/impressum_node.html). Bei Weiterverwendung bitte „Quelle: Statistik der Bundesagentur für Arbeit“ angeben und eigene Berechnungen als solche kennzeichnen.
