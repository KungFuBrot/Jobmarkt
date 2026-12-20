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
  unemployed: { label: "Arbeitslose", risingIsBad: true, colorVar: "--c-unemployed" },
  vacancies: { label: "Offene Stellen (gemeldet)", risingIsBad: false, colorVar: "--c-vacancies" },
};

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...children) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
};

// ---------------------------------------------------------------- Kacheln

function pill(when, change, risingIsBad) {
  if (!change) return el("span", { class: "pill" }, el("span", { class: "when" }, when), el("span", { class: "delta" }, "–"));
  const cls = change.abs === 0 ? "" : (change.abs > 0) === risingIsBad ? "bad" : "good";
  const arrow = change.abs > 0 ? "▲" : change.abs < 0 ? "▼" : "■";
  const pctText = change.pct === null ? "" : ` · ${pf.format(change.pct)} %`;
  return el("span", { class: `pill ${cls}` },
    el("span", { class: "when" }, when),
    el("span", { class: "delta" }, el("span", { "aria-hidden": "true" }, `${arrow} `), `${sf.format(change.abs)}${pctText}`));
}

let sparkId = 0;
function sparkline(values, color) {
  const W = 100, H = 40, PAD = 4;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [
    values.length > 1 ? (i / (values.length - 1)) * W : W / 2,
    PAD + (1 - (v - min) / span) * (H - 2 * PAD),
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join("");
  const id = `spark-${++sparkId}`;
  return svg("svg", { class: "spark", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" },
    svg("defs", {}, svg("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 },
      svg("stop", { offset: "0%", "stop-color": color, "stop-opacity": 0.35 }),
      svg("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 }))),
    svg("path", { d: `${line}L${W},${H}L0,${H}Z`, fill: `url(#${id})` }),
    svg("path", { d: line, fill: "none", stroke: color, "stroke-width": 2, "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" }),
  );
}

function renderTiles(key, series) {
  const box = document.getElementById(`tiles-${key}`);
  box.replaceChildren();
  for (const [kind, meta] of Object.entries(KINDS)) {
    const d = series.latest[kind];
    box.append(el("article", { class: "tile" },
      el("div", { class: "tile-label" }, el("span", { class: `dot ${kind}`, "aria-hidden": "true" }), meta.label),
      el("div", { class: "tile-value" }, nf.format(d.value)),
      el("div", { class: "pills" },
        pill("Vormonat*", d.change_prev_month, meta.risingIsBad),
        pill("Vorjahr*", d.change_prev_year, meta.risingIsBad)),
      sparkline(series.months.map((m) => m[kind]), cssVar(meta.colorVar)),
    ));
  }
  const u = series.latest.unemployed.value, v = series.latest.vacancies.value;
  const ratio = document.getElementById(`ratio-${key}`);
  ratio.replaceChildren();
  if (v) {
    ratio.append(`${monthLong(series.data_as_of)}: `, el("strong", {}, `${rf.format(u / v)} Arbeitslose`), " je gemeldeter offener Stelle*");
  }
}

// ---------------------------------------------------------------- Tabellen

function renderTable(key, series) {
  const rows = [...series.months].reverse().map((m) =>
    el("tr", {}, el("td", {}, monthLong(m.month)), el("td", {}, nf.format(m.unemployed)), el("td", {}, nf.format(m.vacancies))));
  document.getElementById(`table-${key}`).replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, el("th", {}, "Monat"), el("th", {}, "Arbeitslose"), el("th", {}, "Offene Stellen"))),
    el("tbody", {}, ...rows)));
}

// ---------------------------------------------------------------- Diagramme

const charts = {};
const isNarrow = () => window.innerWidth < 520;

function areaGradient(color) {
  return (context) => {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return "transparent";
    const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, `${color}24`);
    g.addColorStop(1, `${color}00`);
    return g;
  };
}

function renderChart(key, series) {
  if (typeof Chart === "undefined") return; // CDN nicht erreichbar: Tabellen reichen
  const cU = cssVar("--c-unemployed"), cV = cssVar("--c-vacancies");
  const muted = cssVar("--muted"), grid = cssVar("--grid");
  const narrow = isNarrow();
  const font = { family: cssVar("--font"), size: 11 };

  const axis = (title, c, position) => ({
    position,
    title: { display: !narrow, text: title, color: c, font },
    ticks: { color: c, font, padding: 6, maxTicksLimit: 6, callback: (v) => (narrow ? cf : nf).format(v) },
    grid: { color: position === "left" ? grid : "transparent", drawTicks: false },
    border: { display: false },
  });
  const line = (label, data, c, yAxisID) => ({
    label, data, yAxisID,
    borderColor: c,
    backgroundColor: areaGradient(c),
    pointBackgroundColor: c,
    pointBorderColor: cssVar("--bg"),
    pointBorderWidth: 2,
    fill: "origin",
    borderWidth: 2.5,
    pointRadius: series.months.length > 24 ? 0 : 3,
    pointHoverRadius: 6,
    cubicInterpolationMode: "monotone", // glatt, aber ohne erfundene Spitzen zwischen den Monaten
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
      layout: { padding: { top: 4 } },
      scales: {
        x: { ticks: { color: muted, font, maxRotation: 0, autoSkipPadding: 12 }, grid: { display: false }, border: { display: false } },
        yU: axis("Arbeitslose", cU, "left"),
        yV: axis("Offene Stellen", cV, "right"),
      },
      plugins: {
        legend: { display: false }, // eigene Legende im HTML
        tooltip: {
          backgroundColor: "rgba(16, 19, 27, 0.95)",
          borderColor: "rgba(255, 255, 255, 0.12)",
          borderWidth: 1,
          titleColor: cssVar("--text"),
          bodyColor: cssVar("--text"),
          padding: 12,
          cornerRadius: 10,
          boxPadding: 4,
          usePointStyle: true,
          titleFont: { ...font, size: 12, weight: "600" },
          bodyFont: { ...font, size: 12 },
          callbacks: {
            title: (items) => monthLong(series.months[items[0].dataIndex].month),
            label: (item) => ` ${item.dataset.label}: ${nf.format(item.parsed.y)}`,
          },
        },
      },
    },
  });
}

// ---------------------------------------------------------------- Ablauf

function renderAll(data) {
  const s = data.series;
  const gen = new Date(data.generated_at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  const stand = s.software.data_as_of === s.total.data_as_of
    ? `Datenstand ${monthLong(data.data_as_of)}`
    : `Datenstand: Software ${monthLong(s.software.data_as_of)}, insgesamt ${monthLong(s.total.data_as_of)}`;
  document.getElementById("stand").textContent = `${stand} · abgerufen am ${gen}`;
  document.getElementById("range").textContent = `seit ${monthLong(s.software.months[0].month)}`;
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
    // Achsenbeschriftung umschalten, wenn die Breite die Handy-Grenze überschreitet
    let narrow = isNarrow();
    window.addEventListener("resize", () => {
      if (isNarrow() === narrow) return;
      narrow = isNarrow();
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
