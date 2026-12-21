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
const KINDS_US = {
  unemployed: KINDS.unemployed,
  vacancies: { ...KINDS.vacancies, label: "Offene Stellen (JOLTS)" },
};
const fmtNum = (v) => (v === null || v === undefined ? "–" : nf.format(v));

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

function tile({ label, dotClass, month, value, sub, change, risingIsBad, values, color }) {
  return el("article", { class: "tile" },
    el("div", { class: "tile-label" }, el("span", { class: `dot ${dotClass}`, "aria-hidden": "true" }), label,
      ...(month ? [el("span", { class: "tile-month" }, monthLong(month))] : [])),
    el("div", { class: "tile-value" }, value),
    ...(sub ? [el("p", { class: "tile-sub" }, ...sub)] : []),
    el("div", { class: "pills" },
      pill("Vormonat*", change.change_prev_month, risingIsBad),
      pill("Vorjahr*", change.change_prev_year, risingIsBad)),
    sparkline(values.filter((v) => v !== null && v !== undefined), color),
  );
}

// Kacheln für Arbeitslose und Stellen. showMonth: Monat je Kachel zeigen (USA: JOLTS hinkt einen Monat hinterher).
function renderTiles(key, series, kinds = KINDS, { showMonth = false, ratioText = "je gemeldeter offener Stelle" } = {}) {
  const box = document.getElementById(`tiles-${key}`);
  box.replaceChildren();
  for (const [kind, meta] of Object.entries(kinds)) {
    const d = series.latest[kind];
    box.append(tile({
      label: meta.label, dotClass: kind, month: showMonth ? d.month : null,
      value: nf.format(d.value), change: d, risingIsBad: meta.risingIsBad,
      values: series.months.map((m) => m[kind]), color: cssVar(meta.colorVar),
    }));
  }
  // jüngster Monat, für den beide Werte vorliegen
  const both = [...series.months].reverse().find((m) => m.unemployed && m.vacancies);
  const ratio = document.getElementById(`ratio-${key}`);
  ratio.replaceChildren();
  if (both) {
    ratio.append(`${monthLong(both.month)}: `, el("strong", {}, `${rf.format(both.unemployed / both.vacancies)} Arbeitslose`), ` ${ratioText}*`);
  }
}

function renderIndeedTiles(ind) {
  const box = document.getElementById("tiles-indeed");
  box.replaceChildren();
  for (const [cc, name] of [["de", "Deutschland"], ["us", "USA"]]) {
    const d = ind.latest[`${cc}_software`];
    box.append(tile({
      label: name, dotClass: cc, month: ind.latest.month,
      value: rf.format(d.value),
      sub: ["Alle Anzeigen: ", el("strong", {}, rf.format(ind.latest[`${cc}_total`].value))],
      change: d, risingIsBad: false,
      values: ind.months.map((m) => m[`${cc}_software`]), color: cssVar(`--c-${cc}`),
    }));
  }
  const ratio = document.getElementById("ratio-indeed");
  ratio.replaceChildren("Index der Stellenanzeigen auf Indeed, 1. Februar 2020 = 100, Monatsmittel*. ",
    "Unter 100 heißt: weniger Anzeigen als vor der Pandemie.");
}

// ---------------------------------------------------------------- Tabellen

function renderTable(key, months, columns) {
  const rows = [...months].reverse().map((m) =>
    el("tr", {}, el("td", {}, monthLong(m.month)), ...columns.map(([field, , fmt]) => el("td", {}, (fmt || fmtNum)(m[field])))));
  document.getElementById(`table-${key}`).replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, el("th", {}, "Monat"), ...columns.map(([, title]) => el("th", {}, title)))),
    el("tbody", {}, ...rows)));
}
const BA_COLUMNS = [["unemployed", "Arbeitslose"], ["vacancies", "Offene Stellen"]];
const fmtIndex = (v) => (v === null || v === undefined ? "–" : rf.format(v));
const INDEED_COLUMNS = [["de_software", "Software DE", fmtIndex], ["us_software", "Software USA", fmtIndex],
  ["de_total", "alle DE", fmtIndex], ["us_total", "alle USA", fmtIndex]];

// ---------------------------------------------------------------- Diagramme

const charts = {};
const chartSeries = {}; // zuletzt gezeichnete Daten je Diagramm, zum Neuzeichnen beim Umschalten
const DUAL_AXIS_KEYS = ["software", "total", "us"];
// Achsen je Diagramm: 1 = gemeinsame Achse ab null (Standard), 2 = eigene Achse je Reihe
const axisMode = Object.fromEntries(DUAL_AXIS_KEYS.map((k) => [k, 1]));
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

function tooltipOptions(months, font, valueFormat) {
  return {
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
      title: (items) => monthLong(months[items[0].dataIndex].month),
      label: (item) => ` ${item.dataset.label}: ${valueFormat(item.parsed.y)}`,
    },
  };
}

function renderChart(key, series) {
  if (typeof Chart === "undefined") return; // CDN nicht erreichbar: Tabellen reichen
  const cU = cssVar("--c-unemployed"), cV = cssVar("--c-vacancies");
  const muted = cssVar("--muted"), grid = cssVar("--grid");
  const narrow = isNarrow();
  const font = { family: cssVar("--font"), size: 11 };
  const dual = axisMode[key] === 2;
  chartSeries[key] = series;

  const axis = (title, c, position, extra = {}) => ({
    position,
    title: { display: !narrow, text: title, color: c, font },
    ticks: { color: c, font, padding: 6, maxTicksLimit: 6, callback: (v) => (narrow ? cf : nf).format(v) },
    grid: { color: position === "left" ? grid : "transparent", drawTicks: false },
    border: { display: false },
    ...extra,
  });
  // Eine Achse beginnt bei null, damit die Größenverhältnisse ehrlich bleiben.
  // Zwei Achsen skalieren je Reihe für sich, so wird auch die kleinere Reihe als Verlauf sichtbar.
  const yScales = dual
    ? { yU: axis("Arbeitslose", cU, "left"), yV: axis("Offene Stellen", cV, "right") }
    : { y: axis("Anzahl", muted, "left", { beginAtZero: true }) };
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
        line("Arbeitslose", series.months.map((m) => m.unemployed), cU, dual ? "yU" : "y"),
        line("Offene Stellen", series.months.map((m) => m.vacancies), cV, dual ? "yV" : "y"),
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      layout: { padding: { top: 4 } },
      scales: {
        x: { ticks: { color: muted, font, maxRotation: 0, autoSkipPadding: 12 }, grid: { display: false }, border: { display: false } },
        ...yScales,
      },
      plugins: {
        legend: { display: false }, // eigene Legende im HTML
        tooltip: tooltipOptions(series.months, font, (v) => nf.format(v)),
      },
    },
  });
}

function renderIndeedChart(ind) {
  if (typeof Chart === "undefined") return;
  const muted = cssVar("--muted"), grid = cssVar("--grid");
  const font = { family: cssVar("--font"), size: 11 };
  const line = (label, field, c, dashed) => ({
    label,
    data: ind.months.map((m) => m[field]),
    borderColor: c,
    backgroundColor: c,
    borderWidth: dashed ? 1.5 : 2.5,
    borderDash: dashed ? [5, 4] : [],
    pointRadius: 0,
    pointHoverRadius: 5,
    pointBorderColor: cssVar("--bg"),
    pointBorderWidth: 2,
    cubicInterpolationMode: "monotone",
  });
  const cDE = cssVar("--c-de"), cUS = cssVar("--c-us");
  charts.indeed?.destroy();
  charts.indeed = new Chart(document.getElementById("chart-indeed"), {
    type: "line",
    data: {
      labels: ind.months.map((m) => monthShort(m.month)),
      datasets: [
        line("Software DE", "de_software", cDE, false),
        line("Software USA", "us_software", cUS, false),
        line("alle DE", "de_total", cDE, true),
        line("alle USA", "us_total", cUS, true),
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      layout: { padding: { top: 4 } },
      scales: {
        x: { ticks: { color: muted, font, maxRotation: 0, autoSkipPadding: 12 }, grid: { display: false }, border: { display: false } },
        y: {
          title: { display: !isNarrow(), text: "Index (Feb. 2020 = 100)", color: muted, font },
          ticks: { color: muted, font, padding: 6, maxTicksLimit: 6 },
          grid: { color: grid, drawTicks: false },
          border: { display: false },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: tooltipOptions(ind.months, font, (v) => rf.format(v)),
      },
    },
  });
}

// ---------------------------------------------------------------- Bedienung der Diagramme

const ICONS = {
  expand: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  close: "M6 6l12 12M18 6L6 18",
};
const icon = (name) => svg("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true" },
  svg("path", { d: ICONS[name], fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }));

// Vergrößern: Die Karte füllt das Fenster; wo der Browser es kann, zusätzlich echtes Vollbild.
let zoomed = null;
const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;

function setZoomButton(card, open) {
  const btn = card.querySelector(".zoom-btn");
  btn.replaceChildren(icon(open ? "close" : "expand"), el("span", {}, open ? "Schließen" : "Vergrößern"));
  btn.setAttribute("aria-label", open ? "Vergrößerung schließen" : "Diagramm vergrößern");
}

function openZoom(card) {
  if (zoomed) return;
  zoomed = card;
  card.classList.add("is-zoomed");
  document.body.classList.add("has-zoom");
  setZoomButton(card, true);
  const request = card.requestFullscreen || card.webkitRequestFullscreen;
  if (request) {
    try { request.call(card)?.catch?.(() => {}); } catch { /* bleibt beim Vergrößern im Fenster */ }
  }
  card.querySelector(".zoom-btn").focus({ preventScroll: true });
}

function closeZoom() {
  if (!zoomed) return;
  const card = zoomed;
  zoomed = null;
  card.classList.remove("is-zoomed");
  document.body.classList.remove("has-zoom");
  setZoomButton(card, false);
  if (fullscreenElement()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { exit.call(document)?.catch?.(() => {}); } catch { /* schon beendet */ }
  }
  card.querySelector(".zoom-btn").focus({ preventScroll: true });
}

function setupChartTools() {
  if (typeof Chart === "undefined") return;
  for (const key of ["software", "total", "indeed", "us"]) {
    const canvas = document.getElementById(`chart-${key}`);
    const card = canvas.closest(".chart-card");
    const tools = el("div", { class: "chart-tools" });

    if (DUAL_AXIS_KEYS.includes(key)) {
      const seg = el("div", { class: "seg", role: "group", "aria-label": "Achsen der Werte" });
      for (const [n, text] of [[1, "1 Achse"], [2, "2 Achsen"]]) {
        const b = el("button", { type: "button", "aria-pressed": String(axisMode[key] === n) }, text);
        b.addEventListener("click", () => {
          if (axisMode[key] === n) return;
          axisMode[key] = n;
          for (const other of seg.children) other.setAttribute("aria-pressed", String(other === b));
          renderChart(key, chartSeries[key]);
        });
        seg.append(b);
      }
      tools.append(seg);
    }

    const zoomBtn = el("button", { type: "button", class: "zoom-btn" });
    zoomBtn.addEventListener("click", () => (zoomed === card ? closeZoom() : openZoom(card)));
    tools.append(zoomBtn);
    card.querySelector(".card-head").after(tools);
    setZoomButton(card, false);

    canvas.title = "Zum Vergrößern klicken";
    canvas.addEventListener("click", () => { if (!zoomed) openZoom(card); });
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && zoomed && !fullscreenElement()) closeZoom(); });
  // Vollbild per Esc oder Zurück-Geste beendet: auch die Vergrößerung schließen
  for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) {
    document.addEventListener(ev, () => { if (!fullscreenElement()) closeZoom(); });
  }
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
    renderTable(key, s[key].months, BA_COLUMNS);
    renderChart(key, s[key]);
  }

  // Vergleich USA: fehlt ein Block (Quelle nicht erreichbar), bleibt der Teil leer
  const intl = data.international || {};
  if (intl.indeed || intl.us_total) document.getElementById("intl").hidden = false;
  if (intl.indeed) {
    renderIndeedTiles(intl.indeed);
    renderTable("indeed", intl.indeed.months, INDEED_COLUMNS);
    renderIndeedChart(intl.indeed);
  } else {
    document.getElementById("h-indeed").closest(".group").hidden = true;
    document.getElementById("chart-indeed").closest(".card").hidden = true;
  }
  if (intl.us_total) {
    renderTiles("us", intl.us_total, KINDS_US, { showMonth: true, ratioText: "je offener Stelle" });
    renderTable("us", intl.us_total.months, BA_COLUMNS);
    renderChart("us", intl.us_total);
  } else {
    document.getElementById("h-us").closest(".group").hidden = true;
    document.getElementById("chart-us").closest(".card").hidden = true;
  }
}

function rerenderCharts(data) {
  for (const key of ["software", "total"]) renderChart(key, data.series[key]);
  const intl = data.international || {};
  if (intl.indeed) renderIndeedChart(intl.indeed);
  if (intl.us_total) renderChart("us", intl.us_total);
}

async function main() {
  try {
    const res = await fetch("data.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.schema_version !== 1) throw new Error(`unbekannte schema_version ${data.schema_version}`);
    renderAll(data);
    setupChartTools();
    // Achsenbeschriftung umschalten, wenn die Breite die Handy-Grenze überschreitet
    let narrow = isNarrow();
    window.addEventListener("resize", () => {
      if (isNarrow() === narrow) return;
      narrow = isNarrow();
      rerenderCharts(data);
    });
  } catch (err) {
    const box = document.getElementById("error");
    box.textContent = `Die Daten konnten nicht geladen werden (${err.message}).`;
    box.hidden = false;
    document.getElementById("stand").textContent = "Datenstand unbekannt";
  }
}

main();
