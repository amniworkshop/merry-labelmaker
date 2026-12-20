import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv, parseRows, readFile, addressLines, truthy, sheetIds, sheetExportUrl, personKey } from "../js/sheet.js";
import { readXlsxRows } from "../js/xlsx.js";
import { sampleBytes } from "./helpers.js";

const fixture = name => new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));

test("parseCsv handles quotes, doubled quotes, newlines and CRLF", () => {
  const rows = parseCsv('a,b,c\r\n"1, 2","say ""hi""","line\nbreak"\r\nx,,z');
  assert.deepEqual(rows, [["a", "b", "c"], ["1, 2", 'say "hi"', "line\nbreak"], ["x", "", "z"]]);
});

test("the sample list finds names, sections, the card column and the missing address", async () => {
  const d = await readFile(sampleBytes(), "nice_list.csv");
  assert.deepEqual(d.name_columns, ["Informal Name", "Formal Name"]);
  assert.deepEqual(d.flag_columns, ["Christmas Card"]);
  assert.equal(d.mapping.address, "Address");
  assert.equal(d.mapping.zip, "Zip");
  assert.equal(d.people.length, 8);
  assert.equal(d.people[0].section, "The Kringle Family");
  assert.equal(d.people.find(p => p.fields["Informal Name"] === "The Snow Family").section, "Neighbors");
  assert.equal(d.people.filter(p => !p.has_address).length, 1);
});

test("a byte-order mark does not end up in the first header", async () => {
  const bom = new Uint8Array([0xEF, 0xBB, 0xBF, ...new TextEncoder().encode("Name,Address,City\nA,1 Main,Town\n")]);
  const d = await readFile(bom, "x.csv");
  assert.equal(d.headers[0], "Name");
});

test("totals rows are skipped", () => {
  const d = parseRows([["Name", "Address", "City"], ["A", "1 Main", "Town"], ["Total", "", "3"]]);
  assert.equal(d.people.length, 1);
});

test("address lines restore lost leading zeros and add foreign countries", () => {
  const mapping = { address: "Address", city: "City", state: "State", zip: "Zip", country: "Country" };
  const p = { fields: { Name: "The Pines", Address: "77 Evergreen Ave\nApt 2", City: "Holly", State: "ME", Zip: "4001", Country: "USA" } };
  assert.deepEqual(addressLines(p, mapping, "Name"), ["The Pines", ["77 Evergreen Ave", "Apt 2", "Holly, ME 04001"]]);
  p.fields.Country = "Canada";
  assert.deepEqual(addressLines(p, mapping, "Name", true)[1].at(-1), "CANADA");
});

test("truthy treats yes/true/x/1 as yes", () => {
  for (const v of ["yes", "x", "1", "$5", "TRUE", "True"]) assert.equal(truthy(v), true, v);
  for (const v of ["", "no", "0", "false", "-", "x-", " N ", "$0", "-3"]) assert.equal(truthy(v), false, v);
});

test("xlsx: first sheet, numbers, booleans, and padding", async () => {
  const rows = await readXlsxRows(fixture("nice_list.xlsx"));
  assert.deepEqual(rows[0], ["Informal Name", "Formal Name", "Address", "City", "State", "Zip", "Christmas Card"]);
  assert.ok(rows.every(r => r.length === 7));
  const pine = rows.find(r => r[0] === "The Pine Family");
  assert.equal(pine[5], "4001");
  assert.equal(pine[6], "True");
  assert.ok(!rows.flat().includes("This second sheet should be ignored"));
});

test("xlsx reads the first sheet like a spreadsheet app shows it", async () => {
  const d = await readFile(fixture("nice_list.xlsx"), "nice_list.xlsx");
  assert.equal(d.people.length, 8);
  assert.deepEqual(d.people.map(p => p.fields.Zip), ["99705", "99705", "99705", "99705", "5001", "97001", "4001", "yes"]);
  assert.deepEqual(d.people.map(p => p.fields["Christmas Card"]), ["True", "True", "True", "True", "True", "False", "True", ""]);
});

test("Google Sheets links turn into CSV export links", () => {
  assert.deepEqual(sheetIds("https://docs.google.com/spreadsheets/d/abc_DEF-123/edit#gid=42"), ["abc_DEF-123", "42"]);
  assert.equal(sheetExportUrl("https://docs.google.com/spreadsheets/d/abc/edit"), "https://docs.google.com/spreadsheets/d/abc/export?format=csv");
  assert.equal(sheetExportUrl("https://example.com/not-a-sheet"), null);
});

test("person keys are stable across reloads", async () => {
  const a = await readFile(sampleBytes(), "nice_list.csv"), b = await readFile(sampleBytes(), "nice_list.csv");
  assert.deepEqual(a.people.map(p => personKey(p, a)), b.people.map(p => personKey(p, b)));
});

test("the starter template fills every column and both sections", async () => {
  const bytes = new Uint8Array(readFileSync(new URL("../../samples/address_template.csv", import.meta.url)));
  const d = await readFile(bytes, "address_template.csv");
  assert.ok(Object.values(d.mapping).every(Boolean), JSON.stringify(d.mapping));
  assert.deepEqual(d.flag_columns, ["Christmas Card"]);
  assert.deepEqual(d.people.map(p => p.section), ["Family", "Friends", "Friends"]);
  assert.ok(d.people.every(p => p.has_address));
});
