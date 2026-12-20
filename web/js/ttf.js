// Reads just enough of a TrueType font to measure text and embed it in a PDF.
// Metrics follow ReportLab: widths from hmtx, ascent/descent from OS/2 sTypo*.

export class TTFont {
  constructor(buffer, name = "Font") {
    this.name = name;
    this.bytes = new Uint8Array(buffer);
    const v = new DataView(buffer instanceof ArrayBuffer ? buffer : this.bytes.buffer);
    this.v = v;
    const tag = v.getUint32(0);
    if (tag !== 0x00010000 && tag !== 0x74727565) throw new Error(`${name} is not a TrueType font`);
    const n = v.getUint16(4);
    this.tables = {};
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 16;
      const t = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
      this.tables[t] = { offset: v.getUint32(o + 8), length: v.getUint32(o + 12) };
    }
    for (const t of ["head", "hhea", "hmtx", "maxp", "cmap"]) {
      if (!this.tables[t]) throw new Error(`${name} is missing its ${t} table`);
    }
    const head = this.tables.head.offset;
    this.unitsPerEm = v.getUint16(head + 18);
    const k = 1000 / this.unitsPerEm;
    this.bbox = [v.getInt16(head + 36), v.getInt16(head + 38), v.getInt16(head + 40), v.getInt16(head + 42)].map(x => Math.round(x * k));
    const hhea = this.tables.hhea.offset;
    const numHMetrics = v.getUint16(hhea + 34);
    this.numGlyphs = v.getUint16(this.tables.maxp.offset + 4);
    const os2 = this.tables["OS/2"];
    if (os2) {
      this.ascent = v.getInt16(os2.offset + 68) * k;
      this.descent = v.getInt16(os2.offset + 70) * k;
      this.capHeight = v.getUint16(os2.offset) > 1 ? v.getInt16(os2.offset + 88) * k : this.ascent;
    } else {
      this.ascent = this.bbox[3];
      this.descent = this.bbox[1];
      this.capHeight = this.ascent;
    }
    // advance widths in 1/1000 em
    const hmtx = this.tables.hmtx.offset;
    this.widths = new Float64Array(this.numGlyphs);
    let last = 0;
    for (let g = 0; g < this.numGlyphs; g++) {
      if (g < numHMetrics) last = v.getUint16(hmtx + g * 4);
      this.widths[g] = last * k;
    }
    this.cmap = this._readCmap();
  }

  _readCmap() {
    const v = this.v, base = this.tables.cmap.offset;
    const n = v.getUint16(base + 2);
    let best = null, bestScore = -1;
    for (let i = 0; i < n; i++) {
      const pid = v.getUint16(base + 4 + i * 8), eid = v.getUint16(base + 6 + i * 8);
      const off = base + v.getUint32(base + 8 + i * 8);
      const fmt = v.getUint16(off);
      let score = -1;
      if (fmt === 12 && (pid === 3 && eid === 10 || pid === 0)) score = 3;
      else if (fmt === 4 && pid === 3 && eid === 1) score = 2;
      else if (fmt === 4 && pid === 0) score = 1;
      else if (fmt === 4 && pid === 3 && eid === 0) score = 0; // symbol fonts
      if (score > bestScore) { best = off; bestScore = score; }
    }
    const map = new Map();
    if (best == null) return map;
    const fmt = v.getUint16(best);
    if (fmt === 4) {
      const segX2 = v.getUint16(best + 6);
      const ends = best + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = v.getUint16(ends + s), start = v.getUint16(starts + s);
        const delta = v.getInt16(deltas + s), ro = v.getUint16(ranges + s);
        for (let c = start; c <= end && c !== 0xFFFF; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xFFFF;
          else {
            g = v.getUint16(ranges + s + ro + (c - start) * 2);
            if (g) g = (g + delta) & 0xFFFF;
          }
          if (g) map.set(c, g);
        }
      }
    } else if (fmt === 12) {
      const groups = v.getUint32(best + 12);
      for (let i = 0; i < groups; i++) {
        const o = best + 16 + i * 12;
        const s = v.getUint32(o), e = v.getUint32(o + 4), g0 = v.getUint32(o + 8);
        for (let c = s; c <= e; c++) map.set(c, g0 + (c - s));
      }
    }
    return map;
  }

  glyph(cp) { return this.cmap.get(cp) || 0; }

  /** Width of text at size 1 (points), no kerning — same as ReportLab's stringWidth. */
  width(text) {
    let w = 0;
    for (const ch of text) w += this.widths[this.glyph(ch.codePointAt(0))];
    return w / 1000;
  }
}
