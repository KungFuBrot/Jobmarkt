// Liest data.json (Schema: README.md) und zeichnet Kacheln, Diagramme und Tabellen.
"use strict";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli",
  "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul",
  "Aug", "Sep", "Okt", "Nov", "Dez"];

const nf = new Intl.NumberFormat("de-DE");
const pf = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "always" });
const sf = new Intl.NumberFormat("de-DE", { signDisplay: "exceptZero" });
const cf = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 2 });
const rf = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const monthLong = (ym) => { const [y, m] = ym.split("-"); return `${MONTHS[m - 1]} ${y}`; };
const monthShort = (ym) => { const [y, m] = ym.split("-"); return `${MONTHS_SHORT[m - 1]} ${y.slice(2)}`; };

const KINDS = {
  unemployed: { label: "Arbeitslose", risingIsBad: true },
  vacancies: { label: "Offene Stellen (gemeldet)", risingIsBad: false },
};

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
};

function changeCell(change, risingIsBad) {
  if (!change) return el("dd", {}, "–");
  const cls = change.abs === 0 ? "" : (change.abs > 0) === risingIsBad ? "bad" : "good";
  const pctText = change.pct === null ? "" : ` (${pf.format(change.pct)} %)`;
  return el("dd", { class: cls }, `${sf.format(change.abs)}${pctText}`);
}

function renderTiles(key, series) {
  const box = document.getElementById(`tiles-${key}`);
  box.replaceChildren();
  for (const [kind, meta] of Object.entries(KINDS)) {
    const d = series.latest[kind];
    box.append(el("article", { class: "tile" },
      el("div", { class: "tile-label" }, el("span", { class: `dot ${kind}`, "aria-hidden": "true" }), meta.label),
      el("div", { class: "tile-value" }, nf.format(d.value)),
      el("dl", { class: "changes" },
        el("div", {}, el("dt", {}, "zum Vormonat*"), changeCell(d.change_prev_month, meta.risingIsBad)),
        el("div", {}, el("dt", {}, "zum Vorjahresmonat*"), changeCell(d.change_prev_year, meta.risingIsBad)),
      ),
    ));
  }
  const u = series.latest.unemployed.value, v = series.latest.vacancies.value;
  document.getElementById(`ratio-${key}`).textContent = v
    ? `${monthLong(series.data_as_of)}: rund ${rf.format(u / v)} Arbeitslose je gemeldeter offener Stelle*`
    : "";
}

function renderTable(key, series) {
  const rows = [...series.months].reverse().map((m) =>
    el("tr", {}, el("td", {}, monthLong(m.month)), el("td", {}, nf.format(m.unemployed)), el("td", {}, nf.format(m.vacancies))));
  document.getElementById(`table-${key}`).replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, el("th", {}, "Monat"), el("th", {}, "Arbeitslose"), el("th", {}, "Offene Stellen"))),
    el("tbody", {}, ...rows)));
}

const charts = {};

function renderChart(key, series) {
  if (typeof Chart === "undefined") return; // CDN nicht erreichbar: Tabellen reichen
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const cU = color("--c-unemployed"), cV = color("--c-vacancies");
  const narrow = window.innerWidth < 520; // Handy: keine Achsentitel, kurze Zahlen
  const axis = (title, c, position) => ({
    position,
    title: { display: !narrow, text: title, color: c },
    ticks: { color: c, callback: (v) => (narrow ? cf : nf).format(v) },
    grid: { color: position === "left" ? color("--grid") : "transparent" },
    border: { color: color("--border") },
  });
  const line = (label, data, c, yAxisID) => ({
    label, data, yAxisID, borderColor: c, backgroundColor: c,
    borderWidth: 2.5, pointRadius: 3, pointHoverRadius: 5, tension: 0.25,
  });

  charts[key]?.destroy();
  charts[key] = new Chart(document.getElementById(`chart-${key}`), {
    type: "line",
    data: {
      labels: series.months.map((m) => monthShort(m.month)),
      datasets: [
        line("Arbeitslose", series.months.map((m) => m.unemployed), cU, "yU"),
        line("Offene Stellen", series.months.map((m) => m.vacancies), cV, "yV"),
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { color: color("--muted"), maxRotation: 0, autoSkipPadding: 8 }, grid: { display: false }, border: { color: color("--border") } },
        yU: axis("Arbeitslose", cU, "left"),
        yV: axis("Offene Stellen", cV, "right"),
      },
      plugins: {
        legend: { labels: { color: color("--text"), usePointStyle: true, boxHeight: 8 } },
        tooltip: {
          callbacks: {
            title: (items) => monthLong(series.months[items[0].dataIndex].month),
            label: (item) => ` ${item.dataset.label}: ${nf.format(item.parsed.y)}`,
          },
        },
      },
    },
  });
}

function renderAll(data) {
  const s = data.series;
  const gen = new Date(data.generated_at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  const stand = s.software.data_as_of === s.total.data_as_of
    ? `Datenstand: ${monthLong(data.data_as_of)}`
    : `Datenstand: Softwareentwicklung ${monthLong(s.software.data_as_of)}, insgesamt ${monthLong(s.total.data_as_of)}`;
  document.getElementById("stand").textContent = `${stand} · abgerufen am ${gen}`;
  for (const key of ["software", "total"]) {
    renderTiles(key, s[key]);
    renderTable(key, s[key]);
    renderChart(key, s[key]);
  }
}

async function main() {
  try {
    const res = await fetch("data.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.schema_version !== 1) throw new Error(`unbekannte schema_version ${data.schema_version}`);
    renderAll(data);
    // Diagrammfarben neu setzen, wenn das System zwischen hell und dunkel wechselt
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      for (const key of ["software", "total"]) renderChart(key, data.series[key]);
    });
  } catch (err) {
    const box = document.getElementById("error");
    box.textContent = `Die Daten konnten nicht geladen werden (${err.message}).`;
    box.hidden = false;
    document.getElementById("stand").textContent = "Datenstand unbekannt";
  }
}

main();
