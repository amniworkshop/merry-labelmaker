/* Merry Labelmaker — browser edition. Everything runs in this page:
   the list is read, drawn and turned into a PDF on this device. */
import { FontBook, FALLBACK } from "./fonts.js";
import { groupedLabels } from "./labels.js";
import { THEMES, ICONS, DECOR } from "./render.js";
import { readRows, parseRows, truthy, isAddressFile, sheetExportUrl } from "./sheet.js";
import { DEFAULTS, withKeys, isIncluded as included, paintSheet, paintThumb, buildPdf } from "./engine.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const STORE_SETTINGS = "merry-labelmaker.settings";
const STORE_LIST = "merry-labelmaker.list";

let S = {};            // settings
let D = null;          // loaded sheet data
const CAT = groupedLabels();
const fonts = new FontBook("fonts/");
let page = 0, pages = 1;
let previewSeq = 0;
let welcomeHTML = "";

const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, err = false, ms = 4200) {
  const t = $("#toast");
  t.innerHTML = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}

// ------------------------------------------------------------------------ storage (this browser only)
function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}
function writeStore(key, value) {
  try {
    if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

// ------------------------------------------------------------------------ settings
const saveSettings = debounce(() => writeStore(STORE_SETTINGS, S), 400);
function set(patch, { preview = true, thumbs = false } = {}) {
  Object.assign(S, patch);
  saveSettings();
  if (preview) refreshPreview();
  if (thumbs) refreshThumbs();
  syncSummary();
}

// ------------------------------------------------------------------------ boot
async function boot() {
  S = { ...DEFAULTS, ...(readStore(STORE_SETTINGS) || {}) };
  for (const k of Object.keys(S)) if (!(k in DEFAULTS)) delete S[k];
  await fonts.init();
  await fonts.loadAll([FALLBACK, S.name_font, S.addr_font]);
  welcomeHTML = $("#people").innerHTML;
  const saved = readStore(STORE_LIST);
  if (saved?.rows) {
    try { D = { ...withKeys(parseRows(saved.rows)), source: saved.source }; } catch { D = null; }
  }
  setupHeader();
  setupList();
  setupStock();
  setupStyle();
  setupFlair();
  setupPrint();
  setupPreview();
  applyMode();
  if (D) onData(D);
  renderStartGrid();
  refreshPreview();
  refreshThumbs();
  elfChatter();
  setupInstall();
}

// ------------------------------------------------------------------------ header
function setupHeader() {
  $$(".mode-switch button").forEach(b => b.onclick = () => { set({ mode: b.dataset.mode }); applyMode(); jingle(2); });
  const snowBtn = $("#snowBtn"), soundBtn = $("#soundBtn");
  const sync = () => { snowBtn.classList.toggle("off", !S.snow); soundBtn.classList.toggle("off", !S.sound); };
  snowBtn.onclick = () => { set({ snow: !S.snow }, { preview: false }); sync(); };
  soundBtn.onclick = () => { set({ sound: !S.sound }, { preview: false }); sync(); if (S.sound) jingle(3); };
  sync();
  $("#returnAddress").value = S.return_address || "";
  $("#returnAddress").oninput = e => set({ return_address: e.target.value });
  $("#returnCount").value = S.return_count || 0;
  $("#returnCount").oninput = e => set({ return_count: Math.max(0, Math.trunc(+e.target.value) || 0) });
}

function applyMode() {
  const ret = S.mode === "return";
  $$(".mode-switch button").forEach(b => b.classList.toggle("on", b.dataset.mode === (S.mode || "recipients")));
  $("#listPanel").hidden = ret;
  $("#returnPanel").hidden = !ret;
  syncSummary();
}

// ------------------------------------------------------------------------ data & list
function setupList() {
  $("#sheetUrl").value = S.sheet_url || "";
  $("#fetchBtn").onclick = fetchSheet;
  $("#sheetUrl").onkeydown = e => { if (e.key === "Enter") fetchSheet(); };
  const drop = $("#drop"), fi = $("#fileInput");
  $("#browse").onclick = e => { e.preventDefault(); fi.click(); };
  $("#modalBrowse").onclick = e => { e.preventDefault(); fi.click(); };
  fi.onchange = () => { if (fi.files[0]) upload(fi.files[0]); fi.value = ""; };
  const zones = () => [drop, $("#modalDrop")];
  ["dragenter", "dragover"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); zones().forEach(z => z.classList.add("over")); }));
  ["dragleave", "drop"].forEach(ev => document.addEventListener(ev, e => {
    e.preventDefault();
    if (ev === "drop" || !e.relatedTarget) zones().forEach(z => z.classList.remove("over"));
  }));
  document.addEventListener("drop", e => { const f = e.dataTransfer?.files?.[0]; if (f) upload(f); });

  $("#filterColumn").onchange = e => { set({ filter_column: e.target.value, filter_mode: e.target.value ? "flagged" : "all" }); renderPeople(); };
  $("#nameColumn").onchange = e => { set({ name_column: e.target.value }); renderPeople(); };
  $("#sort").value = S.sort || "sheet";
  $("#sort").onchange = e => set({ sort: e.target.value });
  $("#search").oninput = renderPeople;
  $("#selAll").onclick = () => bulk(true);
  $("#selNone").onclick = () => bulk(false);
  $("#selReset").onclick = () => { set({ overrides: {} }); renderPeople(); toast("Back to whatever the sheet says ✔"); };
  $("#sampleBtn").onclick = loadSample;
  $("#forgetBtn").onclick = forgetList;
}

function when() {
  return new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Read a list file's bytes, keep it in this browser, and show it. */
async function ingest(bytes, filename, origin) {
  const rows = await readRows(bytes, filename);
  const parsed = parseRows(rows);
  if (!parsed.people.length) throw new Error("I couldn't find any rows with names in that file.");
  const source = { file: origin, when: when() };
  if (!writeStore(STORE_LIST, { rows, source })) toast("Loaded, but this browser wouldn't let me save the list for next time.", true);
  D = { ...withKeys(parsed), source };
  page = 0;
  onData(D);
  return D;
}

async function loadSample() {
  try {
    const r = await fetch("samples/nice_list.csv");
    if (!r.ok) throw new Error("The sample list is missing from this copy of the site.");
    const d = await ingest(new Uint8Array(await r.arrayBuffer()), "nice_list.csv", "Sample list (fake names)");
    toast(`📜 Loaded <b>${d.people.length}</b> sample names. These are pretend people.`);
    jingle(3);
  } catch (e) { toast(esc(e.message), true); }
}

async function upload(file) {
  if (!isAddressFile(file.name)) return toast("Please drop a .csv or .xlsx address list.", true);
  if (file.size > 8 * 1024 * 1024) return toast("That file is too big. Address lists should be under 8 MB.", true);
  try {
    const d = await ingest(new Uint8Array(await file.arrayBuffer()), file.name, file.name);
    const wasFetching = !$("#fetchModal").hidden;
    $("#fetchModal").hidden = true;
    toast(`📜 Loaded <b>${d.people.length}</b> people from ${esc(file.name)}`);
    jingle(3);
    if (wasFetching) confetti(60);
  } catch (e) { toast(esc(e.message), true); }
}

let exportUrl = null;
async function fetchSheet() {
  const url = $("#sheetUrl").value.trim();
  if (!url) return toast("Paste your Google Sheet link first (copy it from the browser address bar).", true);
  exportUrl = sheetExportUrl(url);
  if (!exportUrl) return toast("That doesn't look like a Google Sheets link. Copy it from your browser's address bar.", true);
  set({ sheet_url: url }, { preview: false });
  const btn = $("#fetchBtn");
  btn.disabled = true;
  // Pop the tab open now, while the click still counts, in case the sheet is private.
  let tab = null;
  try {
    // 1) Works when the sheet is shared "Anyone with the link". No cookies are sent.
    const r = await fetch(exportUrl, { credentials: "omit", cache: "no-store" });
    const type = r.headers.get("content-type") || "";
    if (r.ok && type.includes("text/csv")) {
      const d = await ingest(new Uint8Array(await r.arrayBuffer()), "sheet.csv", "Google Sheet");
      toast(`📜 Fetched <b>${d.people.length}</b> people fresh from Google Sheets!`);
      jingle(3); confetti(60);
      btn.disabled = false;
      return;
    }
  } catch { /* private sheet: Google refuses without a sign-in */ }
  btn.disabled = false;
  // 2) Private sheet: the user's own signed-in browser downloads it; they drop it back in.
  tab = window.open(exportUrl, "_blank", "noopener");
  $("#fetchModal").hidden = false;
  if (!tab) $("#reopenSheet").focus();
}
$("#reopenSheet").onclick = () => exportUrl && window.open(exportUrl, "_blank", "noopener");
$("#cancelFetch").onclick = () => { $("#fetchModal").hidden = true; };

function forgetList() {
  writeStore(STORE_LIST, null);
  D = null;
  set({ overrides: {}, name_edits: {}, sheet_url: "", filter_column: null, name_column: "" });
  $("#sheetUrl").value = "";
  $("#sourceInfo").textContent = "No list loaded yet.";
  $("#people").innerHTML = welcomeHTML;
  $("#filterColumn").innerHTML = "";
  $("#nameColumn").innerHTML = "";
  $("#forgetBtn").hidden = true;
  $(".template").hidden = false;
  renderCounts();
  toast("🧹 List removed from this browser. Your own file or sheet is untouched.");
}

function onData(data) {
  D = data;
  $("#sourceInfo").innerHTML = data.source ? `✅ <b>${data.people.filter(p => p.has_address).length}</b> addresses · from ${esc(data.source.file)} · ${esc(data.source.when)}` : "";
  $("#forgetBtn").hidden = false;
  $(".template").hidden = true;
  const fc = $("#filterColumn");
  fc.innerHTML = `<option value="">Everyone</option>` +
    data.flag_columns.map(c => `<option value="${esc(c)}">✔ ${esc(c)}</option>`).join("");
  if (S.filter_column == null || (S.filter_column && !data.flag_columns.includes(S.filter_column))) {
    const guess = data.flag_columns.find(c => /christmas|xmas|holiday|card/i.test(c)) || "";
    S.filter_column = guess;
    S.filter_mode = guess ? "flagged" : "all";
  }
  fc.value = S.filter_column || "";
  const nc = $("#nameColumn");
  nc.innerHTML = data.name_columns.map(c => `<option>${esc(c)}</option>`).join("");
  if (!data.name_columns.includes(S.name_column)) S.name_column = data.name_columns[0];
  nc.value = S.name_column;
  set({}, { preview: true });
  renderPeople();
}

const isIncluded = p => included(p, S);
function displayName(p) {
  return (S.name_edits || {})[p.key] || p.fields[S.name_column] || Object.entries(p.fields).find(([k, v]) => /name/i.test(k) && v)?.[1] || "(no name)";
}
function where(p) {
  const m = D.mapping, f = p.fields;
  if (!p.has_address) return "📭 No address on file";
  return [f[m.city], f[m.state]].filter(Boolean).join(", ") || f[m.address];
}

const closedSections = new Set();
function renderPeople() {
  const box = $("#people");
  if (!D) return;
  const q = $("#search").value.trim().toLowerCase();
  const groups = new Map();
  for (const p of D.people) {
    if (q && !Object.values(p.fields).join(" ").toLowerCase().includes(q) && !displayName(p).toLowerCase().includes(q)) continue;
    if (!groups.has(p.section)) groups.set(p.section, []);
    groups.get(p.section).push(p);
  }
  box.innerHTML = "";
  for (const [sec, ps] of groups) {
    const el = document.createElement("div");
    el.className = "section" + (closedSections.has(sec) ? " closed" : "");
    const on = ps.filter(isIncluded).length;
    el.innerHTML = `<div class="section-head"><span class="caret">▾</span><span class="t">${esc(sec)}</span><span class="n">${on}/${ps.filter(p => p.has_address).length}</span><span class="spacer"></span><button class="link" data-all>all</button><button class="link" data-none>none</button></div>`;
    $(".section-head", el).onclick = e => {
      if (e.target.dataset.all !== undefined) return bulk(true, ps);
      if (e.target.dataset.none !== undefined) return bulk(false, ps);
      closedSections.has(sec) ? closedSections.delete(sec) : closedSections.add(sec);
      el.classList.toggle("closed");
    };
    for (const p of ps) {
      const inc = isIncluded(p);
      const row = document.createElement("div");
      row.className = "person " + (!p.has_address ? "noaddr" : inc ? "on" : "off");
      row.title = p.has_address ? "Click to toggle · ✏️ to change how the name prints" : "No street address in the sheet. Add one to include them";
      const edited = (S.name_edits || {})[p.key] ? ` <span class="edited">✏️ custom</span>` : "";
      row.innerHTML = `<div class="tick"></div><div class="who"><div class="nm">${esc(displayName(p))}${edited}</div><div class="loc">${esc(where(p))}</div></div>` +
        (p.has_address ? `<button class="edit" title="Change how this name prints">✏️</button>` : "");
      row.onclick = e => {
        if (!p.has_address) return;
        if (e.target.classList.contains("edit")) return editName(p, row);
        const ov = { ...(S.overrides || {}) };
        ov[p.key] = !inc;
        set({ overrides: ov });
        if (!inc) ding();
        renderPeople();
      };
      el.appendChild(row);
    }
    box.appendChild(el);
  }
  renderCounts();
}

function renderCounts() {
  const people = D?.people || [];
  const included = people.filter(isIncluded).length;
  const withAddr = people.filter(p => p.has_address).length;
  $("#niceCount").textContent = included;
  $("#naughtyCount").textContent = withAddr - included;
  const missing = people.filter(p => !p.has_address && (S.filter_column ? truthy(p.fields[S.filter_column]) : true));
  const pill = $("#missingPill");
  pill.hidden = !missing.length;
  pill.textContent = `📭 ${missing.length} missing address`;
  pill.title = "Marked for a card but no address in the sheet:\n" + missing.map(displayName).join("\n");
  syncSummary();
}

function bulk(on, list) {
  const ov = { ...(S.overrides || {}) };
  for (const p of list || D?.people || []) if (p.has_address) ov[p.key] = on;
  set({ overrides: ov });
  renderPeople();
}

function editName(p, row) {
  const nm = row.querySelector(".nm");
  if (!nm) return;
  const inp = document.createElement("input");
  inp.value = displayName(p);
  nm.replaceWith(inp);
  inp.focus(); inp.select();
  inp.onclick = e => e.stopPropagation();
  let finished = false;
  const done = save => {
    if (finished) return;
    finished = true;
    if (save) {
      const edits = { ...(S.name_edits || {}) };
      const v = inp.value.trim();
      if (!v || v === (p.fields[S.name_column] || "")) delete edits[p.key]; else edits[p.key] = v;
      set({ name_edits: edits });
    }
    renderPeople();
  };
  inp.onkeydown = e => { if (e.key === "Enter") done(true); if (e.key === "Escape") done(false); };
  inp.onblur = () => done(true);
}

// ------------------------------------------------------------------------ label stock
function allLabels() { return Object.values(CAT).flat(); }
function setupStock() {
  const sel = $("#stock"), search = $("#stockSearch");
  const render = () => {
    const q = search.value.trim().toLowerCase();
    let html = `<optgroup label="✂️ Make your own"><option value="custom">Custom size…</option></optgroup>`;
    for (const [sup, ls] of Object.entries(CAT)) {
      const hits = ls.filter(l => !q || (sup + " " + l.name + " " + l.note).toLowerCase().includes(q));
      if (hits.length) html += `<optgroup label="${esc(sup)}">` + hits.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join("") + `</optgroup>`;
    }
    sel.innerHTML = html;
    sel.value = S.label_id;
  };
  search.oninput = render;
  sel.onchange = () => { set({ label_id: sel.value, start_pos: 0 }); syncStock(); };
  render();
  $$("#customBox [data-c]").forEach(inp => {
    inp.value = S.custom?.[inp.dataset.c] ?? "";
    inp.oninput = () => {
      const c = { ...(S.custom || {}) };
      c[inp.dataset.c] = inp.type === "number" ? (inp.value === "" ? "" : +inp.value) : inp.value;
      set({ custom: c, start_pos: 0 });
    };
  });
  $("#copies").value = S.copies || 1;
  $("#copies").oninput = e => set({ copies: Math.max(1, Math.min(20, Math.trunc(+e.target.value) || 1)) });
  syncStock();
}
function syncStock() {
  const l = allLabels().find(x => x.id === S.label_id);
  $("#customBox").hidden = S.label_id !== "custom";
  $("#stockNote").textContent = l ? (l.note ? "💡 " + l.note : "") : "Enter your sheet's measurements in inches.";
}

let LABEL = null; // current label geometry (from preview)
function renderStartGrid() {
  const g = $("#startGrid");
  if (!LABEL) return;
  const { cols, rows, w, h, shape } = LABEL;
  const maxW = 330, maxH = 210;
  const cell = Math.min(maxW / cols / Math.max(w / h, .5), maxH / rows);
  const cw = Math.max(8, Math.min(60, cell * (w / h))), ch = Math.max(5, Math.min(40, cell));
  g.style.gridTemplateColumns = `repeat(${cols}, ${cw}px)`;
  const total = cols * rows, sp = Math.min(S.start_pos || 0, total - 1);
  let html = "";
  for (let i = 0; i < total; i++) html += `<div data-i="${i}" class="${i < sp ? "used" : i === sp ? "first" : ""} ${shape === "circle" ? "circle" : ""}" style="height:${ch}px" title="Start at label ${i + 1}"></div>`;
  g.innerHTML = html;
  $$("div", g).forEach(d => d.onclick = () => { set({ start_pos: +d.dataset.i }); renderStartGrid(); });
  $("#startInfo").textContent = sp ? `Skipping ${sp} used label${sp > 1 ? "s" : ""}, starting at #${sp + 1}` : "Starting at the top-left label";
}

// ------------------------------------------------------------------------ style
const TAGLINES = ["Merry & Bright", "Ho Ho Ho!", "Season's Greetings", "Joy to the World", "Fa la la la la", "Special Delivery · North Pole", "Happy Holidays", "Let it Snow", "Do Not Open Until Dec 25", "Peace on Earth", "Sleigh All Day", "Feliz Navidad"];
function setupStyle() {
  bindRange("#nameRatio", "name_ratio", "#ratioVal", v => Math.round(v * 100) + "%");
  bindRange("#maxSize", "max_size", "#maxVal", v => v + "pt");
  bindRange("#lineSpacing", "line_spacing", "#leadVal", v => (+v).toFixed(2) + "×");
  bindSeg("#align", "align");
  bindCheck("#nameInColor", "name_in_color", true);
  bindCheck("#uppercase", "uppercase");
  $("#tagline").value = S.tagline || "";
  $("#tagline").oninput = e => set({ tagline: e.target.value });
  $("#taglineChips").innerHTML = TAGLINES.map(t => `<button class="chip">${esc(t)}</button>`).join("") + `<button class="chip" data-clear>✖ none</button>`;
  $$("#taglineChips .chip").forEach(b => b.onclick = () => {
    const v = b.dataset.clear !== undefined ? "" : b.textContent;
    $("#tagline").value = v; set({ tagline: v }); if (v) ding();
  });
  const pickers = [fontPicker($("#nameFontPick"), "name_font", "The Kringle Family"), fontPicker($("#addrFontPick"), "addr_font", "123 Candy Cane Ln")];
  const lf = $("#localFontsBtn");
  lf.hidden = !FontBook.canUseLocal();
  lf.onclick = async () => {
    try {
      const n = await fonts.addLocalFonts();
      lf.hidden = true;
      pickers.forEach(p => p.refresh());
      toast(n ? `🖋️ Added <b>${n}</b> fonts from this computer. Look under "On this computer".` : "No extra fonts found on this computer.");
    } catch (e) {
      toast("Your browser didn't share this computer's fonts. The built-in fonts still work great!", true);
    }
  };
}

function bindRange(sel, key, valSel, fmt) {
  const el = $(sel);
  el.value = S[key];
  const show = () => valSel && ($(valSel).textContent = fmt(el.value));
  show();
  el.oninput = () => { show(); set({ [key]: +el.value }); };
}
function bindSeg(sel, key, after) {
  const box = $(sel);
  const sync = () => $$("button", box).forEach(b => b.classList.toggle("on", b.dataset.v === S[key]));
  $$("button", box).forEach(b => b.onclick = () => { set({ [key]: b.dataset.v }); sync(); after && after(); });
  sync();
}
function bindCheck(sel, key, thumbs = false) {
  const el = $(sel);
  el.checked = !!S[key];
  el.onchange = () => set({ [key]: el.checked }, { thumbs });
}

// Load a font's preview only when it scrolls into view
function showInFont(el, key) {
  fonts.load(key).then(f => { el.style.fontFamily = fonts.cssFamily(f); }).catch(() => {});
}
const fontObserver = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { showInFont(e.target, e.target.dataset.key); fontObserver.unobserve(e.target); }
}, { rootMargin: "100px" });

async function pickFont(key, fontKey) {
  await fonts.load(fontKey);
  if (fontKey !== FALLBACK && fonts.get(fontKey) === fonts.get(FALLBACK)) {
    toast("That font can't go into a PDF (it isn't a TrueType font). Try another one!", true);
    return false;
  }
  set({ [key]: fontKey }, { thumbs: true });
  return true;
}

function fontPicker(root, key, sample) {
  let cat = "All";
  root.innerHTML = `<button class="current"><span></span><small>change ▾</small></button>
    <div class="dropdown" hidden><input placeholder="Search fonts…"><div class="cats"></div><div class="list"></div></div>`;
  const cur = $(".current span", root), dd = $(".dropdown", root), list = $(".list", root), q = $("input", dd), catsEl = $(".cats", dd);
  const showCur = () => {
    const f = fonts.catalog.find(f => f.key === S[key]) || fonts.catalog[0];
    cur.textContent = f ? f.name : "Quicksand";
    if (f) showInFont(cur, f.key);
  };
  const fill = () => {
    const cats = ["All", ...new Set(fonts.catalog.map(f => f.category))];
    catsEl.innerHTML = cats.map(c => `<button data-c="${esc(c)}" class="${c === cat ? "on" : ""}">${esc(c)}</button>`).join("");
    $$("button", catsEl).forEach(b => b.onclick = () => { cat = b.dataset.c; fill(); });
    const s = q.value.trim().toLowerCase();
    let html = "", last = "";
    for (const f of fonts.catalog) {
      if (cat !== "All" && f.category !== cat) continue;
      if (s && !f.name.toLowerCase().includes(s)) continue;
      if (f.category !== last) { html += `<div class="grp">${esc(f.category)}</div>`; last = f.category; }
      html += `<div class="opt ${f.key === S[key] ? "on" : ""}" data-key="${esc(f.key)}"><span data-key="${esc(f.key)}">${esc(sample)}</span><small>${esc(f.name)}</small></div>`;
    }
    list.innerHTML = html || `<div class="hint" style="padding:10px">No fonts match.</div>`;
    $$(".opt span", list).forEach(sp => fontObserver.observe(sp));
    $$(".opt", list).forEach(o => {
      o.onclick = async () => { dd.hidden = true; hoverPreview(key, null); if (await pickFont(key, o.dataset.key)) showCur(); };
      o.onmouseenter = () => hoverPreview(key, o.dataset.key);
    });
  };
  $(".current", root).onclick = e => {
    e.stopPropagation();
    $$(".fontpick .dropdown").forEach(x => x !== dd && (x.hidden = true));
    dd.hidden = !dd.hidden;
    if (!dd.hidden) { fill(); q.focus(); list.querySelector(".on")?.scrollIntoView({ block: "center" }); }
  };
  dd.onclick = e => e.stopPropagation();
  dd.onmouseleave = () => hoverPreview(key, null);
  q.oninput = fill;
  document.addEventListener("click", () => { if (!dd.hidden) { dd.hidden = true; hoverPreview(key, null); } });
  showCur();
  return { refresh: () => { if (!dd.hidden) fill(); } };
}
// Hovering a font previews it live on the sheet without committing
let hoverState = null;
const hoverPreview = debounce((key, fontKey) => {
  hoverState = fontKey ? { [key]: fontKey } : null;
  refreshPreview();
}, 180);

// ------------------------------------------------------------------------ flair
function setupFlair() {
  bindCheck("#surprise", "surprise");
  $("#surprise").addEventListener("change", () => { syncGalleries(); if (S.surprise) jingle(2); });
  bindSeg("#iconPos", "icon_pos", () => refreshThumbs("icon"));
  bindRange("#iconScale", "icon_scale", "#iconScaleVal", v => Math.round(v * 100) + "%");
  bindCheck("#bgTint", "background_tint");
  $("#bgTint").addEventListener("change", () => refreshThumbs());

  const tg = $("#themeGallery");
  tg.innerHTML = Object.entries(THEMES).map(([k, t]) => `<button class="tile" data-k="${k}"><img alt=""><div>${esc(t.label)}</div></button>`).join("");
  $$(".tile", tg).forEach(b => b.onclick = () => { set({ theme: b.dataset.k }, { thumbs: true }); syncGalleries(); ding(); });

  const ig = $("#iconGallery");
  ig.innerHTML = [["none", "Nothing"], ...Object.entries(ICONS).map(([k, v]) => [k, v[0]])].map(([k, n]) => `<button class="tile" data-k="${k}"><img alt=""><div>${esc(n)}</div></button>`).join("");
  $$(".tile", ig).forEach(b => b.onclick = () => { set({ icon: b.dataset.k, surprise: false }); $("#surprise").checked = false; syncGalleries(); ding(); });

  const dg = $("#decorGallery");
  dg.innerHTML = Object.entries(DECOR).map(([k, n]) => `<button class="tile" data-k="${k}"><img alt=""><div>${esc(n)}</div></button>`).join("");
  $$(".tile", dg).forEach(b => b.onclick = () => { set({ decor: b.dataset.k }); syncGalleries(); ding(); });
  syncGalleries();
}
function syncGalleries() {
  $$("#themeGallery .tile").forEach(b => b.classList.toggle("on", b.dataset.k === S.theme));
  $$("#iconGallery .tile").forEach(b => { b.classList.toggle("on", !S.surprise && b.dataset.k === S.icon); b.classList.toggle("dim", !!S.surprise); });
  $$("#decorGallery .tile").forEach(b => b.classList.toggle("on", b.dataset.k === S.decor));
}

const SAMPLE = ["The Kringle Family", ["1 Candy Cane Lane", "North Pole, AK 99705"]];
const thumbCanvas = document.createElement("canvas");
const refreshThumbs = debounce(async only => {
  await fonts.loadAll([S.name_font, S.addr_font]);
  const kinds = {
    theme: ["#themeGallery", Object.keys(THEMES).map(k => [k, { ...S, theme: k }])],
    icon: ["#iconGallery", ["none", ...Object.keys(ICONS)].map(k => [k, { ...S, icon: k, surprise: false, decor: "none", background_tint: false, tagline: "" }])],
    decor: ["#decorGallery", Object.keys(DECOR).map(k => [k, { ...S, decor: k, icon: "none", surprise: false, tagline: "" }])],
  };
  for (const [kind, [gal, list]] of Object.entries(kinds)) {
    if (only && only !== kind) continue;
    for (const [k, S2] of list) {
      paintThumb(thumbCanvas, SAMPLE, S2, fonts);
      const img = $(`${gal} .tile[data-k="${k}"] img`);
      if (img) img.src = thumbCanvas.toDataURL("image/png");
    }
  }
}, 300);

// ------------------------------------------------------------------------ print tab
function setupPrint() {
  bindRange("#nudgeX", "nudge_x", "#nxVal", v => (+v >= 0 ? "+" : "") + (+v).toFixed(2) + "\"");
  bindRange("#nudgeY", "nudge_y", "#nyVal", v => (+v >= 0 ? "+" : "") + (+v).toFixed(2) + "\"");
  bindCheck("#printOutlines", "print_outlines");
  $("#nudgeReset").onclick = () => { set({ nudge_x: 0, nudge_y: 0 }); $("#nudgeX").value = 0; $("#nudgeY").value = 0; $("#nxVal").textContent = "+0.00\""; $("#nyVal").textContent = "+0.00\""; };
  $("#testBtn").onclick = () => generate(true);
  $$(".tabs button").forEach(b => b.onclick = () => {
    $$(".tabs button").forEach(x => x.classList.toggle("on", x === b));
    $$(".tab").forEach(t => (t.hidden = t.id !== "tab-" + b.dataset.tab));
  });
  $("#makeBtn").onclick = () => generate(false);
}

function stamp() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

let lastPdfUrl = null;
async function generate(test) {
  const btn = $("#makeBtn");
  if (btn.disabled) return;
  btn.disabled = true;
  btn.textContent = test ? "🧪 Making a test sheet…" : "🎅 The elves are on it…";
  try {
    const settings = test ? { ...S, print_outlines: true } : S;
    if (!test && S.mode !== "return" && !(D?.people || []).some(isIncluded)) throw new Error("Nobody's on the list yet! Pick some people first.");
    const r = await buildPdf(settings, D, fonts);
    if (!r.count && !test) throw new Error("Nobody's on the list yet! Pick some people first.");
    const kind = S.mode === "return" ? "ReturnAddress" : "ChristmasLabels";
    const name = `${test ? "TestSheet" : kind}_${stamp()}.pdf`;
    if (lastPdfUrl) setTimeout(URL.revokeObjectURL, 60000, lastPdfUrl);
    lastPdfUrl = URL.createObjectURL(new Blob([r.bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = lastPdfUrl; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    if (!test) { confetti(160); jingle(5); }
    const what = test ? "🧪 Test sheet" : `🎉 ${r.count} label${r.count > 1 ? "s" : ""}`;
    toast(`${what} on ${r.pages} sheet${r.pages > 1 ? "s" : ""}, saved to Downloads. <a href="${lastPdfUrl}" target="_blank" rel="noopener">Open it to print</a> at 100%.`, false, 9000);
  } catch (e) { toast(esc(e.message), true); }
  btn.disabled = false;
  btn.textContent = "🎅 Make My Labels!";
}

// ------------------------------------------------------------------------ preview
function setupPreview() {
  $("#prevPage").onclick = () => { if (page > 0) { page--; refreshPreview(); } };
  $("#nextPage").onclick = () => { if (page < pages - 1) { page++; refreshPreview(); } };
  const zoom = $("#zoom");
  zoom.value = S.zoom || 100;
  // fit the sheet to the desk, then apply the zoom slider on top
  const applyZoom = () => {
    const desk = $("#desk"), ratio = LABEL ? LABEL.page[0] / LABEL.page[1] : 8.5 / 11;
    const fit = Math.min(desk.clientWidth - 70, (desk.clientHeight - 60) * ratio);
    $("#preview").style.width = Math.max(200, fit * zoom.value / 100) + "px";
  };
  window.applyZoom = applyZoom;
  addEventListener("resize", applyZoom);
  zoom.oninput = () => { applyZoom(); set({ zoom: +zoom.value }, { preview: false }); };
  applyZoom();
  // magnifier lens
  const img = $("#preview"), lens = $("#lens"), wrap = $("#paperWrap");
  img.onmousemove = e => {
    if (!$("#lensToggle").checked || !img.src) return (lens.hidden = true);
    const r = img.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top, Z = 2.6;
    lens.hidden = false;
    lens.style.left = (e.clientX - wr.left - 115) + "px";
    lens.style.top = (e.clientY - wr.top - 115) + "px";
    lens.style.backgroundImage = `url(${img.src})`;
    lens.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
    lens.style.backgroundPosition = `${-(x * Z - 115)}px ${-(y * Z - 115)}px`;
  };
  img.onmouseleave = () => (lens.hidden = true);
  document.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea, select")) return;
    if (e.key === "ArrowRight") $("#nextPage").click();
    if (e.key === "ArrowLeft") $("#prevPage").click();
  });
}

const sheetCanvas = document.createElement("canvas");
let previewUrl = null;
const refreshPreview = debounce(async () => {
  const seq = ++previewSeq;
  $("#busy").hidden = false;
  try {
    const settings = hoverState ? { ...S, ...hoverState } : S;
    await fonts.loadAll([settings.name_font, settings.addr_font]);
    if (seq !== previewSeq) return;
    const r = paintSheet(sheetCanvas, settings, D, page, fonts, 150);
    const blob = await new Promise(res => sheetCanvas.toBlob(res, "image/png"));
    if (seq !== previewSeq) return;
    const url = URL.createObjectURL(blob);
    $("#preview").src = url;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = url;
    page = r.page; pages = r.pages;
    $("#pageInfo").textContent = `Sheet ${page + 1} of ${pages}`;
    $("#prevPage").disabled = page === 0;
    $("#nextPage").disabled = page >= pages - 1;
    const L = r.label;
    $("#stockName").textContent = `${L.supplier} ${L.name}`;
    const changed = !LABEL || LABEL.cols !== L.cols || LABEL.rows !== L.rows || LABEL.shape !== L.shape || LABEL.w !== L.w || LABEL.page[0] !== L.page[0];
    LABEL = L;
    if (changed) { renderStartGrid(); applyZoom(); }
    LAST = r;
    syncSummary();
  } catch (e) { console.error(e); toast(esc(e.message), true); }
  if (seq === previewSeq) $("#busy").hidden = true;
}, 120);
let LAST = null;

function syncSummary() {
  const el = $("#summary");
  if (!LAST) return;
  const n = LAST.count;
  if (S.mode === "return") el.textContent = `${n} return-address labels · ${LAST.pages} sheet${LAST.pages > 1 ? "s" : ""}`;
  else el.innerHTML = n ? `<b>${n}</b> label${n > 1 ? "s" : ""} · <b>${LAST.pages}</b> sheet${LAST.pages > 1 ? "s" : ""} of ${LAST.per_sheet}` : "Pick some people from the nice list 👈";
}

// ------------------------------------------------------------------------ install & offline
function setupInstall() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  let prompt = null;
  const btn = $("#installBtn");
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt = e; btn.hidden = false; });
  btn.onclick = async () => {
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice.catch(() => {});
    prompt = null; btn.hidden = true;
  };
  addEventListener("appinstalled", () => { btn.hidden = true; toast("🎄 Added! The icon opens this page in its own window, even offline. To remove it, open it, click ⋯ at the top, then Uninstall.", false, 9000); });
}

// ------------------------------------------------------------------------ fun stuff
const ELF_LINES = [
  "Elves standing by…", "🧝 Pip is sharpening the crayons.", "🦌 Rudolph approves of this layout.",
  "🍪 Cookie break in 5… 4… 3…", "📮 The mail carrier is going to LOVE these.", "❄️ Frosty says: use the snowflakes.",
  "🎁 Hover over the sheet to zoom in!", "🎲 Try “Surprise me” in the Flair tab.", "✒️ Hover a font to try it on before you pick it.",
  "🏷️ Half-used sheet? Click the first empty label in the Labels tab.", "😈 The naughty list is just the people you unchecked. Probably.",
  "🔒 Your list never leaves this device. The elves are sworn to secrecy.",
];
function elfChatter() {
  let i = 0;
  setInterval(() => { i = (i + 1) % ELF_LINES.length; const e = $("#elf"); e.style.opacity = 0; setTimeout(() => { e.textContent = ELF_LINES[i]; e.style.opacity = .8; }, 300); }, 9000);
}

// snowfall
(function snow() {
  const c = $("#snow"), x = c.getContext("2d");
  let W, H, flakes = [];
  const size = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  size(); addEventListener("resize", size);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (let i = 0; i < 140; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2.6 + .6, s: Math.random() * .7 + .3, d: Math.random() * 6.28 });
  (function tick() {
    x.clearRect(0, 0, W, H);
    if (S.snow !== false && !reduce) {
      x.fillStyle = "rgba(255,255,255,.75)";
      for (const f of flakes) {
        f.y += f.s; f.d += .01; f.x += Math.sin(f.d) * .4;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.28); x.fill();
      }
    }
    requestAnimationFrame(tick);
  })();
})();

// confetti (red/green/gold/white)
function confetti(n = 120) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = $("#confetti"), x = c.getContext("2d");
  c.width = innerWidth; c.height = innerHeight;
  const cols = ["#c0392b", "#2f7d4f", "#d4a72c", "#ffffff", "#e57373"];
  const ps = Array.from({ length: n }, () => ({
    x: innerWidth - 220 + (Math.random() - .5) * 200, y: innerHeight - 80, vx: (Math.random() - .7) * 14, vy: -Math.random() * 18 - 6,
    r: Math.random() * 6 + 3, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6.28, va: (Math.random() - .5) * .3,
    star: Math.random() < .25,
  }));
  let t = 0;
  (function tick() {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c;
      if (p.star) { x.font = `${p.r * 3}px serif`; x.fillText("✦", 0, 0); } else x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      x.restore();
    }
    if (++t < 160) requestAnimationFrame(tick); else x.clearRect(0, 0, c.width, c.height);
  })();
}

// sleigh-bell jingles via WebAudio (no sound files needed)
let AC = null;
function bell(at, freq, vol = .12) {
  try { AC = AC || new AudioContext(); } catch { return; }
  const t = AC.currentTime + at;
  for (const [mult, v] of [[1, 1], [2.76, .5], [5.4, .25], [8.9, .12]]) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = "sine"; o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + .005);
    g.gain.exponentialRampToValueAtTime(.0001, t + .5 / Math.sqrt(mult));
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .6);
  }
}
function jingle(n = 4) {
  if (!S.sound) return;
  // "Jingle bells, jingle bells" rhythm-ish
  const notes = [659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659];
  const times = [0, .18, .36, .6, .78, .96, 1.2, 1.38, 1.56, 1.74, 1.92];
  for (let i = 0; i < Math.min(n * 3, notes.length); i++) bell(times[i], notes[i]);
}
function ding() { if (S.sound) bell(0, 1318, .06); }

function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

boot().catch(e => { console.error(e); toast("Couldn't start: " + esc(e.message), true, 20000); });
