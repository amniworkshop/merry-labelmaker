// Catalog of label sheet layouts (ported from app/labels.py).
//
// All measurements are in inches (A4 stock is converted from mm). Each entry:
//   page      - [width, height] of the sheet
//   cols/rows - grid
//   w/h       - size of one label
//   left/top  - offset of the first label from the sheet's top-left corner
//   hp/vp     - horizontal / vertical pitch (label size + gap)
//   shape     - "rect", "round" (rounded rect) or "circle"
//
// Most "generic" brands sell exact copies of an Avery layout, so they are listed
// as "compatible with" that layout. If a sheet prints slightly off, use the
// Printer Nudge controls.

export const LETTER = [8.5, 11.0];
export const A4 = [210 / 25.4, 297 / 25.4];
const MM = 1 / 25.4;

function centered(page, cols, rows, w, h, gapX, gapY) {
  return [(page[0] - (cols * w + (cols - 1) * gapX)) / 2, (page[1] - (rows * h + (rows - 1) * gapY)) / 2];
}

function L(id, supplier, name, { cols, rows, w, h, left = null, top = null, hp = null, vp = null,
  shape = "round", page = LETTER, gap_x = 0, gap_y = 0, note = "", kind = "address" }) {
  if (left == null || top == null) {
    const [cl, ct] = centered(page, cols, rows, w, h, gap_x, gap_y);
    if (left == null) left = cl;
    if (top == null) top = ct;
  }
  return {
    id, supplier, name, cols, rows, w, h, left, top,
    hp: hp ?? w + gap_x, vp: vp ?? h + gap_y,
    shape, page: [...page], note, kind,
  };
}

const B = {
  up30: { cols: 3, rows: 10, w: 2.625, h: 1.0, left: 0.1875, top: 0.5, hp: 2.75, vp: 1.0 },
  up20: { cols: 2, rows: 10, w: 4.0, h: 1.0, left: 0.15625, top: 0.5, hp: 4.1875, vp: 1.0 },
  up14: { cols: 2, rows: 7, w: 4.0, h: 4 / 3, left: 0.15625, top: 0.8333, hp: 4.1875, vp: 4 / 3 },
  up10: { cols: 2, rows: 5, w: 4.0, h: 2.0, left: 0.15625, top: 0.5, hp: 4.1875, vp: 2.0 },
  up6: { cols: 2, rows: 3, w: 4.0, h: 10 / 3, left: 0.15625, top: 0.5, hp: 4.1875, vp: 10 / 3 },
  up80: { cols: 4, rows: 20, w: 1.75, h: 0.5, left: 0.28125, top: 0.5, hp: 2.0625, vp: 0.5 },
  up60: { cols: 4, rows: 15, w: 1.75, h: 2 / 3, left: 0.28125, top: 0.5, hp: 2.0625, vp: 2 / 3 },
  up4: { cols: 2, rows: 2, w: 3.5, h: 5.0, left: 0.5, top: 0.5, hp: 4.0, vp: 5.0 },
  up2: { cols: 1, rows: 2, w: 8.5, h: 5.5, left: 0.0, top: 0.0, hp: 8.5, vp: 5.5, shape: "rect" },
  up1: { cols: 1, rows: 1, w: 8.5, h: 11.0, left: 0.0, top: 0.0, hp: 8.5, vp: 11.0, shape: "rect" },
  round2: { cols: 3, rows: 4, w: 2.0, h: 2.0, left: 0.75, top: 0.75, hp: 2.5, vp: 2.5, shape: "circle" },
  round25: { cols: 3, rows: 4, w: 2.5, h: 2.5, left: 0.3125, top: 0.5, hp: 2.75, vp: 2.5625, shape: "circle" },
  round1667: { cols: 4, rows: 6, w: 1.667, h: 1.667, left: 0.625, top: 0.5, hp: 1.9583, vp: 1.75, shape: "circle" },
  round3: { cols: 2, rows: 3, w: 3.0, h: 3.0, left: 1.0, top: 0.75, hp: 3.5, vp: 3.5, shape: "circle" },
  sq2: { cols: 3, rows: 4, w: 2.0, h: 2.0, left: 0.75, top: 0.75, hp: 2.5, vp: 2.5 },
  sq15: { cols: 4, rows: 6, w: 1.5, h: 1.5, left: 0.8125, top: 0.8125, hp: 1.75, vp: 1.625 },
  oval: { cols: 2, rows: 4, w: 3.75, h: 2.25, left: 0.4375, top: 0.75, hp: 3.875, vp: 2.4375, shape: "circle" },
};

function family(base, entries) {
  return entries.map(([supplier, ident, name, note]) =>
    L(`${supplier}-${ident}`.toLowerCase().replace(/ /g, ""), supplier, name, { ...base, note }));
}

export const LABELS = [
  // 30 per sheet, 1" x 2-5/8" (THE classic address label)
  ...family(B.up30, [
    ["Avery", "5160", "5160 · Easy Peel Address 1\" x 2-5/8\" (30/sheet)", "Most popular address label"],
    ["Avery", "8160", "8160 · Inkjet Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5260", "5260 · White Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5520", "5520 · Weatherproof 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5630", "5630 · Clear Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5660", "5660 · Matte Clear 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "8660", "8660 · Inkjet Clear 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "18160", "18160 · Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "18660", "18660 · Clear Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "48160", "48160 · Recycled Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5960", "5960 · Bright White Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["Avery", "5136", "5136 · Brown Kraft Address 1\" x 2-5/8\" (30/sheet)", ""],
    ["OnlineLabels", "OL875", "OL875 · 2.625\" x 1\" (30/sheet)", "Same as Avery 5160"],
    ["WorldLabel", "WL-875", "WL-875 · 2.625\" x 1\" (30/sheet)", "Same as Avery 5160"],
    ["Sheetlabels.com", "SL-5160", "2.625\" x 1\" Avery 5160 compatible (30/sheet)", ""],
    ["Staples", "5160c", "Address Labels 1\" x 2-5/8\" (30/sheet)", "Staples brand — Avery 5160 compatible"],
    ["Office Depot", "5160c", "Address Labels 1\" x 2-5/8\" (30/sheet)", "Office Depot brand — Avery 5160 compatible"],
    ["Amazon Basics", "5160c", "Address Labels 1\" x 2-5/8\" (30/sheet)", "Avery 5160 compatible"],
    ["Uline", "5160c", "Laser Labels 2-5/8\" x 1\" (30/sheet)", "Avery 5160 compatible"],
    ["Maco", "ML-3000", "ML-3000 · 1\" x 2-5/8\" (30/sheet)", "Avery 5160 compatible"],
    ["Neato", "5160c", "Address Labels 1\" x 2-5/8\" (30/sheet)", "Avery 5160 compatible"],
    ["Generic", "30up", "30 per sheet · 1\" x 2-5/8\"", "Anything that says \"compatible with 5160 / 8160\""],
  ]),
  // 20 per sheet, 1" x 4"
  ...family(B.up20, [
    ["Avery", "5161", "5161 · Easy Peel Address 1\" x 4\" (20/sheet)", ""],
    ["Avery", "8161", "8161 · Inkjet Address 1\" x 4\" (20/sheet)", ""],
    ["Avery", "5261", "5261 · Address 1\" x 4\" (20/sheet)", ""],
    ["Avery", "18161", "18161 · Address 1\" x 4\" (20/sheet)", ""],
    ["OnlineLabels", "OL150", "OL150 · 4\" x 1\" (20/sheet)", "Same as Avery 5161"],
    ["WorldLabel", "WL-150", "WL-150 · 4\" x 1\" (20/sheet)", "Same as Avery 5161"],
    ["Maco", "ML-2000", "ML-2000 · 1\" x 4\" (20/sheet)", "Avery 5161 compatible"],
    ["Generic", "20up", "20 per sheet · 1\" x 4\"", "Compatible with 5161 / 8161"],
  ]),
  // 14 per sheet, 1-1/3" x 4"
  ...family(B.up14, [
    ["Avery", "5162", "5162 · Easy Peel Address 1-1/3\" x 4\" (14/sheet)", ""],
    ["Avery", "8162", "8162 · Inkjet Address 1-1/3\" x 4\" (14/sheet)", ""],
    ["Avery", "5262", "5262 · Address 1-1/3\" x 4\" (14/sheet)", ""],
    ["Avery", "5662", "5662 · Clear Address 1-1/3\" x 4\" (14/sheet)", ""],
    ["Avery", "18662", "18662 · Clear Address 1-1/3\" x 4\" (14/sheet)", ""],
    ["OnlineLabels", "OL800", "OL800 · 4\" x 1.33\" (14/sheet)", "Same as Avery 5162"],
    ["WorldLabel", "WL-800", "WL-800 · 4\" x 1.33\" (14/sheet)", "Same as Avery 5162"],
    ["Maco", "ML-1400", "ML-1400 · 1-1/3\" x 4\" (14/sheet)", "Avery 5162 compatible"],
    ["Generic", "14up", "14 per sheet · 1-1/3\" x 4\"", "Compatible with 5162 / 8162"],
  ]),
  // 10 per sheet, 2" x 4" (big & fancy!)
  ...family(B.up10, [
    ["Avery", "5163", "5163 · Shipping 2\" x 4\" (10/sheet)", "Great for extra-fancy labels"],
    ["Avery", "8163", "8163 · Inkjet Shipping 2\" x 4\" (10/sheet)", ""],
    ["Avery", "5263", "5263 · Shipping 2\" x 4\" (10/sheet)", ""],
    ["Avery", "5523", "5523 · Weatherproof 2\" x 4\" (10/sheet)", ""],
    ["Avery", "18163", "18163 · Shipping 2\" x 4\" (10/sheet)", ""],
    ["OnlineLabels", "OL125", "OL125 · 4\" x 2\" (10/sheet)", "Same as Avery 5163"],
    ["WorldLabel", "WL-125", "WL-125 · 4\" x 2\" (10/sheet)", "Same as Avery 5163"],
    ["Uline", "5163c", "Laser Labels 4\" x 2\" (10/sheet)", "Avery 5163 compatible"],
    ["Maco", "ML-1000", "ML-1000 · 2\" x 4\" (10/sheet)", "Avery 5163 compatible"],
    ["Generic", "10up", "10 per sheet · 2\" x 4\"", "Compatible with 5163 / 8163"],
  ]),
  // 6 per sheet, 3-1/3" x 4"
  ...family(B.up6, [
    ["Avery", "5164", "5164 · Shipping 3-1/3\" x 4\" (6/sheet)", ""],
    ["Avery", "8164", "8164 · Inkjet Shipping 3-1/3\" x 4\" (6/sheet)", ""],
    ["Avery", "5264", "5264 · Shipping 3-1/3\" x 4\" (6/sheet)", ""],
    ["OnlineLabels", "OL350", "OL350 · 4\" x 3.33\" (6/sheet)", "Same as Avery 5164"],
    ["Generic", "6up", "6 per sheet · 3-1/3\" x 4\"", "Compatible with 5164 / 8164"],
  ]),
  // Return address
  ...family(B.up80, [
    ["Avery", "5167", "5167 · Return Address 1/2\" x 1-3/4\" (80/sheet)", "Return address size"],
    ["Avery", "8167", "8167 · Inkjet Return Address 1/2\" x 1-3/4\" (80/sheet)", ""],
    ["Avery", "5267", "5267 · Return Address 1/2\" x 1-3/4\" (80/sheet)", ""],
    ["Avery", "18167", "18167 · Return Address 1/2\" x 1-3/4\" (80/sheet)", ""],
    ["OnlineLabels", "OL25", "OL25 · 1.75\" x 0.5\" (80/sheet)", "Same as Avery 5167"],
    ["WorldLabel", "WL-25", "WL-25 · 1.75\" x 0.5\" (80/sheet)", "Same as Avery 5167"],
    ["Maco", "ML-8000", "ML-8000 · 1/2\" x 1-3/4\" (80/sheet)", "Avery 5167 compatible"],
    ["Generic", "80up", "80 per sheet · 1/2\" x 1-3/4\"", "Compatible with 5167 / 8167"],
  ]),
  ...family(B.up60, [
    ["Avery", "5195", "5195 · Return Address 2/3\" x 1-3/4\" (60/sheet)", ""],
    ["Avery", "8195", "8195 · Inkjet Return Address 2/3\" x 1-3/4\" (60/sheet)", ""],
    ["Avery", "15695", "15695 · Return Address 2/3\" x 1-3/4\" (60/sheet)", ""],
    ["Generic", "60up", "60 per sheet · 2/3\" x 1-3/4\"", "Compatible with 5195"],
  ]),
  // Round / square / oval (seals & fancy)
  ...family(B.round2, [
    ["Avery", "22807", "22807 · Round 2\" (12/sheet)", "Fun for return-address seals · do a test print"],
    ["Generic", "round2", "2\" circles · 12 per sheet", "Compatible with 22807"],
  ]),
  ...family(B.round25, [
    ["Avery", "22830", "22830 · Round 2-1/2\" (12/sheet)", ""],
    ["Avery", "5294", "5294 · Round 2-1/2\" (12/sheet)", ""],
    ["Generic", "round25", "2.5\" circles · 12 per sheet", "Compatible with 22830 / 5294"],
  ]),
  ...family(B.round1667, [
    ["Avery", "5293", "5293 · Round 1-2/3\" (24/sheet)", ""],
    ["Generic", "round1667", "1-2/3\" circles · 24 per sheet", "Compatible with 5293"],
  ]),
  ...family(B.round3, [
    ["Avery", "22817", "22817 · Round 3\" (6/sheet)", ""],
    ["Generic", "round3", "3\" circles · 6 per sheet", ""],
  ]),
  ...family(B.sq2, [
    ["Avery", "22806", "22806 · Square 2\" x 2\" (12/sheet)", ""],
    ["Generic", "sq2", "2\" squares · 12 per sheet", "Compatible with 22806"],
  ]),
  ...family(B.sq15, [
    ["Avery", "22805", "22805 · Square 1-1/2\" x 1-1/2\" (24/sheet)", ""],
    ["Generic", "sq15", "1.5\" squares · 24 per sheet", "Compatible with 22805"],
  ]),
  ...family(B.oval, [
    ["Avery", "22820", "22820 · Oval 2-1/4\" x 3-3/4\" (8/sheet)", ""],
    ["Generic", "oval", "Ovals 2-1/4\" x 3-3/4\" · 8 per sheet", ""],
  ]),
  // Big stuff
  ...family(B.up4, [
    ["Avery", "5168", "5168 · 3-1/2\" x 5\" (4/sheet)", ""],
    ["Avery", "8168", "8168 · Inkjet 3-1/2\" x 5\" (4/sheet)", ""],
  ]),
  ...family(B.up2, [
    ["Avery", "5126", "5126 · Half Sheet 5-1/2\" x 8-1/2\" (2/sheet)", ""],
    ["Avery", "8126", "8126 · Inkjet Half Sheet (2/sheet)", ""],
    ["Generic", "half", "Half sheet · 2 per sheet", ""],
  ]),
  ...family(B.up1, [
    ["Avery", "5165", "5165 · Full Sheet 8-1/2\" x 11\"", ""],
    ["Generic", "full", "Full sheet · 1 per sheet", ""],
  ]),
];

// A4 (UK / Europe: Avery Zweckform, Herma, etc.)
const A4_ENTRIES = [
  ["L7160", 3, 7, 63.5, 38.1, 7.21, 15.15, 66.04, 38.1, "21/sheet 63.5 x 38.1mm"],
  ["L7159", 3, 8, 63.5, 33.9, 7.21, 12.9, 66.04, 33.9, "24/sheet 63.5 x 33.9mm"],
  ["L7161", 3, 6, 63.5, 46.6, 7.21, 8.8, 66.04, 46.6, "18/sheet 63.5 x 46.6mm"],
  ["L7162", 2, 8, 99.1, 33.9, 4.65, 12.9, 101.6, 33.9, "16/sheet 99.1 x 33.9mm"],
  ["L7163", 2, 7, 99.1, 38.1, 4.65, 15.15, 101.6, 38.1, "14/sheet 99.1 x 38.1mm"],
  ["L7165", 2, 4, 99.1, 67.7, 4.65, 13.1, 101.6, 67.7, "8/sheet 99.1 x 67.7mm"],
  ["L7651", 5, 13, 38.1, 21.2, 4.75, 10.7, 40.64, 21.2, "65/sheet 38.1 x 21.2mm"],
];
for (const [code, cols, rows, w, h, l, t, hp, vp, desc] of A4_ENTRIES) {
  const geo = { cols, rows, w: w * MM, h: h * MM, left: l * MM, top: t * MM, hp: hp * MM, vp: vp * MM, page: A4 };
  LABELS.push(L(`avery-a4-${code}`.toLowerCase(), "Avery A4 (UK/EU)", `${code} · ${desc}`, geo));
  LABELS.push(L(`generic-a4-${code}`.toLowerCase(), "Generic A4", `${desc} (fits ${code})`, geo));
}

export const BY_ID = Object.fromEntries(LABELS.map(l => [l.id, l]));
export const DEFAULT_ID = "avery-5160";

const num = (v, d) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

/** Build a layout from user-entered numbers (inches). */
export function customLabel(spec = {}) {
  const page = spec.page === "a4" ? A4 : LETTER;
  const cols = Math.max(1, Math.min(20, Math.trunc(num(spec.cols, 3)))), rows = Math.max(1, Math.min(60, Math.trunc(num(spec.rows, 10))));
  const w = Math.max(0.1, num(spec.w, 2.625)), h = Math.max(0.1, num(spec.h, 1.0));
  const gx = num(spec.gap_x, 0.125), gy = num(spec.gap_y, 0.0);
  const blank = v => v == null || v === "";
  return L("custom", "Custom", "Custom layout", {
    cols, rows, w, h,
    left: blank(spec.left) ? null : num(spec.left, 0),
    top: blank(spec.top) ? null : num(spec.top, 0),
    hp: w + gx, vp: h + gy, shape: spec.shape || "round", page,
  });
}

export function getLabel(id, custom) {
  if (id === "custom") return customLabel(custom || {});
  return BY_ID[id] || BY_ID[DEFAULT_ID];
}

/** Labels grouped by supplier, in catalog order. */
export function groupedLabels() {
  const groups = {};
  for (const l of LABELS) (groups[l.supplier] ||= []).push(l);
  return groups;
}
