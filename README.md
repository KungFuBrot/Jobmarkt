# Jobmarkt: Softwareentwicklung in Deutschland 📈

**Wie steht es um den Arbeitsmarkt für Softwareentwickler?** Die Seite zeigt Monat für Monat, wie viele Menschen in Deutschland als Softwareentwickler arbeitslos gemeldet sind und wie viele offene Stellen es dafür gibt, im Vergleich zum Gesamtmarkt und zu den USA.

### ➜ [kungfubrot.github.io/jobmarkt](https://kungfubrot.github.io/jobmarkt/)

[![Screenshot der Seite: Kacheln mit aktuellen Zahlen und zwei Verlaufsdiagrammen](docs/screenshot.png)](https://kungfubrot.github.io/jobmarkt/)

## Was die Seite zeigt

- **Softwareentwicklung** (Berufsgruppe 434) und **Deutschland insgesamt**: Arbeitslose und gemeldete Stellen, mit Veränderung zum Vormonat und Vorjahr
- **Arbeitslose je offener Stelle** als einfache Kennzahl
- **Verlaufsdiagramme** seit November 2023, alle Werte auch als Tabelle
- **Vergleich mit den USA:** Stellenanzeigen für Softwareentwicklung (Indeed-Index) und der US-Arbeitsmarkt insgesamt (BLS)
- Aktualisiert sich automatisch, sobald die Bundesagentur neue Zahlen veröffentlicht. Ohne Cookies, Tracking und Anmeldung.

Die Rohdaten gibt es auch als JSON: [data.json](https://kungfubrot.github.io/jobmarkt/data.json) ([Aufbau](docs/technik.md#schema-von-publicdatajson)).

## Lokal ausprobieren

```sh
pip install -r requirements.txt
python scripts/update.py
python -m http.server 8000 --directory public
```

Wie die Daten geholt und geprüft werden und was zu tun ist, wenn eine Quelle ihr Format ändert, steht in [docs/technik.md](docs/technik.md).

## Quellen und Lizenz

- [Statistik der Bundesagentur für Arbeit](https://statistik.arbeitsagentur.de), es gelten deren [Nutzungsbedingungen](https://statistik.arbeitsagentur.de/DE/Home/Service/Impressum/impressum_node.html). Bei Weiterverwendung „Quelle: Statistik der Bundesagentur für Arbeit“ angeben.
- [U.S. Bureau of Labor Statistics](https://www.bls.gov) (gemeinfrei)
- [Indeed Hiring Lab](https://github.com/hiring-lab/job_postings_tracker) unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de)

Veränderungsraten, Monatsmittel und Arbeitslose je Stelle sind eigene Berechnungen.
