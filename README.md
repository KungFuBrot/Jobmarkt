# Jobmarkt: software development in Germany 📈

**How is the job market for software developers?** The site shows month by month how many people in Germany are registered as unemployed software developers and how many vacancies there are, compared with the overall market and the USA. The site itself is in German.

### ➜ [kungfubrot.github.io/jobmarkt](https://kungfubrot.github.io/jobmarkt/)

[![Screenshot of the site: tiles with current figures and two trend charts](docs/screenshot.png)](https://kungfubrot.github.io/jobmarkt/)

## What the site shows

- **Software development** (occupational group 434) and **Germany as a whole**: unemployed and registered vacancies, with change from the previous month and year
- **Unemployed per vacancy** as a simple indicator
- **Trend charts** since November 2023, all values also as a table
- **Comparison with the USA:** job postings for software development (Indeed index) and the US labour market as a whole (BLS)
- Updates automatically as soon as the Federal Employment Agency publishes new figures. No cookies, tracking or sign-up.

The raw data is also available as JSON: [data.json](https://kungfubrot.github.io/jobmarkt/data.json) ([structure](docs/technik.md#schema-von-publicdatajson)).

## Try it locally

```sh
pip install -r requirements.txt
python scripts/update.py
python -m http.server 8000 --directory public
```

How the data is fetched and checked, and what to do if a source changes its format, is described in [docs/technik.md](docs/technik.md) (German).

## Sources and licence

- [Statistics of the Federal Employment Agency](https://statistik.arbeitsagentur.de), their [terms of use](https://statistik.arbeitsagentur.de/DE/Home/Service/Impressum/impressum_node.html) apply. When reusing, credit "Quelle: Statistik der Bundesagentur für Arbeit".
- [U.S. Bureau of Labor Statistics](https://www.bls.gov) (public domain)
- [Indeed Hiring Lab](https://github.com/hiring-lab/job_postings_tracker) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Rates of change, monthly averages and unemployed per vacancy are my own calculations.
