// Turns the loaded list + settings into labels, previews and PDFs.
// Ported from the request handlers in app/server.py.
import { addressLines, personKey, truthy } from "./sheet.js";
import { getLabel, DEFAULT_ID } from "./labels.js";
import { CanvasSurface, PdfSurface, H } from "./surface.js";
import { drawSheet, drawLabel, shapePath, pageCount, layoutSlots, PT } from "./render.js";

export const DEFAULTS = {
  sheet_url: "",
  label_id: DEFAULT_ID,
  custom: { page: "letter", cols: 3, rows: 10, w: 2.625, h: 1.0, gap_x: 0.125, gap_y: 0.0, shape: "round" },
  theme: "classic",
  name_font: "b:MountainsofChristmas",
  addr_font: "b:Quicksand",
  name_ratio: 1.35,
  max_size: 16,
  line_spacing: 1.15,
  align: "center",
  name_in_color: true,
  icon: "holly",
  icon_pos: "left",
  icon_scale: 1.0,
  surprise: false,
  decor: "none",
  background_tint: false,
  tagline: "",
  uppercase: false,
  start_pos: 0,
  copies: 1,
  nudge_x: 0.0,
  nudge_y: 0.0,
  print_outlines: false,
  name_column: "",
  filter_column: null, // null = guess (e.g. a "Christmas Card" column)
  filter_mode: "flagged",
  sort: "sheet",
  overrides: {},   // person key -> true/false (manual include / exclude)
  name_edits: {},  // person key -> custom printed name
  mode: "recipients", // or "return"
  return_address: "The Elf Family\n1 Candy Cane Lane\nNorth Pole, AK 99705",
  return_count: 0, // 0 = fill the page(s)
  sound: true,
  snow: true,
  zoom: 100,
};

export const currentLabel = S => getLabel(S.label_id, S.custom);

export function isIncluded(p, S) {
  if (!p.has_address) return false;
  const o = (S.overrides || {})[p.key];
  if (o !== undefined) return o;
  return S.filter_column && S.filter_mode === "flagged" ? truthy(p.fields[S.filter_column]) : true;
}

export function lastName(n) {
  n = n.trim().replace(/^(the|mr\.?|mrs\.?|ms\.?|dr\.?|miss)\s+/i, "").replace(/\s+(family|household|crew|clan)$/i, "");
  const parts = n.split(/\s+/).filter(Boolean);
  return (parts.length ? parts[parts.length - 1] : n).toLowerCase();
}

/** Add each person's stable key (used for overrides and name edits). */
export function withKeys(data) {
  if (!data) return data;
  return { ...data, people: data.people.map(p => ({ ...p, key: personKey(p, data) })) };
}

/** The labels to print, as [name, lines] pairs. */
export function makeItems(S, D) {
  if (S.mode === "return") {
    const lines = (S.return_address || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const name = lines[0] || "";
    let rest = lines.slice(1);
    if (S.uppercase) rest = rest.map(l => l.toUpperCase());
    const L = currentLabel(S), per = L.cols * L.rows;
    const n = Math.trunc(+S.return_count || 0) || Math.max(per - Math.trunc(+S.start_pos || 0), 1);
    return Array(Math.min(n, 2000)).fill([name, rest]);
  }
  if (!D) return [];
  const nameCol = S.name_column || D.name_columns[0];
  const items = [];
  for (const p of D.people) {
    if (!isIncluded(p, S)) continue;
    const [name0, lines] = addressLines(p, D.mapping, nameCol, S.uppercase);
    const name = (S.name_edits || {})[p.key] || name0;
    items.push({ name, lines, zip: p.fields[D.mapping.zip || ""] || "" });
  }
  if (S.sort === "name") items.sort((a, b) => (lastName(a.name) < lastName(b.name) ? -1 : lastName(a.name) > lastName(b.name) ? 1 : 0));
  else if (S.sort === "zip") items.sort((a, b) => (a.zip < b.zip ? -1 : a.zip > b.zip ? 1 : 0));
  const copies = Math.max(1, Math.min(Math.trunc(+S.copies || 1), 20));
  const out = [];
  for (const i of items) for (let k = 0; k < copies; k++) out.push([i.name, i.lines]);
  return out;
}

export function sheetInfo(S, D) {
  const L = currentLabel(S), items = makeItems(S, D);
  return { L, items, pages: pageCount(items.length, L, S), per: L.cols * L.rows };
}

/** Paint one sheet onto a canvas for the preview. */
export function paintSheet(canvas, S, D, page, fonts, dpi = 150) {
  const { L, items, pages, per } = sheetInfo(S, D);
  page = Math.max(0, Math.min(page, pages - 1));
  const { pw, ph } = layoutSlots(L, S);
  const scale = dpi / PT;
  canvas.width = Math.round(pw * scale);
  canvas.height = Math.round(ph * scale);
  const c = new CanvasSurface(canvas.getContext("2d"), ph, scale, fonts.cssFamily);
  drawSheet(c, items, L, S, page, fonts.get, true);
  return { page, pages, count: items.length, per_sheet: per, label: L };
}

/** A little single-label picture for the style galleries. */
export function paintThumb(canvas, item, S, fonts, dpi = 72, L = { w: 2.625, h: 1.0, shape: "round" }) {
  const w = L.w * PT, h = L.h * PT, scale = dpi / PT * (globalThis.devicePixelRatio || 1);
  canvas.width = Math.round((w + 8) * scale);
  canvas.height = Math.round((h + 8) * scale);
  const c = new CanvasSurface(canvas.getContext("2d"), h + 8, scale, fonts.cssFamily);
  drawLabel(c, 4, 4, w, h, L.shape, item, S, 0, fonts.get, true);
  c.setStrokeColor(H("#D8D0C2"));
  c.setLineWidth(0.6);
  c.drawPath(shapePath(c, 4, 4, w, h, L.shape), 1, 0);
}

/** Build the printable PDF. Returns {bytes, pages, count}. */
export async function buildPdf(S, D, fonts) {
  const { L, items, pages } = sheetInfo(S, D);
  await fonts.loadAll([S.name_font, S.addr_font]);
  const { pw, ph } = layoutSlots(L, S);
  const pdf = new PdfSurface({ title: "Christmas Labels", author: "Merry Labelmaker" });
  for (let pg = 0; pg < pages; pg++) {
    pdf.addPage(pw, ph);
    drawSheet(pdf, items, L, S, pg, fonts.get, false);
  }
  return { bytes: await pdf.save(), pages, count: items.length };
}
