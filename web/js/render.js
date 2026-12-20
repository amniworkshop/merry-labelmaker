// Draws label sheets. Ported from app/render.py: same themes, icons, borders and
// text fitting. All artwork is vector-drawn, so it prints crisp at any size.
// Icons are drawn in a 0..100 box (y up) and scaled into place.
import { H, shade, rgba } from "./surface.js";

export const PT = 72;

// ---------------------------------------------------------------- themes
export const THEMES = {
  classic:  { label: "Classic Christmas", a: "#B3202A", b: "#1F6B3A", c: "#D4A72C", ink: "#1E2622", name: "#B3202A", tint: "#FFF5EA" },
  frosty:   { label: "Frosty Morning",    a: "#2E6FA8", b: "#7FB8E0", c: "#A9B8C6", ink: "#1C3550", name: "#2E6FA8", tint: "#EEF6FC" },
  candy:    { label: "Candy Cane Lane",   a: "#D7263D", b: "#3C8D5A", c: "#F4A6B6", ink: "#3A1A1F", name: "#D7263D", tint: "#FFF0F3" },
  gilded:   { label: "Gilded & Gold",     a: "#B8902F", b: "#2B2B2B", c: "#D9B85C", ink: "#2B2B2B", name: "#9A7524", tint: "#FBF6E9" },
  woodland: { label: "Woodland Cabin",    a: "#9E2A2B", b: "#2F5D3A", c: "#C08A4B", ink: "#2A2A22", name: "#2F5D3A", tint: "#F4EFE4" },
  midnight: { label: "Silent Night",      a: "#1B2A4A", b: "#3D6B8C", c: "#D9B24C", ink: "#1B2A4A", name: "#1B2A4A", tint: "#EEF1F7" },
  nordic:   { label: "Nordic Sweater",    a: "#C8102E", b: "#2E4A3C", c: "#9AA5A0", ink: "#2A2A2A", name: "#C8102E", tint: "#FFFFFF" },
  grinchy:  { label: "Mean One Green",    a: "#5FA829", b: "#C8202F", c: "#F2C230", ink: "#203015", name: "#4A8A1F", tint: "#F3FAEA" },
  mono:     { label: "Ink Saver (B&W)",   a: "#222222", b: "#666666", c: "#999999", ink: "#111111", name: "#111111", tint: "#F4F4F4" },
};

const rad = d => d * Math.PI / 180;

// Seeded random numbers so each label's sprinkles stay put between previews.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- icon helpers
function poly(c, pts, fill = null, stroke = null, lw = 1) {
  const p = c.beginPath();
  p.moveTo(...pts[0]);
  for (const pt of pts.slice(1)) p.lineTo(...pt);
  p.close();
  if (fill) c.setFillColor(fill);
  if (stroke) { c.setStrokeColor(stroke); c.setLineWidth(lw); }
  c.drawPath(p, stroke ? 1 : 0, fill ? 1 : 0);
}

function leaf(c, x0, y0, ang, L, W, color, rib) {
  c.saveState();
  c.translate(x0, y0);
  c.rotate(ang);
  const n = 7, top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, hw = W / 2 * Math.sin(Math.PI * t) ** 0.75, k = i % 2 ? 1 : 0.62;
    top.push([t * L, hw * k]);
    bot.push([t * L, -hw * k]);
  }
  poly(c, [...top, ...bot.reverse()], color);
  c.setStrokeColor(rib);
  c.setLineWidth(1.6);
  c.line(2, 0, L * 0.9, 0);
  c.restoreState();
}

function berry(c, x, y, r, col) {
  c.setFillColor(H(col));
  c.circle(x, y, r, 0, 1);
  c.setFillColor(rgba(1, 1, 1, 0.7));
  c.circle(x - r * 0.35, y + r * 0.35, r * 0.28, 0, 1);
}

function starPts(cx, cy, R, r, n = 5, rot = 90) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 === 0 ? R : r, a = rad(rot + i * 180 / n);
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return pts;
}

function bow(c, cx, cy, s, col) {
  c.setFillColor(col);
  for (const sg of [-1, 1]) {
    let p = c.beginPath();
    p.moveTo(cx, cy);
    p.curveTo(cx + sg * 6 * s, cy + 22 * s, cx + sg * 30 * s, cy + 18 * s, cx + sg * 24 * s, cy + 2 * s);
    p.curveTo(cx + sg * 20 * s, cy - 6 * s, cx + sg * 8 * s, cy - 2 * s, cx, cy);
    p.close();
    c.drawPath(p, 0, 1);
    p = c.beginPath();
    p.moveTo(cx, cy);
    p.lineTo(cx + sg * 14 * s, cy - 22 * s);
    p.lineTo(cx + sg * 6 * s, cy - 20 * s);
    p.close();
    c.drawPath(p, 0, 1);
  }
  c.circle(cx, cy, 4.5 * s, 0, 1);
}

// ---------------------------------------------------------------- icons (0..100 box)
function iconHolly(c, P) {
  const green = H(P.b), dark = shade(P.b, 0.6);
  leaf(c, 50, 46, 152, 48, 26, green, dark);
  leaf(c, 50, 46, 28, 48, 26, green, dark);
  leaf(c, 50, 46, 268, 38, 22, shade(P.b, 0.85), dark);
  for (const [x, y] of [[50, 52], [41, 45], [59, 45]]) berry(c, x, y, 8, P.a);
}

function iconTree(c, P) {
  const g = H(P.b);
  c.setFillColor(H("#7A4E2D"));
  c.rect(43, 4, 14, 16, 0, 1);
  poly(c, [[12, 18], [88, 18], [50, 58]], g);
  poly(c, [[20, 40], [80, 40], [50, 74]], shade(P.b, 1.12));
  poly(c, [[28, 60], [72, 60], [50, 88]], g);
  poly(c, starPts(50, 89, 10, 4.2), H(P.c));
  for (const [x, y, k] of [[34, 26, "a"], [62, 30, "c"], [46, 48, "c"], [63, 51, "a"], [42, 66, "a"], [56, 70, "c"]]) berry(c, x, y, 3.6, P[k]);
}

function iconGift(c, P) {
  const rib = H(P.c);
  c.setFillColor(H(P.a));
  c.rect(14, 6, 72, 52, 0, 1);
  c.setFillColor(shade(P.a, 0.8));
  c.rect(8, 54, 84, 16, 0, 1);
  c.setFillColor(rib);
  c.rect(44, 6, 12, 64, 0, 1);
  c.setFillColor(shade(P.c, 0.85));
  c.rect(14, 28, 72, 8, 0, 1);
  bow(c, 50, 72, 1.0, rib);
}

function iconStar(c, P) {
  const g = H(P.c);
  poly(c, starPts(48, 48, 42, 17), g);
  poly(c, starPts(48, 48, 26, 10), shade(P.c, 1.35));
  for (const [x, y, s] of [[86, 86, 10], [14, 82, 7], [84, 18, 7], [20, 14, 5]]) poly(c, starPts(x, y, s, s * 0.28, 4), g);
}

function iconSnowman(c, P) {
  c.setStrokeColor(H("#7A4E2D"));
  c.setLineWidth(2.5);
  c.setLineCap(1);
  c.line(36, 54, 16, 68);
  c.line(64, 54, 84, 68);
  c.setFillColor(H("#FFFFFF"));
  c.setStrokeColor(H("#9FB3C8"));
  c.setLineWidth(1.8);
  for (const [y, r] of [[22, 20], [52, 14], [74, 10]]) c.circle(50, y, r, 1, 1);
  const ink = H("#1E2622");
  c.setFillColor(ink);
  c.rect(36, 82, 28, 3.5, 0, 1);
  c.rect(41, 84, 18, 13, 0, 1);
  c.setFillColor(H(P.a));
  c.rect(41, 84, 18, 3.5, 0, 1);
  c.setFillColor(ink);
  for (const [x, y] of [[46, 77], [54, 77], [50, 54], [50, 46], [50, 26], [50, 18]]) c.circle(x, y, 1.6, 0, 1);
  poly(c, [[50, 74], [50, 70.5], [64, 71.5]], H("#F08A24"));
  c.setFillColor(H(P.a));
  c.roundRect(37, 61, 26, 6, 2, 0, 1);
  c.roundRect(54, 47, 6, 16, 2, 0, 1);
}

function iconGingerbread(c, P) {
  const body = H("#B5713A");
  c.setStrokeColor(body);
  c.setLineCap(1);
  c.setLineWidth(13);
  c.line(38, 58, 17, 50);
  c.line(62, 58, 83, 50);
  c.line(43, 32, 33, 8);
  c.line(57, 32, 67, 8);
  c.setFillColor(body);
  c.circle(50, 78, 15, 0, 1);
  c.roundRect(34, 26, 32, 42, 11, 0, 1);
  c.setStrokeColor(H("#FFFFFF"));
  c.setLineWidth(1.8);
  for (const x0 of [14, 80]) c.line(x0, 46, x0 + 3, 55);
  for (const x0 of [30, 64]) c.line(x0, 12, x0 + 6, 10);
  c.setFillColor(H("#FFFFFF"));
  c.circle(45, 82, 2, 0, 1);
  c.circle(55, 82, 2, 0, 1);
  const p = c.beginPath();
  p.arc(43, 66, 57, 78, 200, 140);
  c.drawPath(p, 1, 0);
  for (const [y, k] of [[56, "a"], [46, "b"], [36, "a"]]) {
    c.setFillColor(H(P[k]));
    c.circle(50, y, 3.4, 0, 1);
  }
}

function iconOrnament(c, P) {
  const a = H(P.a), g = H(P.c);
  c.setStrokeColor(g);
  c.setLineWidth(2.2);
  c.circle(50, 92, 5, 1, 0);
  c.setFillColor(g);
  c.rect(42, 78, 16, 10, 0, 1);
  c.setFillColor(a);
  c.circle(50, 44, 34, 0, 1);
  c.saveState();
  c.clipPath(c.beginPath().circle(50, 44, 34));
  c.setFillColor(g);
  c.rect(10, 38, 80, 12, 0, 1);
  c.setFillColor(H(P.b));
  c.rect(10, 22, 80, 4, 0, 1);
  c.rect(10, 62, 80, 4, 0, 1);
  c.setFillColor(H("#FFFFFF"));
  for (let x = 18; x < 86; x += 10) c.circle(x, 44, 2, 0, 1);
  c.restoreState();
  c.setFillColor(rgba(1, 1, 1, 0.45));
  c.ellipse(28, 56, 40, 70, 0, 1);
}

function iconSnowflake(c, P) {
  const col = H(P._mono ? P.a : P.b);
  c.setStrokeColor(col);
  c.setLineCap(1);
  c.setLineWidth(5);
  for (let k = 0; k < 6; k++) {
    const a = rad(90 + 60 * k);
    c.line(50, 50, 50 + 44 * Math.cos(a), 50 + 44 * Math.sin(a));
    for (const [t, ln] of [[0.55, 14], [0.8, 8]]) {
      const bx = 50 + 44 * t * Math.cos(a), by = 50 + 44 * t * Math.sin(a);
      for (const d of [-45, 45]) {
        const b = a + rad(d);
        c.line(bx, by, bx + ln * Math.cos(b), by + ln * Math.sin(b));
      }
    }
  }
  c.setFillColor(col);
  c.circle(50, 50, 6, 0, 1);
}

function iconCandycane(c, P) {
  const path = () => c.beginPath().moveTo(60, 6).lineTo(60, 66).curveTo(60, 94, 22, 94, 22, 70);
  c.setLineCap(0);
  c.setStrokeColor(H("#D9D9D9"));
  c.setLineWidth(17);
  c.drawPath(path(), 1, 0);
  c.setStrokeColor(H("#FFFFFF"));
  c.setLineWidth(14);
  c.drawPath(path(), 1, 0);
  c.setStrokeColor(H(P.a));
  c.setDash(7, 7);
  c.drawPath(path(), 1, 0);
  c.setDash();
  bow(c, 60, 40, 0.55, H(P.b));
}

function iconBell(c, P) {
  c.setFillColor(shade(P.c, 0.75));
  c.circle(50, 14, 7, 0, 1);
  const p = c.beginPath().moveTo(16, 24)
    .curveTo(26, 32, 28, 46, 30, 60)
    .curveTo(32, 82, 68, 82, 70, 60)
    .curveTo(72, 46, 74, 32, 84, 24)
    .close();
  c.setFillColor(H(P.c));
  c.drawPath(p, 0, 1);
  c.setFillColor(shade(P.c, 0.8));
  c.roundRect(12, 18, 76, 9, 4, 0, 1);
  c.setFillColor(rgba(1, 1, 1, 0.4));
  c.ellipse(36, 40, 42, 70, 0, 1);
  bow(c, 50, 80, 0.75, H(P.a));
}

function iconWreath(c, P) {
  for (let i = 0; i < 26; i++) {
    const a = 2 * Math.PI * i / 26;
    c.setFillColor(i % 2 ? H(P.b) : shade(P.b, 0.75));
    c.circle(50 + 32 * Math.cos(a), 54 + 32 * Math.sin(a), 12, 0, 1);
  }
  for (let i = 0; i < 7; i++) {
    const a = 2 * Math.PI * i / 7 + 0.4;
    berry(c, 50 + 33 * Math.cos(a), 54 + 33 * Math.sin(a), 4.2, P.a);
  }
  bow(c, 50, 22, 0.95, H(P.a));
}

function iconStocking(c, P) {
  const p = c.beginPath().moveTo(34, 78).lineTo(34, 42)
    .curveTo(34, 24, 46, 12, 62, 12).lineTo(78, 12)
    .curveTo(94, 12, 94, 36, 78, 36).lineTo(64, 38).lineTo(64, 78).close();
  c.setFillColor(H(P.a));
  c.drawPath(p, 0, 1);
  c.saveState();
  c.clipPath(p);
  c.setFillColor(H(P.b));
  for (const y of [50, 58]) c.rect(20, y, 60, 3, 0, 1);
  c.restoreState();
  c.setFillColor(H("#FFFFFF"));
  c.setStrokeColor(H("#D0D0D0"));
  c.setLineWidth(1.2);
  c.roundRect(28, 76, 42, 16, 6, 1, 1);
}

function iconCocoa(c, P) {
  c.setStrokeColor(rgba(0.6, 0.6, 0.6, 0.7));
  c.setLineWidth(2.5);
  c.setLineCap(1);
  for (const x of [34, 46, 58]) c.drawPath(c.beginPath().moveTo(x, 74).curveTo(x - 6, 80, x + 6, 86, x, 94), 1, 0);
  c.setStrokeColor(H(P.a));
  c.setLineWidth(7);
  c.circle(72, 40, 12, 1, 0);
  c.setFillColor(H(P.a));
  c.roundRect(20, 10, 50, 58, 9, 0, 1);
  c.setFillColor(H("#6B3E26"));
  c.ellipse(23, 60, 67, 72, 0, 1);
  c.setFillColor(H("#FFFFFF"));
  for (const [x, y] of [[32, 64], [42, 66], [52, 63], [58, 67]]) c.roundRect(x - 4, y - 3, 8, 7, 2, 0, 1);
  for (const x of [30, 45, 60]) poly(c, starPts(x, 34, 5, 2), H("#FFFFFF"));
}

function iconReindeer(c, P) {
  const brown = H("#8B5A33");
  c.setStrokeColor(H("#6B4226"));
  c.setLineCap(1);
  c.setLineWidth(4);
  for (const sg of [-1, 1]) {
    const x0 = 50 + sg * 12;
    c.line(x0, 70, x0 + sg * 14, 94);
    c.line(x0 + sg * 7, 82, x0 + sg * 20, 82);
    c.line(x0 + sg * 10, 87, x0 + sg * 4, 96);
  }
  c.setFillColor(brown);
  for (const sg of [-1, 1]) {
    c.saveState();
    c.translate(50 + sg * 22, 66);
    c.rotate(sg * -30);
    c.ellipse(-9, -4, 9, 4, 0, 1);
    c.restoreState();
  }
  c.ellipse(28, 18, 72, 76, 0, 1);
  c.setFillColor(H("#D9B48F"));
  c.ellipse(34, 14, 66, 40, 0, 1);
  c.setFillColor(H("#1E2622"));
  c.circle(42, 54, 3.2, 0, 1);
  c.circle(58, 54, 3.2, 0, 1);
  c.setFillColor(H("#E0262F"));
  c.circle(50, 32, 8, 0, 1);
  c.setFillColor(rgba(1, 1, 1, 0.7));
  c.circle(47, 35, 2.2, 0, 1);
}

export const ICONS = {
  holly: ["Holly", iconHolly],
  tree: ["Tree", iconTree],
  gift: ["Present", iconGift],
  star: ["Star", iconStar],
  snowman: ["Snowman", iconSnowman],
  gingerbread: ["Gingerbread", iconGingerbread],
  ornament: ["Ornament", iconOrnament],
  snowflake: ["Snowflake", iconSnowflake],
  candycane: ["Candy Cane", iconCandycane],
  bell: ["Bell", iconBell],
  wreath: ["Wreath", iconWreath],
  stocking: ["Stocking", iconStocking],
  cocoa: ["Cocoa", iconCocoa],
  reindeer: ["Rudolph-ish", iconReindeer],
};
const ICON_KEYS = Object.keys(ICONS);

export function drawIcon(c, name, cx, cy, size, P, alpha = null) {
  c.saveState();
  c.translate(cx - size / 2, cy - size / 2);
  c.scale(size / 100, size / 100);
  if (alpha != null) c.setAlphaMultiplier(alpha);
  ICONS[name][1](c, P);
  c.restoreState();
}

// ---------------------------------------------------------------- label shape
export function shapePath(c, x, y, w, h, shape, inset = 0) {
  const p = c.beginPath();
  if (shape === "circle") p.ellipse(x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  else if (shape === "round") {
    const r = Math.max(Math.min(w, h) * 0.08 - inset, 0);
    p.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, r ? Math.min(r, 6) : 0);
  } else p.rect(x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  return p;
}

// ---------------------------------------------------------------- decorations
export const DECOR = {
  none: "Plain", tint: "Soft tint", line: "Thin frame", double: "Double frame",
  stitched: "Stitched", candycane: "Candy cane", scallop: "Scalloped",
  lights: "String lights", garland: "Garland", plaid: "Plaid band",
  hills: "Snowy hills", snowfall: "Snowfall", ribbon: "Ribbon & bow", corners: "Holly corners",
};

/** Space a decoration takes up (left, right, top, bottom) in points. */
export function decorInsets(name, w, h) {
  const u = Math.min(w, h), base = u * 0.07;
  const four = v => [v, v, v, v];
  const table = {
    none: four(0), tint: four(0), snowfall: four(0),
    line: four(base), double: four(base * 1.3), stitched: four(base * 1.2),
    candycane: four(u * 0.13), scallop: four(u * 0.15),
    lights: [base, base, u * 0.30, base * 0.5],
    garland: [base, base, u * 0.26, base * 0.5],
    plaid: [Math.min(u * 0.30, w * 0.16), base, base, base],
    hills: [base, base, base * 0.5, u * 0.24],
    ribbon: [base, Math.min(u * 0.35, w * 0.16), base, base],
    corners: [u * 0.16, u * 0.16, base, base],
  };
  return table[name] || four(0);
}

function drawDecor(c, name, x, y, w, h, P, shape, rng) {
  const u = Math.min(w, h);
  if (name === "none") return;
  if (name === "tint") {
    c.setFillColor(H(P.tint));
    c.drawPath(shapePath(c, x, y, w, h, shape), 0, 1);
  } else if (name === "line") {
    c.setStrokeColor(H(P.a));
    c.setLineWidth(Math.max(u * 0.012, 0.6));
    c.drawPath(shapePath(c, x, y, w, h, shape, u * 0.04), 1, 0);
  } else if (name === "double") {
    c.setStrokeColor(H(P.a));
    c.setLineWidth(Math.max(u * 0.016, 0.8));
    c.drawPath(shapePath(c, x, y, w, h, shape, u * 0.035), 1, 0);
    c.setStrokeColor(H(P.c));
    c.setLineWidth(Math.max(u * 0.008, 0.5));
    c.drawPath(shapePath(c, x, y, w, h, shape, u * 0.075), 1, 0);
  } else if (name === "stitched") {
    c.setStrokeColor(H(P.b));
    c.setLineWidth(Math.max(u * 0.014, 0.7));
    c.setDash(u * 0.05, u * 0.035);
    c.drawPath(shapePath(c, x, y, w, h, shape, u * 0.06), 1, 0);
    c.setDash();
  } else if (name === "candycane") {
    const t = u * 0.075;
    const p = () => shapePath(c, x, y, w, h, shape, t * 0.5 + u * 0.01);
    c.setLineWidth(t);
    c.setStrokeColor(H("#FFFFFF"));
    c.drawPath(p(), 1, 0);
    c.setStrokeColor(H(P.a));
    c.setDash(t * 1.1, t * 1.1);
    c.drawPath(p(), 1, 0);
    c.setDash();
    c.setLineWidth(Math.max(u * 0.006, 0.3));
    c.setStrokeColor(shade(P.a, 0.8));
    c.drawPath(shapePath(c, x, y, w, h, shape, u * 0.01 + t), 1, 0);
  } else if (name === "scallop") {
    const r = u * 0.06;
    c.setFillColor(H(P.a, 0.18));
    c.drawPath(shapePath(c, x, y, w, h, shape), 0, 1);
    c.setFillColor(H("#FFFFFF"));
    const inner = r * 1.2;
    c.roundRect(x + inner, y + inner, w - 2 * inner, h - 2 * inner, r, 0, 1);
    const step = r * 1.6;
    let n = Math.trunc((w - 2 * inner) / step);
    for (let i = 0; i <= n; i++) {
      const cx = x + inner + i * (w - 2 * inner) / Math.max(n, 1);
      c.circle(cx, y + inner, r * 0.8, 0, 1);
      c.circle(cx, y + h - inner, r * 0.8, 0, 1);
    }
    n = Math.trunc((h - 2 * inner) / step);
    for (let i = 0; i <= n; i++) {
      const cy = y + inner + i * (h - 2 * inner) / Math.max(n, 1);
      c.circle(x + inner, cy, r * 0.8, 0, 1);
      c.circle(x + w - inner, cy, r * 0.8, 0, 1);
    }
  } else if (name === "lights") {
    const top = y + h, sag = u * 0.08;
    const x0 = x - u * 0.05, x1 = x + w + u * 0.05;
    const nseg = Math.max(2, Math.trunc(w / (u * 1.1)));
    const seg = (x1 - x0) / nseg;
    const wireY = px => {
      const t = (((px - x0) % seg) + seg) % seg / seg;
      return top - u * 0.06 - sag * Math.sin(Math.PI * t);
    };
    c.setStrokeColor(H("#2A3A2E"));
    c.setLineWidth(Math.max(u * 0.012, 0.6));
    const p = c.beginPath();
    p.moveTo(x0, wireY(x0));
    const steps = 80;
    for (let i = 1; i <= steps; i++) {
      const px = x0 + (x1 - x0) * i / steps;
      p.lineTo(px, i < steps ? wireY(px + 0.0001) : wireY(px - 0.0001));
    }
    c.drawPath(p, 1, 0);
    const cols = [P.a, P.c, P.b, "#3A7BD5", "#F2C230"];
    const nb = Math.max(3, Math.trunc(w / (u * 0.22)));
    for (let i = 0; i < nb; i++) {
      const bx = x + (i + 0.5) * w / nb, by = wireY(bx), ang = (rng() - 0.5) * 30;
      c.saveState();
      c.translate(bx, by);
      c.rotate(ang);
      c.setFillColor(H("#555555"));
      c.rect(-u * 0.018, -u * 0.035, u * 0.036, u * 0.035, 0, 1);
      c.setFillColor(H(cols[i % cols.length]));
      c.ellipse(-u * 0.035, -u * 0.13, u * 0.035, -u * 0.03, 0, 1);
      c.setFillColor(rgba(1, 1, 1, 0.5));
      c.ellipse(-u * 0.018, -u * 0.1, -u * 0.004, -u * 0.06, 0, 1);
      c.restoreState();
    }
  } else if (name === "garland") {
    const top = y + h - u * 0.11;
    const n = Math.trunc(w / (u * 0.045)) + 2;
    const waves = Math.max(2, Math.round(w / u)) * 2;
    for (let i = 0; i < n; i++) {
      const gx = x + i * (w / (n - 1));
      const gy = top - u * 0.05 * Math.sin(i / n * Math.PI * waves);
      c.setFillColor(i % 3 ? H(P.b) : shade(P.b, 0.7));
      c.circle(gx, gy + (rng() - 0.5) * u * 0.03, u * 0.055, 0, 1);
    }
    const nb = Math.max(3, Math.trunc(w / (u * 0.35)));
    for (let i = 0; i < nb; i++) {
      const gx = x + (i + 0.5) * w / nb;
      const gy = top - u * 0.05 * Math.sin((gx - x) / w * Math.PI * waves);
      berry(c, gx, gy, u * 0.028, i % 2 ? P.a : P.c);
    }
  } else if (name === "plaid") {
    const bw = Math.min(u * 0.22, w * 0.12);
    c.saveState();
    c.clipPath(c.beginPath().rect(x, y, bw, h));
    c.setFillColor(H(P.a));
    c.rect(x, y, bw, h, 0, 1);
    const s = bw / 3;
    for (let k = -1; k < Math.trunc(h / s) + 2; k++) {
      c.setFillColor(H(P.b, 0.55));
      c.rect(x, y + k * s * 2, bw, s * 0.7, 0, 1);
      c.setFillColor(H("#000000", 0.25));
      c.rect(x, y + k * s * 2 + s, bw, s * 0.25, 0, 1);
    }
    for (let k = 0; k < 4; k++) {
      c.setFillColor(H(P.b, 0.55));
      c.rect(x + k * s - s * 0.35, y, s * 0.7, h, 0, 1);
    }
    c.setFillColor(H(P.c, 0.9));
    c.rect(x + bw * 0.5 - s * 0.06, y, s * 0.12, h, 0, 1);
    c.restoreState();
  } else if (name === "hills") {
    const base = y;
    c.setFillColor(H(P.b, 0.18));
    c.drawPath(c.beginPath().moveTo(x, base).lineTo(x, base + u * 0.16)
      .curveTo(x + w * 0.3, base + u * 0.30, x + w * 0.5, base + u * 0.05, x + w, base + u * 0.2)
      .lineTo(x + w, base).close(), 0, 1);
    c.setFillColor(H(P.b, 0.32));
    c.drawPath(c.beginPath().moveTo(x, base).lineTo(x, base + u * 0.06)
      .curveTo(x + w * 0.4, base + u * 0.2, x + w * 0.7, base, x + w, base + u * 0.12)
      .lineTo(x + w, base).close(), 0, 1);
    for (let i = 0; i < Math.max(2, Math.trunc(w / (u * 0.5))); i++) {
      const tx = x + w * (0.08 + 0.84 * rng()), ts = u * (0.08 + 0.06 * rng()), ty = base + u * 0.08;
      poly(c, [[tx - ts * 0.45, ty], [tx + ts * 0.45, ty], [tx, ty + ts * 1.3]], H(P.b, 0.75));
    }
    c.setFillColor(H(P.b, 0.35));
    for (let i = 0; i < Math.trunc(w / u * 6); i++) {
      c.circle(x + w * rng(), y + h * rng(), u * 0.008 + u * 0.01 * rng(), 0, 1);
    }
  } else if (name === "snowfall") {
    for (let i = 0; i < Math.trunc(w / u * 5) + 3; i++) {
      const sx = x + w * rng(), sy = y + h * rng(), s = u * (0.08 + 0.12 * rng());
      drawIcon(c, "snowflake", sx, sy, s, P, 0.18);
    }
  } else if (name === "ribbon") {
    const rw = Math.min(u * 0.22, w * 0.12), cx = x + w - rw * 1.6;
    c.setFillColor(H(P.a));
    c.rect(cx, y, rw, h, 0, 1);
    c.setFillColor(H(P.c));
    c.rect(cx + rw * 0.12, y, rw * 0.06, h, 0, 1);
    c.rect(cx + rw * 0.82, y, rw * 0.06, h, 0, 1);
    bow(c, cx + rw / 2, y + h * 0.62, rw / 22, H(P.a));
  } else if (name === "corners") {
    const s = u * 0.42;
    drawIcon(c, "holly", x + s * 0.32, y + h - s * 0.32, s, P);
    drawIcon(c, "holly", x + w - s * 0.32, y + s * 0.32, s, P);
  }
}

// ---------------------------------------------------------------- text
function fitText(c, box, name, lines, S, P, fonts) {
  const [bx, by, bw, bh] = box;
  if (bw <= 4 || bh <= 4) return;
  const nameFont = fonts(S.name_font), addrFont = fonts(S.addr_font);
  const ratio = +(S.name_ratio ?? 1.35), lead = +(S.line_spacing ?? 1.15);
  const tagline = (S.tagline || "").trim(), tagRatio = 0.62;

  const nameH = name ? ratio * 1.18 : 0, tagH = tagline ? tagRatio * 1.25 : 0;
  let size = bh / Math.max(nameH + tagH + lines.length * lead, 0.1);
  const widths = lines.map(l => addrFont.width(l));
  // Size to the typical line; an unusually long line gets shrunk on its own below
  if (widths.length && Math.max(...widths) > 0) {
    const ws = [...widths].sort((a, b) => a - b), m = ws.length >> 1;
    const typical = ws.length % 2 ? ws[m] : (ws[m - 1] + ws[m]) / 2;
    size = Math.min(size, Math.max(bw / ws[ws.length - 1], 0.85 * bw / typical));
  }
  size = Math.min(size, +(S.max_size ?? 13));
  let nameSize = size * ratio;
  if (name) { const nw = nameFont.width(name); if (nw > 0) nameSize = Math.min(nameSize, bw / nw); }
  let tagSize = size * tagRatio;
  if (tagline) tagSize = Math.min(tagSize, bw / Math.max(nameFont.width(tagline), 0.01));

  const block = (name ? nameSize * 1.18 : 0) + (tagline ? tagSize * 1.25 : 0) + lines.length * size * lead;
  let cur = by + bh / 2 + block / 2;
  const align = S.align || "center";
  const put = (text, font, sz, color, lh) => {
    const asc = font.ascent * sz / 1000, desc = font.descent * sz / 1000;
    const base = cur - lh / 2 - (asc + desc) / 2; // center the glyph box in the line box
    c.setFont(font, sz);
    c.setFillColor(color);
    if (align === "left") c.drawString(bx, base, text);
    else if (align === "right") c.drawRightString(bx + bw, base, text);
    else c.drawCentredString(bx + bw / 2, base, text);
    cur -= lh;
  };
  const ink = H(S.ink_color || P.ink);
  const nameCol = H(S.name_color || (S.name_in_color !== false ? P.name : P.ink));
  if (tagline) put(tagline, nameFont, tagSize, H(S.theme !== "mono" ? P.c : P.b), tagSize * 1.25);
  if (name) put(name, nameFont, nameSize, nameCol, nameSize * 1.18);
  lines.forEach((l, i) => put(l, addrFont, widths[i] ? Math.min(size, bw / widths[i]) : size, ink, size * lead));
}

// ---------------------------------------------------------------- one label
/** item = [name, lines]. (x, y) is the bottom-left corner in points. */
export function drawLabel(c, x, y, w, h, shape, item, S, index, fonts, preview = false) {
  const P = { ...(THEMES[S.theme] || THEMES.classic) };
  if (S.theme === "mono") P._mono = true;
  const rng = seeded(index * 7919 + 17);
  const [name, lines] = item;

  c.saveState();
  if (preview) {
    c.setFillColor(H("#FFFFFF"));
    c.drawPath(shapePath(c, x, y, w, h, shape), 0, 1);
  }
  c.clipPath(shapePath(c, x, y, w, h, shape));

  const decor = S.decor || "none";
  if (S.background_tint && decor !== "tint") drawDecor(c, "tint", x, y, w, h, P, shape, rng);
  drawDecor(c, decor, x, y, w, h, P, shape, rng);
  const [l, r, t, b] = decorInsets(decor, w, h);

  const pad = Math.min(w, h) * 0.06;
  let bx = x + l + pad, by = y + b + pad, bw = w - l - r - 2 * pad, bh = h - t - b - 2 * pad;
  if (shape === "circle") {
    const cw = w * 0.74, ch = h * 0.56;
    [bx, by, bw, bh] = [x + (w - cw) / 2, y + (h - ch) / 2, cw, ch];
  }

  let icon = S.icon || "none";
  if (S.surprise) icon = ICON_KEYS[Math.floor(rng() * ICON_KEYS.length)];
  let pos = S.icon_pos || "left";
  if (shape === "circle" && (pos === "left" || pos === "right")) pos = "top";
  if (ICONS[icon] && name != null) {
    const scale = +(S.icon_scale ?? 1);
    if (pos === "watermark") {
      drawIcon(c, icon, x + w / 2, y + h / 2, Math.min(w, h) * 0.95 * scale, P, +(S.watermark_alpha ?? 0.13));
    } else if (pos === "top") {
      const s = Math.min(bh * 0.42, bw * 0.4) * scale;
      drawIcon(c, icon, bx + bw / 2, by + bh - s / 2, s, P);
      bh -= s * 1.05;
    } else if (pos === "corner") {
      const s = Math.min(w, h) * 0.38 * scale;
      drawIcon(c, icon, x + w - r - s * 0.5 - pad * 0.3, y + h - t - s * 0.5 - pad * 0.3, s, P);
      bw -= s * 0.75;
    } else {
      const s = Math.min(bh * 0.95, bw * 0.3) * scale;
      if (pos === "right") {
        drawIcon(c, icon, bx + bw - s / 2, by + bh / 2, s, P);
        bw -= s * 1.08;
      } else {
        drawIcon(c, icon, bx + s / 2, by + bh / 2, s, P);
        bx += s * 1.08;
        bw -= s * 1.08;
      }
    }
  }
  fitText(c, [bx, by, bw, bh], name, lines, S, P, fonts);
  c.restoreState();
}

// ---------------------------------------------------------------- sheets
export function layoutSlots(L, S) {
  const pw = L.page[0] * PT, ph = L.page[1] * PT;
  const nx = +(S.nudge_x || 0) * PT, ny = +(S.nudge_y || 0) * PT;
  const slots = [];
  for (let r = 0; r < L.rows; r++) {
    for (let col = 0; col < L.cols; col++) {
      const x = (L.left + col * L.hp) * PT + nx;
      const ytop = ph - (L.top + r * L.vp) * PT - ny;
      slots.push([x, ytop - L.h * PT]);
    }
  }
  return { pw, ph, slots };
}

export function pageCount(nItems, L, S) {
  const per = L.cols * L.rows;
  const start = Math.max(0, Math.min(+(S.start_pos || 0), per - 1));
  return Math.max(1, Math.ceil((start + nItems) / per));
}

/** Draw one sheet. `items` is the whole list; `pg` picks the page. */
export function drawSheet(c, items, L, S, pg, fonts, preview = false) {
  const { pw, ph, slots } = layoutSlots(L, S);
  const per = slots.length;
  const start = Math.max(0, Math.min(+(S.start_pos || 0), per - 1));
  const w = L.w * PT, h = L.h * PT, shape = L.shape || "round";
  if (preview) {
    c.setFillColor(H("#E9E4DA"));
    c.rect(0, 0, pw, ph, 0, 1);
  }
  const total = start + items.length;
  slots.forEach(([x, y], i) => {
    const k = pg * per + i;
    const item = k < start ? null : items[k - start] ?? null;
    if (preview && !item) {
      c.setFillColor(k >= total ? H("#FFFFFF") : H("#F5F1EA"));
      c.drawPath(shapePath(c, x, y, w, h, shape), 0, 1);
      if (k < total) { // skipped ("already used") slot
        c.setStrokeColor(H("#C9BFAE"));
        c.setLineWidth(0.5);
        c.line(x + 6, y + 6, x + w - 6, y + h - 6);
      }
      return;
    }
    if (item) drawLabel(c, x, y, w, h, shape, item, S, k, fonts, preview);
    if (S.print_outlines || preview) {
      c.setStrokeColor(preview ? H("#BDB4A5") : H("#999999"));
      c.setLineWidth(0.4);
      c.drawPath(shapePath(c, x, y, w, h, shape), 1, 0);
    }
  });
}

/** Every font key the drawing will need for these settings. */
export function fontKeys(S) {
  return [...new Set([S.name_font, S.addr_font].filter(Boolean))];
}
