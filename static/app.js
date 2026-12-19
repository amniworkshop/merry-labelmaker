/* Merry Labelmaker — front end */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

let S = {};            // settings
let D = null;          // loaded sheet data
let CAT = {};          // label catalog by supplier
let FONTS = [];
let THEMES = {}, ICONS = {}, DECOR = {};
let page = 0, pages = 1;
let previewSeq = 0;

const api = async (path, body, method) => {
  const opt = body instanceof FormData ? { method: "POST", body }
    : body !== undefined ? { method: method || "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : {};
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
};

const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, err = false, ms = 4200) {
  const t = $("#toast");
  t.innerHTML = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}

// ------------------------------------------------------------------------ settings
const saveSettings = debounce(() => api("/api/settings", S).catch(() => {}), 500);
function set(patch, { preview = true, thumbs = false } = {}) {
  Object.assign(S, patch);
  saveSettings();
  if (preview) refreshPreview();
  if (thumbs) refreshThumbs();
  syncSummary();
}

// ------------------------------------------------------------------------ boot
async function boot() {
  const st = await api("/api/state");
  S = st.settings; CAT = st.labels; FONTS = st.fonts; THEMES = st.themes; ICONS = st.icons; DECOR = st.decor;
  D = st.data;
  setupHeader();
  setupList();
  setupStock();
  setupStyle();
  setupFlair();
  setupPrint();
  setupPreview();
  applyMode();
  if (D) onData(D, true);
  renderStartGrid();
  refreshPreview();
  refreshThumbs();
  setInterval(() => api("/api/ping", {}).catch(() => {}), 5000);
  api("/api/ping", {});
  elfChatter();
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
  $("#returnCount").oninput = e => set({ return_count: +e.target.value || 0 });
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
  fi.onchange = () => fi.files[0] && upload(fi.files[0]);
  ["dragenter", "dragover"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === "drop" || e.target === drop) drop.classList.remove("over"); }));
  document.addEventListener("drop", e => { const f = e.dataTransfer.files[0]; if (f) upload(f); });

  $("#filterColumn").onchange = e => { set({ filter_column: e.target.value, filter_mode: e.target.value ? "flagged" : "all" }); renderPeople(); };
  $("#nameColumn").onchange = e => { set({ name_column: e.target.value }); renderPeople(); };
  $("#sort").value = S.sort || "sheet";
  $("#sort").onchange = e => set({ sort: e.target.value });
  $("#search").oninput = renderPeople;
  $("#selAll").onclick = () => bulk(true);
  $("#selNone").onclick = () => bulk(false);
  $("#selReset").onclick = () => { set({ overrides: {} }); renderPeople(); toast("Back to whatever the sheet says ✔"); };
  $("#sampleBtn").onclick = loadSample;
}

async function loadSample() {
  try {
    const r = await api("/api/sample", {});
    onData(r.data);
    toast(`📜 Loaded <b>${r.data.people.length}</b> sample names. These are pretend people.`);
    jingle(3);
  } catch (e) { toast(esc(e.message), true); }
}

async function upload(file) {
  const fd = new FormData(); fd.append("file", file);
  try {
    const r = await api("/api/upload", fd);
    onData(r.data);
    toast(`📜 Loaded <b>${r.data.people.length}</b> people from ${esc(file.name)}`);
    jingle(3);
  } catch (e) { toast(esc(e.message), true); }
}

let fetchTimer = null;
async function fetchSheet() {
  const url = $("#sheetUrl").value.trim();
  if (!url) return toast("Paste your Google Sheet link first (copy it from the browser address bar).", true);
  S.sheet_url = url;
  try {
    const r = await api("/api/fetch_sheet", { url });
    if (r.status === "done") { onData(r.data); toast(`📜 Fetched <b>${r.data.people.length}</b> people!`); jingle(3); return; }
    $("#fetchModal").hidden = false;
    const poll = async () => {
      const s = await api("/api/fetch_status").catch(() => ({ status: "error", error: "Lost contact with the workshop" }));
      if (s.status === "waiting") { fetchTimer = setTimeout(poll, 1000); return; }
      $("#fetchModal").hidden = true;
      if (s.status === "done") { onData(s.data); toast(`📜 Fetched <b>${s.data.people.length}</b> people fresh from Google Sheets!`); jingle(3); confetti(60); }
      else if (s.status === "timeout") toast("Didn't see a download show up. You can also do File → Download → CSV in Sheets and drop it here.", true, 8000);
      else if (s.status !== "idle") toast(esc(s.error || "Something went wrong fetching the sheet"), true);
    };
    poll();
  } catch (e) { toast(esc(e.message), true); }
}
$("#cancelFetch").onclick = () => { clearTimeout(fetchTimer); $("#fetchModal").hidden = true; api("/api/cancel_fetch", {}); };

function onData(data, initial = false) {
  D = data;
  $("#sourceInfo").innerHTML = data.source ? `✅ <b>${data.people.filter(p => p.has_address).length}</b> addresses · from ${esc(data.source.file)} · ${esc(data.source.when)}` : "";
  // filter column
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

function truthy(v) {
  v = (v || "").trim().toLowerCase();
  if (["", "0", "no", "n", "false", "f", "-", "x-"].includes(v)) return false;
  const n = parseFloat(v.replace("$", ""));
  return isNaN(n) ? true : n > 0;
}
function isIncluded(p) {
  if (!p.has_address) return false;
  const o = (S.overrides || {})[p.key];
  if (o !== undefined) return o;
  return S.filter_column && S.filter_mode === "flagged" ? truthy(p.fields[S.filter_column]) : true;
}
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
      row.title = p.has_address ? "Click to toggle · ✏️ to change how the name prints" : "No street address in the sheet — add one to include them";
      const edited = (S.name_edits || {})[p.key] ? ` <span class="edited">✏️ custom</span>` : "";
      row.innerHTML = `<div class="tick"></div><div class="who"><div class="nm">${esc(displayName(p))}${edited}</div><div class="loc">${esc(where(p))}</div></div>` +
        (p.has_address ? `<button class="edit" title="Change how this name prints">✏️</button>` : "");
      row.onclick = e => {
        if (!p.has_address) return;
        if (e.target.classList.contains("edit")) return editName(p);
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
  const included = D.people.filter(isIncluded).length;
  const withAddr = D.people.filter(p => p.has_address).length;
  $("#niceCount").textContent = included;
  $("#naughtyCount").textContent = withAddr - included;
  const missing = D.people.filter(p => !p.has_address && (S.filter_column ? truthy(p.fields[S.filter_column]) : true));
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

function editName(p) {
  const cur = displayName(p);
  const row = $$(".person").find(r => r.querySelector(".nm")?.textContent.startsWith(cur));
  const nm = row?.querySelector(".nm");
  if (!nm) return;
  const inp = document.createElement("input");
  inp.value = cur;
  nm.replaceWith(inp);
  inp.focus(); inp.select();
  inp.onclick = e => e.stopPropagation();
  const done = (save) => {
    const edits = { ...(S.name_edits || {}) };
    const v = inp.value.trim();
    if (save) {
      if (!v || v === (p.fields[S.name_column] || "")) delete edits[p.key]; else edits[p.key] = v;
      set({ name_edits: edits });
    }
    renderPeople();
  };
  inp.onkeydown = e => { if (e.key === "Enter") done(true); if (e.key === "Escape") done(false); };
  inp.onblur = () => done(true);
}

// ------------------------------------------------------------------------ label stock
function allLabels() { return Object.entries(CAT).flatMap(([sup, ls]) => ls.map(l => ({ ...l, supplier: sup }))); }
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
  // custom fields
  $$("#customBox [data-c]").forEach(inp => {
    inp.value = S.custom?.[inp.dataset.c] ?? "";
    inp.oninput = () => {
      const c = { ...(S.custom || {}) };
      c[inp.dataset.c] = inp.type === "number" ? (inp.value === "" ? "" : +inp.value) : inp.value;
      set({ custom: c, start_pos: 0 });
    };
  });
  $("#copies").value = S.copies || 1;
  $("#copies").oninput = e => set({ copies: Math.max(1, +e.target.value || 1) });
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
  const cell = Math.min(maxW / cols / Math.max(w / h, .5) , maxH / rows);
  const cw = Math.max(8, Math.min(60, cell * (w / h))), ch = Math.max(5, Math.min(40, cell));
  g.style.gridTemplateColumns = `repeat(${cols}, ${cw}px)`;
  const total = cols * rows, sp = Math.min(S.start_pos || 0, total - 1);
  let html = "";
  for (let i = 0; i < total; i++) html += `<div data-i="${i}" class="${i < sp ? "used" : i === sp ? "first" : ""} ${shape === "circle" ? "circle" : ""}" style="height:${ch}px" title="Start at label ${i + 1}"></div>`;
  g.innerHTML = html;
  $$("div", g).forEach(d => d.onclick = () => { set({ start_pos: +d.dataset.i }); renderStartGrid(); });
  $("#startInfo").textContent = sp ? `Skipping ${sp} used label${sp > 1 ? "s" : ""} — starting at #${sp + 1}` : "Starting at the top-left label";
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
  fontPicker($("#nameFontPick"), "name_font", "The Kringle Family");
  fontPicker($("#addrFontPick"), "addr_font", "123 Candy Cane Ln");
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

// lazy font loading
const loadedFonts = new Set();
function fontFamily(key) {
  const fam = "f_" + key.replace(/[^a-z0-9]/gi, "");
  if (!loadedFonts.has(key)) {
    loadedFonts.add(key);
    const ff = new FontFace(fam, `url(/font/${encodeURIComponent(key)})`);
    ff.load().then(f => document.fonts.add(f)).catch(() => {});
  }
  return `"${fam}", "UI"`;
}
const fontObserver = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { e.target.style.fontFamily = fontFamily(e.target.dataset.key); fontObserver.unobserve(e.target); }
}, { rootMargin: "100px" });

function fontPicker(root, key, sample) {
  const cats = ["All", ...new Set(FONTS.map(f => f.category))];
  let cat = "All";
  root.innerHTML = `<button class="current"><span></span><small>change ▾</small></button>
    <div class="dropdown" hidden><input placeholder="Search fonts…"><div class="cats">${cats.map(c => `<button data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div><div class="list"></div></div>`;
  const cur = $(".current span", root), dd = $(".dropdown", root), list = $(".list", root), q = $("input", dd);
  const showCur = () => {
    const f = FONTS.find(f => f.key === S[key]) || FONTS[0];
    cur.textContent = f ? f.name : "Helvetica";
    cur.style.fontFamily = f ? fontFamily(f.key) : "";
  };
  const fill = () => {
    const s = q.value.trim().toLowerCase();
    $$(".cats button", dd).forEach(b => b.classList.toggle("on", b.dataset.c === cat));
    let html = "", last = "";
    for (const f of FONTS) {
      if (cat !== "All" && f.category !== cat) continue;
      if (s && !f.name.toLowerCase().includes(s)) continue;
      if (f.category !== last) { html += `<div class="grp">${esc(f.category)}</div>`; last = f.category; }
      html += `<div class="opt ${f.key === S[key] ? "on" : ""}" data-key="${esc(f.key)}"><span data-key="${esc(f.key)}">${esc(sample)}</span><small>${esc(f.name)}</small></div>`;
    }
    list.innerHTML = html || `<div class="hint" style="padding:10px">No fonts match.</div>`;
    $$(".opt span", list).forEach(sp => fontObserver.observe(sp));
    $$(".opt", list).forEach(o => {
      o.onclick = () => { set({ [key]: o.dataset.key }, { thumbs: true }); showCur(); dd.hidden = true; };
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
  $$(".cats button", dd).forEach(b => b.onclick = () => { cat = b.dataset.c; fill(); });
  document.addEventListener("click", () => { if (!dd.hidden) { dd.hidden = true; hoverPreview(key, null); } });
  showCur();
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
  ig.innerHTML = [["none", "Nothing"], ...Object.entries(ICONS)].map(([k, n]) => `<button class="tile" data-k="${k}"><img alt=""><div>${esc(n)}</div></button>`).join("");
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
const refreshThumbs = debounce(async (only) => {
  for (const [kind, gal] of [["theme", "#themeGallery"], ["icon", "#iconGallery"], ["decor", "#decorGallery"]]) {
    if (only && only !== kind) continue;
    try {
      const imgs = await api("/api/thumbs", { kind, settings: S });
      $$(gal + " .tile").forEach(b => { if (imgs[b.dataset.k]) $("img", b).src = imgs[b.dataset.k]; });
    } catch (e) { /* ignore */ }
  }
}, 400);

// ------------------------------------------------------------------------ print tab
function setupPrint() {
  bindRange("#nudgeX", "nudge_x", "#nxVal", v => (+v >= 0 ? "+" : "") + (+v).toFixed(2) + "\"");
  bindRange("#nudgeY", "nudge_y", "#nyVal", v => (+v >= 0 ? "+" : "") + (+v).toFixed(2) + "\"");
  bindCheck("#printOutlines", "print_outlines");
  $("#nudgeReset").onclick = () => { set({ nudge_x: 0, nudge_y: 0 }); $("#nudgeX").value = 0; $("#nudgeY").value = 0; $("#nxVal").textContent = "+0.00\""; $("#nyVal").textContent = "+0.00\""; };
  $("#testBtn").onclick = () => generate(true);
  $("#openFolder").onclick = () => api("/api/open_folder", {});
  $$(".tabs button").forEach(b => b.onclick = () => {
    $$(".tabs button").forEach(x => x.classList.toggle("on", x === b));
    $$(".tab").forEach(t => (t.hidden = t.id !== "tab-" + b.dataset.tab));
  });
  $("#makeBtn").onclick = () => generate(false);
}

async function generate(test) {
  const btn = $("#makeBtn");
  btn.disabled = true;
  const msg = test ? "🧪 Printing a test sheet…" : "🎅 The elves are on it…";
  btn.textContent = msg;
  try {
    const settings = test ? { ...S, print_outlines: true } : S;
    const r = await api("/api/generate", { settings, open: true });
    if (!test) { confetti(160); jingle(5); }
    toast(`${test ? "🧪 Test sheet" : "🎉 " + r.count + " labels"} on ${r.pages} sheet${r.pages > 1 ? "s" : ""} — opening the PDF! <a id="of">Show folder</a>`, false, 7000);
    $("#of")?.addEventListener("click", () => api("/api/open_folder", {}));
  } catch (e) { toast(esc(e.message), true); }
  btn.disabled = false;
  btn.textContent = "🎅 Make My Labels!";
}

// ------------------------------------------------------------------------ preview
function setupPreview() {
  $("#prevPage").onclick = () => { if (page > 0) { page--; refreshPreview(true); } };
  $("#nextPage").onclick = () => { if (page < pages - 1) { page++; refreshPreview(true); } };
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
  zoom.oninput = () => { applyZoom(); S.zoom = +zoom.value; saveSettings(); };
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

const refreshPreview = debounce(async () => {
  const seq = ++previewSeq;
  $("#busy").hidden = false;
  try {
    const settings = hoverState ? { ...S, ...hoverState } : S;
    const r = await api("/api/preview", { settings, page, dpi: 150 });
    if (seq !== previewSeq) return;
    $("#preview").src = r.image;
    page = r.page; pages = r.pages;
    $("#pageInfo").textContent = `Sheet ${page + 1} of ${pages}`;
    $("#prevPage").disabled = page === 0;
    $("#nextPage").disabled = page >= pages - 1;
    $("#stockName").textContent = `${r.label.supplier === "Custom" ? "Custom" : r.label.supplier} ${r.label.name}`;
    const changed = !LABEL || LABEL.cols !== r.label.cols || LABEL.rows !== r.label.rows || LABEL.shape !== r.label.shape || LABEL.w !== r.label.w;
    LABEL = r.label;
    if (changed) { renderStartGrid(); window.applyZoom && applyZoom(); }
    LAST = r;
    syncSummary();
  } catch (e) { toast(esc(e.message), true); }
  if (seq === previewSeq) $("#busy").hidden = true;
}, 220);
let LAST = null;

function syncSummary() {
  const el = $("#summary");
  if (!LAST) return;
  const n = LAST.count;
  if (S.mode === "return") el.textContent = `${n} return-address labels · ${LAST.pages} sheet${LAST.pages > 1 ? "s" : ""}`;
  else el.innerHTML = n ? `<b>${n}</b> label${n > 1 ? "s" : ""} · <b>${LAST.pages}</b> sheet${LAST.pages > 1 ? "s" : ""} of ${LAST.per_sheet}` : "Pick some people from the nice list 👈";
}

// ------------------------------------------------------------------------ fun stuff
const ELF_LINES = [
  "Elves standing by…", "🧝 Pip is sharpening the crayons.", "🦌 Rudolph approves of this layout.",
  "🍪 Cookie break in 5… 4… 3…", "📮 The mail carrier is going to LOVE these.", "❄️ Frosty says: use the snowflakes.",
  "🎁 Hover over the sheet to zoom in!", "🎲 Try “Surprise me” in the Flair tab.", "✒️ Hover a font to try it on before you pick it.",
  "🏷️ Half-used sheet? Click the first empty label in the Labels tab.", "😈 The naughty list is just the people you unchecked. Probably.",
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
  for (let i = 0; i < 140; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2.6 + .6, s: Math.random() * .7 + .3, d: Math.random() * 6.28 });
  (function tick() {
    x.clearRect(0, 0, W, H);
    if (S.snow !== false) {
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
function bell(when, freq, vol = .12) {
  AC = AC || new AudioContext();
  const t = AC.currentTime + when;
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

boot().catch(e => toast("Couldn't start: " + esc(e.message), true, 20000));
