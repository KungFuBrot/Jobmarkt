# Jobmarkt: Softwareentwicklung in Deutschland

**Wie steht es um den Arbeitsmarkt für Softwareentwickler?** Diese Seite zeigt Monat für Monat, wie viele Menschen in Deutschland arbeitslos sind, die als Softwareentwickler oder Programmierer arbeiten wollen, und wie viele offene Stellen dafür bei der Bundesagentur für Arbeit gemeldet sind. Zum Vergleich steht daneben der Arbeitsmarkt in Deutschland insgesamt, und ein eigener Abschnitt vergleicht mit den USA.

### ➜ [kungfubrot.github.io/jobmarkt](https://kungfubrot.github.io/jobmarkt/)

[![Screenshot der Seite: Kacheln mit aktuellen Zahlen und zwei Verlaufsdiagrammen](docs/screenshot.png)](https://kungfubrot.github.io/jobmarkt/)

## Was die Seite zeigt

- **Zwei Bereiche:** Softwareentwicklung und Programmierung (KldB 2010, Berufsgruppe 434) und Deutschland insgesamt, jeweils mit Arbeitslosen und gemeldeten offenen Stellen.
- **Kacheln mit dem aktuellen Monat:** die Zahl, die Veränderung zum Vormonat und zum Vorjahresmonat (rot, wenn es für Arbeitsuchende schlechter wird, grün, wenn besser) und eine kleine Verlaufskurve.
- **Arbeitslose je offener Stelle:** eine einfache Kennzahl, wie viele Arbeitslose rechnerisch auf eine gemeldete Stelle kommen.
- **Zwei Verlaufsdiagramme** mit Arbeitslosen und Stellen auf einer gemeinsamen Achse ab null. Per Umschalter bekommt jede Reihe eine eigene Achse (Arbeitslose links, Stellen rechts). Ein Klick vergrößert ein Diagramm auf Fenstergröße bzw. Vollbild. Darunter lassen sich alle Werte als Tabelle aufklappen.
- **Vergleich mit den USA:** Stellenanzeigen für Softwareentwicklung in Deutschland und den USA als Indeed-Index (1. Februar 2020 = 100), dazu Arbeitslose und offene Stellen in den USA insgesamt (BLS), jeweils mit Kacheln und Diagramm.
- **Wachsende Reihe:** Die Daten beginnen im November 2023 und werden mit jeder neuen Veröffentlichung der BA um einen Monat länger.
- **Datenstand:** Oben steht, welcher Berichtsmonat gezeigt wird und wann die Daten abgerufen wurden. Neue Zahlen holt eine GitHub Action automatisch, meist in den ersten Tagen des Folgemonats.
- **Für Handy und Desktop:** dunkles Design, ohne Cookies, ohne Tracking-Skripte, ohne Anmeldung.

Die Rohdaten gibt es als JSON, z. B. für ein Android-Widget: https://kungfubrot.github.io/jobmarkt/data.json (Aufbau siehe [Schema](#schema-von-publicdatajson)).

Daten: [Statistik der Bundesagentur für Arbeit](https://statistik.arbeitsagentur.de); Vergleich USA: [U.S. Bureau of Labor Statistics](https://www.bls.gov) und [Indeed Hiring Lab](https://github.com/hiring-lab/job_postings_tracker) (CC BY 4.0). Veränderungen zum Vormonat und Vorjahr, Monatsmittel des Indeed-Index sowie die Zahl der Arbeitslosen je Stelle sind eigene Berechnungen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `scripts/update.py` | Holt die Daten, prüft das Format, schreibt `data/history.json` und `public/data.json` |
| `data/history.json` | Archiv aller bisher geholten Monatswerte (wächst monatlich) |
| `public/` | Die Website: `index.html`, `style.css`, `app.js`, `data.json`. Kein Build-Schritt, Chart.js kommt von cdn.jsdelivr.net |
| `docs/screenshot.png` | Bild für dieses README (wird nicht automatisch aktualisiert) |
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

Arbeitslose werden hier nach ihrem **Zielberuf** gezählt. Jede Datei hat rund 5 MB; das Skript lädt nur Monate, die noch nicht in `data/history.json` stehen. Fehlt ein Monat seit dem Reihenstart (`SERIES_START` in `scripts/update.py`, derzeit `2023-11`), holt es ihn nach; bei einem leeren Archiv also alle Monate ab November 2023.

### Vergleich USA: BLS-API

Öffentliche API v1 der [U.S. Bureau of Labor Statistics](https://www.bls.gov/developers/), ohne Schlüssel (höchstens 25 Abfragen am Tag je IP, 10 Jahre je Abfrage). Das Skript fragt beide Reihen mit einem `POST` an `https://api.bls.gov/publicAPI/v1/timeseries/data/` ab:

| Reihe | Series-ID | Inhalt |
|---|---|---|
| Arbeitslose | `LNS13000000` | Haushaltsbefragung CPS, saisonbereinigt, in Tausend |
| Offene Stellen | `JTS000000000000000JOL` | Betriebsbefragung JOLTS, alle Branchen, saisonbereinigt, in Tausend |

Anders als bei der BA sind die US-Reihen **saisonbereinigt**, weil die Rohwerte so stark schwanken, dass der Trend kaum zu sehen ist. JOLTS zählt alle offenen Stellen und ist deshalb nicht mit den gemeldeten Stellen der BA vergleichbar. JOLTS erscheint einen Monat nach der Arbeitslosenzahl, der jüngste Monat ist vorläufig und wird im Folgemonat korrigiert. Die Arbeitslosenzahl für Oktober 2025 fehlt, weil sie wegen des Shutdowns der US-Regierung nicht erhoben wurde. Monatliche Arbeitslosenzahlen nur für Softwareentwickler gibt es in den USA nicht.

### Vergleich DE/USA: Indeed Hiring Lab

[hiring-lab/job_postings_tracker](https://github.com/hiring-lab/job_postings_tracker), Lizenz CC BY 4.0. Tägliche, saisonbereinigte Indexwerte der Stellenanzeigen auf Indeed (siebentägiger Durchschnitt, 1. Februar 2020 = 100), wöchentlich aktualisiert. Gelesen wird jeweils `variable = total postings` aus

| Datei | Spalte | Auswahl |
|---|---|---|
| `DE/job_postings_by_sector_DE.csv`, `US/job_postings_by_sector_US.csv` | `indeed_job_postings_index` | `display_name = Software Development` |
| `DE/aggregate_job_postings_DE.csv`, `US/aggregate_job_postings_US.csv` | `indeed_job_postings_index_SA` | alle Anzeigen |

Basis-URL: `https://raw.githubusercontent.com/hiring-lab/job_postings_tracker/master/`. Das Skript bildet daraus Monatsmittel, aber nur für vollständige Monate (letzter Monatstag vorhanden, mindestens 25 Tageswerte). Indeed überarbeitet frühere Werte gelegentlich; deshalb wird die ganze Reihe bei jedem Lauf neu berechnet und nicht archiviert. Der Bereich „Software Development“ wird von Indeed nach Stellentiteln gebildet und deckt sich nicht genau mit KldB 434.

### Wenn eine Vergleichsquelle ausfällt

Die beiden US-Quellen sind Beiwerk. Ist eine nicht erreichbar oder passt ihr Format nicht, schreibt das Skript eine Warnung (`::warning::…`, in GitHub Actions als gelbe Anmerkung sichtbar), lässt die letzten guten Werte dieses Blocks in `data.json` stehen und aktualisiert die BA-Daten trotzdem. Gibt es noch keine alten Werte, fehlt der Block, und die Seite blendet den Abschnitt aus.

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
      "months": [                         // aufsteigend, ab 2023-11, wächst jeden Monat
        { "month": "2023-11", "unemployed": 10701, "vacancies": 3526 }
      ],
      "latest": {
        "month": "2026-11",
        "unemployed": {
          "value": 20723,
          "change_prev_month": { "abs": -421, "pct": -2.0 },  // eigene Berechnung
          "change_prev_year":  { "abs": 1881, "pct": 10.0 }   // eigene Berechnung
        },
        "vacancies": { "month": "2026-11", "value": 1769, "change_prev_month": { … }, "change_prev_year": { … } }
      }
    },
    "total": { … }                        // gleicher Aufbau ohne "kldb2010"
  },
  "international": {                      // kann fehlen, wenn eine Quelle nie erreichbar war
    "us_total": {                         // USA insgesamt, BLS, saisonbereinigt
      "label": "USA insgesamt",
      "source": { "name": "U.S. Bureau of Labor Statistics", "url": "https://www.bls.gov", "series": { … }, "note": "…" },
      "data_as_of": "2026-11",
      "vacancies_preliminary": ["2026-10"], // vorläufige JOLTS-Monate
      "months": [ { "month": "2023-11", "unemployed": 6226000, "vacancies": 8602000 } ],  // null = kein Wert
      "latest": {
        "month": "2026-11",
        "unemployed": { "month": "2026-11", "value": 6868000, "change_prev_month": { … }, "change_prev_year": { … } },
        "vacancies":  { "month": "2026-10", "value": 7739000, … }  // JOLTS einen Monat später
      }
    },
    "indeed": {                           // Indeed-Index, Monatsmittel (eigene Berechnung)
      "label": "Indeed-Index der Stellenanzeigen",
      "source": { "name": "Indeed Hiring Lab", "url": "…", "license": "CC BY 4.0", "note": "…" },
      "base": "2020-02-01 = 100",
      "data_as_of": "2026-11",
      "months": [ { "month": "2023-11", "de_software": 105.8, "de_total": 154.3, "us_software": 73.0, "us_total": 123.3 } ],
      "latest": {
        "month": "2026-11",
        "de_software": { "value": 47.8, "change_prev_month": { "abs": -0.2, "pct": -0.4 }, "change_prev_year": { … } },
        "de_total": { … }, "us_software": { … }, "us_total": { … }
      }
    }
  }
}
```

| Feld | Bedeutung |
|---|---|
| `month` | Berichtsmonat `JJJJ-MM` (Stichtag ist Mitte des Monats) |
| `unemployed` | Arbeitslose, Bestand, nicht saisonbereinigt |
| `vacancies` | Bei der BA gemeldete Arbeitsstellen, Bestand, nicht saisonbereinigt |
| `change_prev_month`, `change_prev_year` | `abs` = Differenz (beim Indeed-Index in Indexpunkten), `pct` = Prozent mit einer Nachkommastelle. `null`, wenn der Vergleichswert fehlt |
| `latest.*.month` | Monat dieses Werts; bei `us_total` unterscheiden sich Arbeitslose und Stellen |

`data_as_of` oben und der Datenstand auf der Seite beziehen sich nur auf die BA-Daten; die Vergleichsblöcke haben ihr eigenes `data_as_of`.

Die beiden Reihen können kurz unterschiedliche `data_as_of` haben, wenn die BA die Gesamtwerte früher veröffentlicht als die Tabelle nach Berufen.

`months` wird mit jedem Monat länger (im Dezember 2026 sind es 37 Einträge, jedes Jahr kommen 12 dazu). Wer nur den aktuellen Stand braucht, etwa ein Widget, liest `latest`.

`data/history.json` hat dieselben Monatsfelder, zusätzlich bei `software` die Vorjahreswerte aus der Excel-Zeile, die Download-URL und den Abrufzeitpunkt. Bei `total` reicht es zwölf Monate weiter zurück (ab November 2022), damit es auch für den ersten Monat einen Vorjahresvergleich gibt. Einträge werden nie gelöscht.

## Automatische Aktualisierung

Die GitHub Action `update.yml` läuft am 1. bis 10. jedes Monats täglich und sonst montags (jeweils 05:17 UTC), außerdem bei Pushes auf `main` und von Hand („Run workflow“). Sie

1. führt `scripts/update.py` aus,
2. committet `data/` und `public/data.json` nur, wenn sich etwas geändert hat (durch Korrekturen bei Indeed und JOLTS auch mal zwischen zwei BA-Veröffentlichungen),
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

Die US-Zahlen der BLS sind gemeinfrei; als Quelle wird das U.S. Bureau of Labor Statistics genannt. Der Indeed-Index steht unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de): Quelle „Indeed Hiring Lab“, Monatsmittel sind eigene Berechnungen.
