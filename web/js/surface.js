// A small drawing API shaped like ReportLab's canvas (points, y up), with two
// back ends: PdfSurface writes a real PDF, CanvasSurface paints an HTML canvas
// for the on-screen preview. render.js draws through this API only, so the
// preview and the printed PDF come from the same drawing code.

const KAPPA = 0.5522847498;

// ------------------------------------------------------------------ colors
export function H(hex, alpha = 1) {
  const h = hex.replace("#", "");
  const n = parseInt(h.slice(0, 6), 16);
  return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255, a: alpha };
}
export const rgba = (r, g, b, a = 1) => ({ r, g, b, a });

/** f<1 darkens, f>1 lightens toward white. */
export function shade(hex, f) {
  const c = H(hex);
  let r, g, b;
  if (f <= 1) [r, g, b] = [c.r * f, c.g * f, c.b * f];
  else {
    const t = f - 1;
    [r, g, b] = [c.r + (1 - c.r) * t, c.g + (1 - c.g) * t, c.b + (1 - c.b) * t];
  }
  return rgba(Math.min(r, 1), Math.min(g, 1), Math.min(b, 1));
}

// ------------------------------------------------------------------ paths
export class Path {
  constructor() { this.ops = []; }
  moveTo(x, y) { this.ops.push(["M", x, y]); return this; }
  lineTo(x, y) { this.ops.push(["L", x, y]); return this; }
  curveTo(x1, y1, x2, y2, x3, y3) { this.ops.push(["C", x1, y1, x2, y2, x3, y3]); return this; }
  close() { this.ops.push(["Z"]); return this; }
  rect(x, y, w, h) {
    return this.moveTo(x, y).lineTo(x + w, y).lineTo(x + w, y + h).lineTo(x, y + h).close();
  }
  /** Ellipse inside the box (x, y, w, h). */
  ellipse(x, y, w, h) {
    const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, kx = rx * KAPPA, ky = ry * KAPPA;
    return this.moveTo(cx + rx, cy)
      .curveTo(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry)
      .curveTo(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy)
      .curveTo(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry)
      .curveTo(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy)
      .close();
  }
  circle(cx, cy, r) { return this.ellipse(cx - r, cy - r, 2 * r, 2 * r); }
  roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    if (!r) return this.rect(x, y, w, h);
    const k = r * KAPPA;
    return this.moveTo(x + r, y)
      .lineTo(x + w - r, y).curveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r)
      .lineTo(x + w, y + h - r).curveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h)
      .lineTo(x + r, y + h).curveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r)
      .lineTo(x, y + r).curveTo(x, y + r - k, x + r - k, y, x + r, y)
      .close();
  }
  /** Elliptical arc in the box (x1,y1)-(x2,y2), angles in degrees (counter-clockwise). */
  arc(x1, y1, x2, y2, startAng = 0, extent = 90) {
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
    const n = Math.max(1, Math.ceil(Math.abs(extent) / 90));
    const step = (extent / n) * Math.PI / 180;
    const k = (4 / 3) * Math.tan(step / 4);
    let a = startAng * Math.PI / 180;
    this.moveTo(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
    for (let i = 0; i < n; i++) {
      const b = a + step;
      const [c0, s0, c1, s1] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      this.curveTo(cx + rx * (c0 - k * s0), cy + ry * (s0 + k * c0),
        cx + rx * (c1 + k * s1), cy + ry * (s1 - k * c1),
        cx + rx * c1, cy + ry * s1);
      a = b;
    }
    return this;
  }
}

// ------------------------------------------------------------------ shared surface
class Surface {
  constructor() {
    this.st = { fill: rgba(0, 0, 0), stroke: rgba(0, 0, 0), alphaMul: 1, font: null, size: 12 };
    this.stack = [];
  }
  beginPath() { return new Path(); }
  saveState() { this.stack.push({ ...this.st }); this._save(); }
  restoreState() { this.st = this.stack.pop(); this._restore(); }
  /** Multiply the alpha of every color set from now until restoreState (for faded "ghost" icons). */
  setAlphaMultiplier(a) { this.st.alphaMul = a; }
  setFillColor(c) { this.st.fill = { ...c, a: (c.a ?? 1) * this.st.alphaMul }; this._fill(this.st.fill); }
  setStrokeColor(c) { this.st.stroke = { ...c, a: (c.a ?? 1) * this.st.alphaMul }; this._stroke(this.st.stroke); }
  setFont(font, size) { this.st.font = font; this.st.size = size; }

  rect(x, y, w, h, stroke = 1, fill = 0) { this.drawPath(new Path().rect(x, y, w, h), stroke, fill); }
  circle(x, y, r, stroke = 1, fill = 0) { this.drawPath(new Path().circle(x, y, r), stroke, fill); }
  ellipse(x1, y1, x2, y2, stroke = 1, fill = 0) { this.drawPath(new Path().ellipse(x1, y1, x2 - x1, y2 - y1), stroke, fill); }
  roundRect(x, y, w, h, r, stroke = 1, fill = 0) { this.drawPath(new Path().roundRect(x, y, w, h, r), stroke, fill); }
  line(x1, y1, x2, y2) { this.drawPath(new Path().moveTo(x1, y1).lineTo(x2, y2), 1, 0); }

  stringWidth(text) { return this.st.font.width(text) * this.st.size; }
  drawString(x, y, text) { if (text) this._text(x, y, text); }
  drawCentredString(x, y, text) { this.drawString(x - this.stringWidth(text) / 2, y, text); }
  drawRightString(x, y, text) { this.drawString(x - this.stringWidth(text), y, text); }
}

// ------------------------------------------------------------------ canvas back end
export class CanvasSurface extends Surface {
  /** Draws a page of pw x ph points onto ctx at `scale` pixels per point. */
  constructor(ctx, ph, scale, fontFamily) {
    super();
    this.ctx = ctx;
    this.fontFamily = fontFamily; // font -> CSS family name
    ctx.setTransform(scale, 0, 0, -scale, 0, ph * scale);
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
    ctx.lineWidth = 1;
    ctx.fontKerning = "none";
  }
  _css(c) { return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${c.a})`; }
  _save() { this.ctx.save(); }
  _restore() { this.ctx.restore(); }
  _fill(c) { this.ctx.fillStyle = this._css(c); }
  _stroke(c) { this.ctx.strokeStyle = this._css(c); }
  translate(x, y) { this.ctx.translate(x, y); }
  rotate(deg) { this.ctx.rotate(deg * Math.PI / 180); }
  scale(sx, sy) { this.ctx.scale(sx, sy); }
  setLineWidth(w) { this.ctx.lineWidth = w; }
  setLineCap(n) { this.ctx.lineCap = ["butt", "round", "square"][n] || "butt"; }
  setDash(on, off) { this.ctx.setLineDash(on == null ? [] : [on, off ?? on]); }
  _p2d(p) {
    const q = new Path2D();
    for (const o of p.ops) {
      if (o[0] === "M") q.moveTo(o[1], o[2]);
      else if (o[0] === "L") q.lineTo(o[1], o[2]);
      else if (o[0] === "C") q.bezierCurveTo(o[1], o[2], o[3], o[4], o[5], o[6]);
      else q.closePath();
    }
    return q;
  }
  drawPath(p, stroke = 1, fill = 0) {
    const q = this._p2d(p);
    if (fill) this.ctx.fill(q);
    if (stroke) this.ctx.stroke(q);
  }
  clipPath(p) { this.ctx.clip(this._p2d(p)); }
  _text(x, y, text) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, -1);
    ctx.font = `${this.st.size}px ${this.fontFamily(this.st.font)}`;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ PDF back end
const enc = new TextEncoder();
const num = n => {
  if (!Number.isFinite(n)) return "0";
  const s = (Math.round(n * 1000) / 1000).toString();
  return s === "-0" ? "0" : s;
};
const pdfString = s => "(" + s.replace(/[\\()]/g, m => "\\" + m).replace(/[^\x20-\x7e]/g, "") + ")";

async function deflate(bytes) {
  const cs = new CompressionStream("deflate");
  const out = new Blob([bytes]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export class PdfSurface extends Surface {
  constructor({ title = "", author = "" } = {}) {
    super();
    this.title = title;
    this.author = author;
    this.pages = [];   // {w, h, ops: []}
    this.fonts = new Map();   // TTFont -> {res, used: Map(gid -> codepoint)}
    this.gstates = new Map(); // "f0.5" -> name
    this.page = null;
  }
  addPage(w, h) {
    this.page = { w, h, ops: [] };
    this.pages.push(this.page);
    this.st = { fill: rgba(0, 0, 0), stroke: rgba(0, 0, 0), alphaMul: 1, font: null, size: 12 };
    this.stack = [];
  }
  _op(s) { this.page.ops.push(s); }
  _save() { this._op("q"); }
  _restore() { this._op("Q"); }
  _gs(kind, a) {
    const key = kind + num(a);
    if (!this.gstates.has(key)) this.gstates.set(key, "GS" + this.gstates.size);
    return this.gstates.get(key);
  }
  _fill(c) { this._op(`${num(c.r)} ${num(c.g)} ${num(c.b)} rg /${this._gs("ca", c.a)} gs`); }
  _stroke(c) { this._op(`${num(c.r)} ${num(c.g)} ${num(c.b)} RG /${this._gs("CA", c.a)} gs`); }
  translate(x, y) { this._op(`1 0 0 1 ${num(x)} ${num(y)} cm`); }
  rotate(deg) {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    this._op(`${num(c)} ${num(s)} ${num(-s)} ${num(c)} 0 0 cm`);
  }
  scale(sx, sy) { this._op(`${num(sx)} 0 0 ${num(sy)} 0 0 cm`); }
  setLineWidth(w) { this._op(`${num(w)} w`); }
  setLineCap(n) { this._op(`${n} J`); }
  setDash(on, off) { this._op(on == null ? "[] 0 d" : `[${num(on)} ${num(off ?? on)}] 0 d`); }
  _path(p) {
    for (const o of p.ops) {
      if (o[0] === "M") this._op(`${num(o[1])} ${num(o[2])} m`);
      else if (o[0] === "L") this._op(`${num(o[1])} ${num(o[2])} l`);
      else if (o[0] === "C") this._op(o.slice(1).map(num).join(" ") + " c");
      else this._op("h");
    }
  }
  drawPath(p, stroke = 1, fill = 0) {
    this._path(p);
    this._op(fill && stroke ? "B" : fill ? "f" : stroke ? "S" : "n");
  }
  clipPath(p) { this._path(p); this._op("W n"); }
  _text(x, y, text) {
    const font = this.st.font;
    if (!this.fonts.has(font)) this.fonts.set(font, { res: "F" + (this.fonts.size + 1), used: new Map() });
    const f = this.fonts.get(font);
    let hex = "";
    for (const ch of text) {
      const cp = ch.codePointAt(0), g = font.glyph(cp);
      if (!f.used.has(g)) f.used.set(g, cp);
      hex += g.toString(16).padStart(4, "0");
    }
    this._op(`BT /${f.res} ${num(this.st.size)} Tf ${num(x)} ${num(y)} Td <${hex}> Tj ET`);
  }

  /** Finish the document and return its bytes. */
  async save() {
    const objs = []; // index = object number - 1; each is string or {dict, data}
    const add = o => { objs.push(o); return objs.length; };
    const stream = async (dict, bytes, extra = "") => {
      const z = await deflate(bytes);
      return add({ head: `<< ${dict ? dict + " " : ""}/Filter /FlateDecode /Length ${z.length}${extra} >>`, data: z });
    };

    const catalog = add(null), pagesObj = add(null), resources = add(null);
    const fontRefs = [];
    for (const [font, f] of this.fonts) {
      const base = (font.name || "Font").replace(/[^A-Za-z0-9]/g, "") || "Font";
      const file = await stream("", font.bytes, ` /Length1 ${font.bytes.length}`);
      const fd = add(`<< /Type /FontDescriptor /FontName /${base} /Flags 32 /FontBBox [${font.bbox.join(" ")}] ` +
        `/ItalicAngle 0 /Ascent ${num(font.ascent)} /Descent ${num(font.descent)} /CapHeight ${num(font.capHeight)} ` +
        `/StemV 80 /FontFile2 ${file} 0 R >>`);
      const gids = [...f.used.keys()].sort((a, b) => a - b);
      const W = gids.map(g => `${g} [${num(font.widths[g])}]`).join(" ");
      const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} ` +
        `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
        `/FontDescriptor ${fd} 0 R /DW 1000 /W [${W}] /CIDToGIDMap /Identity >>`);
      const hex4 = n => n.toString(16).padStart(4, "0");
      const utf16 = cp => cp > 0xFFFF
        ? hex4(0xD800 + ((cp - 0x10000) >> 10)) + hex4(0xDC00 + ((cp - 0x10000) & 0x3FF))
        : hex4(cp);
      let cmap = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n" +
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n" +
        "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
      for (let i = 0; i < gids.length; i += 100) {
        const chunk = gids.slice(i, i + 100);
        cmap += `${chunk.length} beginbfchar\n` + chunk.map(g => `<${hex4(g)}> <${utf16(f.used.get(g))}>`).join("\n") + "\nendbfchar\n";
      }
      cmap += "endcmap\nCMapName currentdict /CIDInit /ProcSet findresource pop end\nend\n";
      const tu = await stream("", enc.encode(cmap));
      const type0 = add(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H ` +
        `/DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
      fontRefs.push(`/${f.res} ${type0} 0 R`);
    }
    const gs = [...this.gstates].map(([k, name]) => `/${name} << /Type /ExtGState /${k.slice(0, 2)} ${k.slice(2)} >>`);
    objs[resources - 1] = `<< /ProcSet [/PDF /Text] /Font << ${fontRefs.join(" ")} >> /ExtGState << ${gs.join(" ")} >> >>`;

    const kids = [];
    for (const pg of this.pages) {
      const content = await stream("", enc.encode(pg.ops.join("\n")));
      kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${num(pg.w)} ${num(pg.h)}] ` +
        `/Resources ${resources} 0 R /Contents ${content} 0 R >>`));
    }
    objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
    const info = add(`<< /Title ${pdfString(this.title)} /Author ${pdfString(this.author)} /Producer (Merry Labelmaker) >>`);

    const chunks = [];
    let len = 0;
    const push = b => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); len += u.length; };
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const offsets = [];
    objs.forEach((o, i) => {
      offsets.push(len);
      if (typeof o === "string") push(`${i + 1} 0 obj\n${o}\nendobj\n`);
      else { push(`${i + 1} 0 obj\n${o.head}\nstream\n`); push(o.data); push("\nendstream\nendobj\n"); }
    });
    const xref = len;
    push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
    push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
