// Font catalog and loader. Bundled fonts come from ./fonts/ next to the page.
// Each font file is fetched once and used twice: as a CSS FontFace for the
// on-screen preview, and as a TTFont for measuring and embedding in the PDF.
import { TTFont } from "./ttf.js";

export const CATEGORIES = {
  "Festive": ["Mountains of Christmas", "Mountains of Christmas Bold", "Snowburst One", "Emilys Candy",
    "Henny Penny", "Berkshire Swash", "Lobster", "Luckiest Guy", "Chewy", "Cinzel Decorative",
    "Cinzel Decorative Bold", "Oleo Script"],
  "Script": ["Great Vibes", "Pacifico", "Dancing Script", "Satisfy", "Sacramento", "Parisienne", "Allura",
    "Alex Brush", "Pinyon Script", "Tangerine Bold", "Cookie", "Courgette", "Kaushan Script",
    "Yesteryear", "Rochester", "Sofia", "Marck Script"],
  "Handwritten": ["Caveat", "Kalam", "Patrick Hand", "Amatic SC Bold", "Handlee", "Indie Flower",
    "Shadows Into Light", "Gloria Hallelujah", "Architects Daughter"],
  "Clean & Readable": ["Quicksand", "Comfortaa", "Nunito", "Fredoka", "Sniglet", "Playfair Display",
    "Josefin Sans", "Lora", "Special Elite"],
};
export const FALLBACK = "b:Quicksand";
const fileKey = name => name.replace(/ /g, "");

/** Bundled fonts that exist in `available` (a set of file stems), as [{key, name, category}]. */
export function bundledCatalog(available) {
  const out = [];
  for (const [category, names] of Object.entries(CATEGORIES)) {
    for (const name of names) if (!available || available.has(fileKey(name))) out.push({ key: "b:" + fileKey(name), name, category });
  }
  return out;
}

export class FontBook {
  constructor(base = "fonts/") {
    this.base = base;
    this.catalog = [];
    this.loaded = new Map();  // key -> TTFont
    this.pending = new Map(); // key -> Promise<TTFont>
    this.local = new Map();   // key -> FontData (Local Font Access)
    this.families = new Map(); // TTFont -> CSS family
  }

  async init() {
    let available = null;
    try {
      const r = await fetch(this.base + "fonts.json");
      if (r.ok) available = new Set(await r.json());
    } catch { /* fall back to the full list */ }
    this.catalog = bundledCatalog(available);
    return this.catalog;
  }

  family(key) { return "ml_" + key.replace(/[^a-z0-9]/gi, ""); }
  cssFamily = font => `"${this.families.get(font) || "UI"}", sans-serif`;

  async _bytes(key) {
    if (key.startsWith("b:")) {
      const r = await fetch(this.base + encodeURIComponent(key.slice(2)) + ".ttf");
      if (!r.ok) throw new Error(`Font ${key} is missing`);
      return r.arrayBuffer();
    }
    if (key.startsWith("l:") && this.local.has(key)) return (await this.local.get(key).blob()).arrayBuffer();
    throw new Error(`Font ${key} is not available`);
  }

  /** Load a font (once). Falls back to Quicksand if it can't be used. */
  load(key) {
    key = key || FALLBACK;
    if (this.loaded.has(key)) return Promise.resolve(this.loaded.get(key));
    if (!this.pending.has(key)) {
      const name = this.catalog.find(f => f.key === key)?.name || key.slice(2);
      const p = (async () => {
        const buf = await this._bytes(key);
        const font = new TTFont(buf, name);
        if (typeof FontFace !== "undefined" && typeof document !== "undefined") {
          const fam = this.family(key);
          const face = new FontFace(fam, buf.slice(0));
          await face.load();
          document.fonts.add(face);
          this.families.set(font, fam);
        }
        this.loaded.set(key, font);
        return font;
      })().catch(err => {
        console.warn(err);
        this.pending.delete(key);
        if (key === FALLBACK) throw err;
        return this.load(FALLBACK).then(f => { this.loaded.set(key, f); return f; });
      });
      this.pending.set(key, p);
    }
    return this.pending.get(key);
  }

  async loadAll(keys) { await Promise.all(keys.map(k => this.load(k))); }

  /** Synchronous lookup for drawing; call loadAll first. */
  get = key => this.loaded.get(key || FALLBACK) || this.loaded.get(FALLBACK);

  /** Chrome and Edge can share the computer's installed fonts, with permission. */
  static canUseLocal() { return typeof window !== "undefined" && "queryLocalFonts" in window; }

  async addLocalFonts() {
    const fonts = await window.queryLocalFonts();
    const seen = new Set(this.catalog.map(f => f.name.toLowerCase()));
    const skip = /symbol|wingding|webding|marlett|mt extra|holomdl|segmdl|emoji|assets|fluent/i;
    const added = [];
    for (const fd of fonts) {
      if (!/^(regular|normal|book|roman)$/i.test(fd.style || "")) continue;
      const name = fd.family;
      if (!name || skip.test(name) || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const key = "l:" + fd.postscriptName;
      this.local.set(key, fd);
      added.push({ key, name, category: "On this computer" });
    }
    added.sort((a, b) => a.name.localeCompare(b.name));
    this.catalog = [...this.catalog.filter(f => !f.key.startsWith("l:")), ...added];
    return added.length;
  }

  /** Check a local font is TrueType we can embed (not CFF/OpenType or a collection). */
  async usable(key) {
    try { await this.load(key); return this.loaded.get(key) !== this.loaded.get(FALLBACK) || key === FALLBACK; } catch { return false; }
  }
}
