import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { readFile } from "../js/sheet.js";
import { DEFAULTS, withKeys, makeItems, buildPdf, lastName, sheetInfo } from "../js/engine.js";
import { LABELS, getLabel, customLabel } from "../js/labels.js";
import { THEMES, ICONS, DECOR } from "../js/render.js";
import { diskFonts, sampleBytes } from "./helpers.js";

const text = b => new TextDecoder("latin1").decode(b);
const sample = async () => withKeys(await readFile(sampleBytes(), "nice_list.csv"));
const settings = over => ({ ...DEFAULTS, filter_column: "Christmas Card", filter_mode: "flagged", ...over });

/** Check every xref offset points at its object, the way a PDF reader would. */
function checkXref(bytes) {
  const s = text(bytes);
  const start = +/startxref\n(\d+)/.exec(s)[1];
  assert.equal(s.slice(start, start + 4), "xref");
  const [, count] = /xref\n0 (\d+)/.exec(s.slice(start));
  const lines = s.slice(start).split("\n").slice(3, 2 + +count);
  lines.forEach((l, i) => assert.equal(s.slice(+l.slice(0, 10), +l.slice(0, 10) + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  return +count - 1;
}

function contentStreams(bytes) {
  const s = text(bytes), out = [];
  for (const m of s.matchAll(/<< \/Filter \/FlateDecode \/Length (\d+)[^>]*>>\nstream\n/g)) {
    const at = m.index + m[0].length;
    out.push(inflateSync(bytes.subarray(at, at + +m[1])).toString("latin1"));
  }
  return out;
}

test("filters by the Christmas Card column like the desktop app", async () => {
  const D = await sample();
  const items = makeItems(settings(), D);
  assert.equal(items.length, 6);
  assert.ok(!items.some(([n]) => n === "The Cookie Family"));
  assert.ok(!items.some(([n]) => n === "The Missing Address"));
});

test("overrides, name edits, copies and sorting", async () => {
  const D = await sample();
  const cookie = D.people.find(p => p.fields["Informal Name"] === "The Cookie Family");
  const santa = D.people.find(p => p.fields["Informal Name"] === "Santa Claus");
  const items = makeItems(settings({ overrides: { [cookie.key]: true }, name_edits: { [santa.key]: "Kris Kringle" }, copies: 2, sort: "name" }), D);
  assert.equal(items.length, 14);
  assert.equal(items.filter(([n]) => n === "Kris Kringle").length, 2);
  const names = items.filter((_, i) => i % 2 === 0).map(([n]) => lastName(n));
  assert.deepEqual(names, [...names].sort());
  assert.equal(lastName("The Elf Family"), "elf");
  assert.equal(lastName("Mrs. Claus"), "claus");
});

test("return address mode fills the rest of the sheet", async () => {
  const items = makeItems(settings({ mode: "return", start_pos: 5 }), null);
  assert.equal(items.length, 25);
  assert.deepEqual(items[0], ["The Elf Family", ["1 Candy Cane Lane", "North Pole, AK 99705"]]);
});

test("start position pushes labels onto another sheet", async () => {
  const D = await sample();
  assert.equal(sheetInfo(settings({ start_pos: 24 }), D).pages, 1);
  assert.equal(sheetInfo(settings({ start_pos: 25 }), D).pages, 2);
});

test("builds a well-formed PDF with embedded fonts and searchable text", async () => {
  const D = await sample();
  const r = await buildPdf(settings({ icon: "snowman", decor: "lights", tagline: "Merry & Bright" }), D, diskFonts());
  assert.equal(r.pages, 1);
  assert.equal(r.count, 6);
  assert.ok(text(r.bytes).startsWith("%PDF-1.4"));
  assert.ok(text(r.bytes).trimEnd().endsWith("%%EOF"));
  checkXref(r.bytes);
  const s = text(r.bytes);
  assert.match(s, /\/FontFile2 \d+ 0 R/);
  assert.match(s, /\/BaseFont \/MountainsofChristmas/);
  assert.match(s, /\/BaseFont \/Quicksand/);
  assert.match(s, /\/MediaBox \[0 0 612 792\]/);
  const streams = contentStreams(r.bytes);
  assert.ok(streams.some(c => c.includes("beginbfchar")), "ToUnicode map lets people search and copy the text");
  assert.ok(streams.some(c => / Tj ET/.test(c)), "page draws text");
});

test("every theme, picture and border draws without errors", async () => {
  const D = await sample();
  const fonts = diskFonts();
  for (const theme of Object.keys(THEMES)) {
    for (const icon of ["none", ...Object.keys(ICONS)]) {
      const r = await buildPdf(settings({ theme, icon, label_id: "avery-5163" }), D, fonts);
      assert.equal(r.count, 6);
    }
  }
  for (const decor of Object.keys(DECOR)) {
    for (const shape of ["round", "rect", "circle"]) {
      const r = await buildPdf(settings({ decor, label_id: "custom", custom: { ...DEFAULTS.custom, shape, w: 2, h: 2, cols: 3, rows: 4 } }), D, fonts);
      checkXref(r.bytes);
    }
  }
});

test("A4 stock makes A4 pages", async () => {
  const r = await buildPdf(settings({ label_id: "avery-a4-l7160" }), await sample(), diskFonts());
  assert.match(text(r.bytes), /\/MediaBox \[0 0 595.276 841.89\]/);
});

test("label catalog: every layout fits its page and ids are unique", () => {
  const ids = new Set();
  for (const L of LABELS) {
    assert.ok(!ids.has(L.id), L.id);
    ids.add(L.id);
    const right = L.left + (L.cols - 1) * L.hp + L.w, bottom = L.top + (L.rows - 1) * L.vp + L.h;
    assert.ok(right <= L.page[0] + 0.02, `${L.id} too wide`);
    assert.ok(bottom <= L.page[1] + 0.02, `${L.id} too tall`);
  }
  assert.equal(getLabel("nope").id, "avery-5160");
});

test("custom layouts survive blank or silly numbers", () => {
  const L = customLabel({ cols: "", rows: -4, w: "abc", h: 1, left: "", top: "" });
  assert.equal(L.cols, 3);
  assert.equal(L.rows, 1);
  assert.equal(L.w, 2.625);
  assert.ok(Number.isFinite(L.left) && Number.isFinite(L.top));
});
