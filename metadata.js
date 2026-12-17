const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tbd = '<span class="tbd">TBD</span>';
const cell = value => (value === null || value === undefined || value === "" ? tbd : esc(value));
const govOf = g => {
  const t = `${g || ""}`;
  if (!t) return null;
  if (/internal/i.test(t)) return ["Internal", "int"];
  if (/public domain/i.test(t)) return ["Public domain", "pub"];
  if (/CC BY-NC/i.test(t)) return ["Open (CC BY-NC, ODbL)", "open"];
  if (/CC BY/i.test(t)) return ["Open (CC BY 4.0)", "open"];
  if (/attribution/i.test(t)) return ["Public, attribution", "pub"];
  if (/licen[sc]ed/i.test(t)) return [/TBD/i.test(t) ? "Licensed, terms TBD" : "Licensed", "lic"];
  return [t === "Unknown" ? "Unknown" : t, "unk"];
};
const govCell = g => { const r = govOf(g); return r ? `<span class="gov ${r[1]}" title="${esc(g)}">${esc(r[0])}</span>` : tbd; };
const fmtCell = row => { const f = formatsOf(row); return f[0] === "Not recorded" ? tbd : `<div class="fmts">${f.map(x => `<span class="fmt">${esc(x)}</span>`).join("")}</div>`; };
const num = value => (value === null || value === undefined ? tbd : Number(value).toLocaleString("en-US"));

const state = { q: "", layer: "", schema: "", format: "" };
const GEO = new Set(["GeoPackage", "GeoJSON", "Shapefile", "GeoTIFF / raster", "File geodatabase", "ArcGIS / REST API", "NetCDF"]);
function formatsOf(row) {
  const t = `${row.format || ""}`.toLowerCase();
  const out = [];
  const add = (cond, name) => { if (cond && !out.includes(name)) out.push(name); };
  add(/parquet/.test(t), "Parquet");
  add(/geopackage|gpkg/.test(t), "GeoPackage");
  add(/geojson/.test(t), "GeoJSON");
  add(/shapefile/.test(t), "Shapefile");
  add(/\bcsv\b/.test(t), "CSV");
  add(/excel/.test(t), "Excel");
  add(/netcdf/.test(t), "NetCDF");
  add(/geotiff|raster/.test(t), "GeoTIFF / raster");
  add(/geodatabase/.test(t), "File geodatabase");
  const model = /xgboost|joblib/.test(t);
  add(model, "Model artifact");
  add(!model && /(^|[^a-z])json/.test(t) && !/geojson/.test(t), "JSON");
  add(/arcgis|rest api|vector tile/.test(`${t} ${(row.access || "").toLowerCase()}`), "ArcGIS / REST API");
  return out.length ? out : ["Not recorded"];
}
const open = new Set();
const mobile = window.matchMedia("(max-width: 760px)");
const DEFAULT_WIDTHS = [260, 130, 230, 150, 150, 110, 110, 200, 160, 260, 240, 150, 90];
const MIN_WIDTH = 70;
const STORE = "metadataColWidths";
let widths = (() => { try { const w = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(w) && w.length === DEFAULT_WIDTHS.length ? w : [...DEFAULT_WIDTHS]; } catch { return [...DEFAULT_WIDTHS]; } })();
let meta;

function haystack(row) {
  return [row.name, row.provider, row.format, formatsOf(row).join(" "), row.schema, row.table, row.granularity, row.governance, row.access, row.keyFields.join(" "), row.builtFrom.join(" ")].join(" ").toLocaleLowerCase();
}

function visibleRows() {
  const q = state.q.trim().toLocaleLowerCase();
  return meta.datasets.filter(row => (!state.layer || row.layer === state.layer) && (!state.schema || row.schema === state.schema) && (!state.format || formatsOf(row).includes(state.format)) && (!q || haystack(row).includes(q)));
}

function renderChips(box, label, values, key) {
  const counts = new Map();
  meta.datasets.forEach(row => counts.set(row[key], (counts.get(row[key]) || 0) + 1));
  const all = [["", "All", meta.datasets.length], ...values.filter(v => counts.get(v)).map(v => [v, v, counts.get(v)])];
  box.innerHTML = `<span class="chips-label">${label}</span>` + all.map(([value, text, n]) =>
    `<button class="chip" type="button" data-key="${key}" data-value="${esc(value)}" aria-pressed="${state[key] === value}">${esc(text === "Pipeline product" ? "Products" : text === "Source" ? "Sources" : text)}<span>${n}</span></button>`).join("");
}

function render() {
  const rows = visibleRows();
  let last = "";
  document.querySelector("#rows").innerHTML = rows.map(row => {
    const header = row.schema !== last
      ? `<tr class="schema-row"><th colspan="13" scope="colgroup"><code>${esc(row.schema)}</code><small>${esc(meta.schemaNotes[row.schema] || "")}</small></th></tr>` : "";
    last = row.schema;
    const kf = row.keyFields.length ? `<div class="kf">${row.keyFields.map(f => `<code>${esc(f)}</code>`).join("")}</div>` : tbd;
    const built = row.builtFrom.length ? row.builtFrom.map(esc).join("; ") : (row.layer === "Source" ? "Original source" : tbd);
    const link = row.links[0] ? `<small><a href="${esc(row.links[0])}" target="_blank" rel="noopener noreferrer">Source link \u2197</a></small>` : "";
    const missing = [row.records, row.attributes, row.granularity, row.size].filter(v => v === null || v === undefined || v === "").length + (row.keyFields.length ? 0 : 1);
    const status = missing ? `<span class="fill gap">${missing} of 5 facts TBD</span>` : '<span class="fill ok">Complete</span>';
    const facts = [["Source path", row.sourcePath, "path"], ["Geometry", /^none$/i.test(row.geometryType || "") ? null : row.geometryType], ["CRS", row.crs ? `EPSG:${row.crs}` : null], ["Partitioning", row.partitioning], ["Updates", row.updateFrequency], ["Full format", row.format && row.format !== formatsOf(row).join(", ") ? row.format : null], ["Terms", row.governanceSource, "url"]].filter(x => x[1]);
    const fact = ([k, v, kind]) => `<div class="fact${kind ? " " + kind : ""}"><dt>${k}</dt><dd>${kind === "url" && /^https?:/.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : kind === "path" ? `<code>${esc(v)}</code>` : esc(v)}</dd></div>`;
    const tech = (facts.length || row.notes) ? `<tr class="tech-row" data-for="${esc(row.id)}"><td class="tech-cell" colspan="13"><details class="more"${mobile.matches || open.has(row.id) ? " open" : ""}><summary>Technical notes</summary><div class="tech-body">${facts.length ? `<dl class="facts">${facts.map(fact).join("")}</dl>` : ""}${row.notes ? `<p class="note-text">${esc(row.notes)}</p>` : ""}</div></details></td></tr>` : "";
    const mline = `<span class="mline"><span class="tag ${row.layer === "Source" ? "src" : "prod"}">${esc(row.layer)}</span><code>${esc(row.table)}</code><button class="cp" type="button" data-copy="${esc(row.table)}" aria-label="Copy table name ${esc(row.table)}">Copy</button></span>`;
    return `${header}<tr data-id="${esc(row.id)}" class="${row.layer === "Source" ? "l-src" : "l-prod"}${open.has(row.id) ? " open" : ""}">
      <td class="name keep" data-label="Dataset">${esc(row.name)}<small>${esc(row.provider)}</small>${link}${mline}${status}<button class="row-toggle" type="button" aria-expanded="${open.has(row.id)}">${open.has(row.id) ? "Hide \u2212" : "Details +"}</button></td>
      <td class="keep" data-label="Layer"><span class="tag ${row.layer === "Source" ? "src" : "prod"}">${esc(row.layer)}</span></td>
      <td class="keep" data-label="Suggested table"><code>${esc(row.table)}</code></td>
      <td data-label="Format" title="${esc(row.format || "")}">${fmtCell(row)}</td>
      <td data-label="Access">${cell(row.access)}</td>
      <td class="num" data-label="Records">${num(row.records)}</td>
      <td class="num" data-label="Attributes">${num(row.attributes)}</td>
      <td data-label="Governance">${govCell(row.governance)}</td>
      <td data-label="Granularity">${cell(row.granularity)}</td>
      <td data-label="Key fields">${kf}</td>
      <td data-label="Built from">${built}</td>
      <td data-label="Vintage">${cell(row.vintage)}</td>
      <td class="num" data-label="Size">${cell(row.size)}</td></tr>${tech}`;
  }).join("") || '<tr><td colspan="13">No matching datasets.</td></tr>';
  document.querySelector("#count").textContent = rows.length === meta.datasets.length ? `${rows.length} datasets` : `Showing ${rows.length} of ${meta.datasets.length} datasets`;
  document.querySelector("#clear-f").hidden = !(state.q.trim() || state.layer || state.schema || state.format);
  renderFormats();
  const all = document.querySelector("#toggle-all");
  all.hidden = !mobile.matches;
  all.textContent = rows.length && rows.every(r => open.has(r.id)) ? "Collapse all" : "Expand all";
  renderChips(document.querySelector("#f-layer"), "Layer", ["Source", "Pipeline product"], "layer");
  renderChips(document.querySelector("#f-schema"), "Target schema", Object.keys(meta.schemaNotes), "schema");
}

function renderFormats() {
  const counts = new Map();
  meta.datasets.forEach(row => formatsOf(row).forEach(f => counts.set(f, (counts.get(f) || 0) + 1)));
  const list = [...counts.entries()].sort((a, b) => (a[0] === "Not recorded") - (b[0] === "Not recorded") || b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = Math.max(...list.map(([, n]) => n));
  const known = list.filter(([f]) => f !== "Not recorded").length;
  document.querySelector("#fmt-sub").textContent = `${known} formats across ${meta.datasets.length} datasets. A dataset can have more than one format. Select a format to filter the table.`;
  document.querySelector("#fmt-list").innerHTML = list.map(([f, n]) =>
    `<li><button type="button" data-format="${esc(f)}" aria-pressed="${state.format === f}"><span class="fmt-name">${esc(f)}</span><span class="fmt-bar"><i class="${f === "Not recorded" ? "none" : GEO.has(f) ? "geo" : ""}" style="width:${Math.round(n / max * 100)}%"></i></span><span class="fmt-n">${n}</span></button></li>`).join("");
  document.querySelector("#fmt-clear").hidden = !state.format;
}

function renderSummary() {
  const rows = meta.datasets;
  const known = key => rows.filter(r => r[key] !== null && r[key] !== undefined && r[key] !== "").length;
  const items = [["Datasets", rows.length], ["Records known", `${known("records")} of ${rows.length}`], ["Attributes known", `${known("attributes")} of ${rows.length}`], ["Governance known", `${rows.filter(r => r.governance && !/verify|TBD|unknown|confirm/i.test(r.governance)).length} of ${rows.length}`]];
  document.querySelector("#summary").innerHTML = items.map(([label, value]) => `<div class="sum"><strong>${esc(value)}</strong><span>${label}</span></div>`).join("");
  document.querySelector("#note").textContent = meta.note;
}

function download(name, text, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", text], { type }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

function csv() {
  const fields = ["id", "name", "layer", "schema", "table", "provider", "format", "access", "records", "attributes", "governance", "granularity", "keyFields", "builtFrom", "vintage", "size", "sizeBytes", "files", "geometryType", "crs", "partitioning", "sourcePath", "governanceSource", "updateFrequency", "notes"];
  const q = v => `"${String(v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : v).replaceAll('"', '""')}"`;
  return [fields, ...visibleRows().map(r => fields.map(f => r[f]))].map(row => row.map(q).join(",")).join("\r\n");
}

function applyWidths() {
  const total = `${widths.reduce((a, b) => a + b, 0)}px`;
  document.querySelectorAll(".head-table, .body-table").forEach(table => {
    table.style.width = total;
    table.querySelectorAll("colgroup col").forEach((col, i) => { col.style.width = `${widths[i]}px`; });
  });
}

function syncStickyTop() {
  const header = document.querySelector("header");
  const panel = document.querySelector(".panel");
  const headerH = header ? header.offsetHeight : 0;
  document.documentElement.style.setProperty("--header-h", `${headerH}px`);
  const panelSticky = panel && getComputedStyle(panel).position === "sticky";
  document.documentElement.style.setProperty("--head-top", `${panelSticky ? headerH + panel.offsetHeight : headerH}px`);
}

function setupResize() {
  const headTable = document.querySelector(".head-table");
  const bodyTable = document.querySelector(".body-table");
  const srHead = headTable.querySelector("thead").cloneNode(true);
  srHead.className = "sr-head";
  bodyTable.prepend(srHead);
  [headTable, bodyTable].forEach(table => {
    const cols = document.createElement("colgroup");
    cols.innerHTML = widths.map(() => "<col>").join("");
    table.prepend(cols);
  });
  const headScroll = document.querySelector(".head-scroll");
  const tableWrap = document.querySelector(".table-wrap");
  tableWrap.addEventListener("scroll", () => {
    if (headScroll.scrollLeft !== tableWrap.scrollLeft) headScroll.scrollLeft = tableWrap.scrollLeft;
  }, { passive: true });
  headScroll.addEventListener("scroll", () => {
    if (tableWrap.scrollLeft !== headScroll.scrollLeft) tableWrap.scrollLeft = headScroll.scrollLeft;
  }, { passive: true });
  syncStickyTop();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(syncStickyTop);
    [document.querySelector("header"), document.querySelector(".panel")].filter(Boolean).forEach(el => ro.observe(el));
  }
  window.addEventListener("resize", syncStickyTop, { passive: true });
  const save = () => localStorage.setItem(STORE, JSON.stringify(widths));
  headTable.querySelectorAll("thead th").forEach((th, i) => {
    const handle = document.createElement("span");
    handle.className = "rz";
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-label", `Resize column ${th.textContent.trim()}`);
    th.append(handle);
    handle.addEventListener("pointerdown", event => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      const startX = event.clientX, start = widths[i];
      handle.classList.add("drag");
      document.body.classList.add("resizing");
      const move = e => { widths[i] = Math.max(MIN_WIDTH, Math.round(start + e.clientX - startX)); applyWidths(); };
      const up = () => { handle.classList.remove("drag"); document.body.classList.remove("resizing"); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); save(); };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
    handle.addEventListener("dblclick", () => { widths[i] = DEFAULT_WIDTHS[i]; applyWidths(); save(); });
    handle.addEventListener("keydown", event => {
      const step = event.shiftKey ? 40 : 10;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        widths[i] = Math.max(MIN_WIDTH, widths[i] + (event.key === "ArrowRight" ? step : -step));
        applyWidths(); save();
      }
    });
  });
  document.querySelector("#reset-cols").addEventListener("click", () => { widths = [...DEFAULT_WIDTHS]; applyWidths(); save(); });
  applyWidths();
}

async function init() {
  try {
    const response = await fetch("./data/metadata.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(response.status);
    meta = await response.json();
  } catch (error) {
    document.querySelector("#count").textContent = "The metadata could not be loaded.";
    return;
  }
  setupResize();
  renderSummary();
  render();
  document.querySelector("#q").addEventListener("input", event => { state.q = event.target.value; render(); });
  document.querySelector(".panel").addEventListener("click", event => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    state[chip.dataset.key] = chip.dataset.value;
    render();
  });
  document.querySelector("#rows").addEventListener("click", event => {
    const cp = event.target.closest(".cp");
    if (cp) {
      navigator.clipboard.writeText(cp.dataset.copy).then(() => { cp.textContent = "Copied"; cp.classList.add("done"); setTimeout(() => { cp.textContent = "Copy"; cp.classList.remove("done"); }, 1200); }).catch(() => {});
      return;
    }
    if (!mobile.matches || event.target.closest("a")) return;
    const tr = event.target.closest("tr[data-id]");
    if (!tr) return;
    open.has(tr.dataset.id) ? open.delete(tr.dataset.id) : open.add(tr.dataset.id);
    render();
  });
  document.querySelector("#toggle-all").addEventListener("click", () => {
    const rows = visibleRows();
    const everyOpen = rows.every(r => open.has(r.id));
    rows.forEach(r => (everyOpen ? open.delete(r.id) : open.add(r.id)));
    render();
  });
  mobile.addEventListener("change", render);
  const exportBtn = document.querySelector("#export-btn");
  const exportMenu = document.querySelector("#export-menu");
  const closeMenu = () => { exportMenu.hidden = true; exportBtn.setAttribute("aria-expanded", "false"); };
  exportBtn.addEventListener("click", () => { const open = exportMenu.hidden; exportMenu.hidden = !open; exportBtn.setAttribute("aria-expanded", String(open)); if (open) exportMenu.querySelector("button").focus(); });
  document.addEventListener("click", event => { if (!event.target.closest(".menu")) closeMenu(); });
  exportMenu.addEventListener("click", closeMenu);
  exportMenu.addEventListener("keydown", event => {
    const items = [...exportMenu.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") { event.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (event.key === "Escape") { closeMenu(); exportBtn.focus(); }
  });
  document.querySelector("#clear-f").addEventListener("click", () => { state.q = ""; state.layer = ""; state.schema = ""; state.format = ""; document.querySelector("#q").value = ""; render(); });
  document.querySelector("#fmt-list").addEventListener("click", event => { const b = event.target.closest("[data-format]"); if (!b) return; state.format = state.format === b.dataset.format ? "" : b.dataset.format; render(); });
  document.querySelector("#fmt-clear").addEventListener("click", () => { state.format = ""; render(); });
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { event.preventDefault(); document.querySelector("#q").focus(); }
    else if (event.key === "Escape" && document.activeElement.id === "q" && document.activeElement.value) { state.q = ""; document.activeElement.value = ""; render(); }
  });
  document.querySelector("#dl-csv").addEventListener("click", () => download("dataset-metadata.csv", csv(), "text/csv;charset=utf-8"));
  document.querySelector("#dl-json").addEventListener("click", () => download("dataset-metadata.json", JSON.stringify(visibleRows(), null, 2), "application/json"));
}

init();
