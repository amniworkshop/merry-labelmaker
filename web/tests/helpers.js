// Test helpers: load bundled fonts from disk instead of over HTTP.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TTFont } from "../js/ttf.js";
import { FALLBACK } from "../js/fonts.js";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export function diskFonts() {
  const loaded = new Map();
  const book = {
    async loadAll(keys) {
      for (const key of [FALLBACK, ...keys.filter(Boolean)]) {
        if (loaded.has(key)) continue;
        const path = ROOT + "fonts/" + key.slice(2) + ".ttf";
        loaded.set(key, existsSync(path) ? new TTFont(readFileSync(path).buffer.slice(0), key.slice(2)) : null);
      }
    },
    get: key => loaded.get(key) || loaded.get(FALLBACK),
    cssFamily: () => "sans-serif",
  };
  return book;
}

export const sampleBytes = () => new Uint8Array(readFileSync(ROOT + "samples/nice_list.csv"));
