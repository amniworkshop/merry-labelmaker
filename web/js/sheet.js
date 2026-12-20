// Reads the address list (CSV or XLSX) and figures out what's what.
// Ported from app/sheet.py. Everything happens in the browser.
import { readXlsxRows } from "./xlsx.js";

const NAME_HINTS = ["formal name", "informal name", "name", "full name", "recipient", "addressee", "family"];
const FIELD_HINTS = {
  address: ["address", "address 1", "address1", "street", "street address", "addr", "mailing address"],
  address2: ["address 2", "address2", "apt", "unit", "suite", "apt/unit"],
  city: ["city", "town"],
  state: ["state", "st", "province", "region"],
  zip: ["zip", "zip code", "zipcode", "postal", "postal code", "postcode"],
  country: ["country"],
};
const FALSY = new Set(["", "0", "no", "n", "false", "f", "-", "x-"]);

export const isSpreadsheet = name => /\.(xlsx|xlsm)$/i.test(name || "");
export const isAddressFile = name => /\.(csv|xlsx|xlsm)$/i.test(name || "");

/** Bytes of a .csv or .xlsx file -> rows of trimmed strings. */
export async function readRows(bytes, filename) {
  if (isSpreadsheet(filename)) return readXlsxRows(bytes);
  const text = new TextDecoder("utf-8").decode(bytes); // drops a leading BOM
  return parseCsv(text).map(r => r.map(c => c.trim()));
}

export async function readFile(bytes, filename) {
  return parseRows(await readRows(bytes, filename));
}

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", i = 0, quoted = false;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { quoted = true; i++; continue; }
    if (ch === ",") { row.push(field); field = ""; i++; continue; }
    if (ch === "\r" || ch === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += ch; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function find(headers, hints) {
  const low = headers.map(h => h.toLowerCase().trim());
  for (const hint of hints) if (low.includes(hint)) return headers[low.indexOf(hint)];
  for (const hint of hints) for (let i = 0; i < low.length; i++) if (low[i].includes(hint)) return headers[i];
  return null;
}

export function truthy(v) {
  v = (v || "").trim().toLowerCase();
  if (FALSY.has(v)) return false;
  const s = v.replace("$", "");
  // Python's float(): the whole string has to be a number
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s) || /^[+-]?(inf|infinity|nan)$/.test(s)) return parseFloat(s.replace(/infinity|inf/, "Infinity")) > 0;
  return true;
}

export function parseRows(rows) {
  // header = first row with at least 3 non-empty cells
  let hdrI = rows.findIndex(r => r.filter(c => c).length >= 3);
  if (hdrI < 0) hdrI = 0;
  const headers = (rows[hdrI] || []).map((h, i) => h || `Column ${i + 1}`);
  const width = headers.length;
  const body = rows.slice(hdrI + 1).map(r => [...r, ...Array(width).fill("")].slice(0, width));

  const names = headers.filter(h => ["name", "recipient", "addressee"].some(n => h.toLowerCase().includes(n)));
  const mapping = {};
  for (const [k, v] of Object.entries(FIELD_HINTS)) mapping[k] = find(headers, v);
  mapping.name = names[0] || find(headers, NAME_HINTS) || headers[0] || "";
  const used = new Set([...Object.values(mapping).filter(Boolean), ...names]);
  // "flag" columns: short-valued columns like "Christmas Card" with 1/x/yes values
  const flags = [];
  headers.forEach((h, hi) => {
    if (used.has(h)) return;
    const col = body.map(r => r[hi]).filter(Boolean);
    if (col.length && col.filter(c => c.length <= 4).length >= 0.8 * col.length) flags.push(h);
  });

  const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
  const people = [];
  let section = "";
  body.forEach((r, n) => {
    const filled = r.filter(Boolean);
    if (!filled.length) return;
    const rec = Object.fromEntries(headers.map(h => [h, r[idx[h]]]));
    const anyName = names.length ? names.some(x => rec[x]) : Boolean(rec[mapping.name]);
    const hasAddr = Boolean(mapping.address && rec[mapping.address]);
    // A row with exactly one filled cell (in a name column) and nothing else is a section header
    if (filled.length === 1 && anyName && !hasAddr) { section = filled[0]; return; }
    const label = rec[mapping.name] || names.map(x => rec[x]).find(Boolean) || "";
    if (/^\s*totals?\b/i.test(label) || /^\s*total\b/i.test(filled.join(" "))) return;
    people.push({ id: n, section: section || "Everyone", fields: rec, has_address: hasAddr });
  });
  return { headers, name_columns: names.length ? names : [mapping.name], mapping, flag_columns: flags, people };
}

export function addressLines(person, mapping, nameCol, upper = false) {
  const f = person.fields;
  const g = k => (mapping[k] ? (f[mapping[k]] || "").trim() : "");
  let name = (f[nameCol] || "").trim();
  if (!name) name = Object.entries(f).find(([k, v]) => k.toLowerCase().includes("name") && v)?.[1] || "";
  const street = g("address").split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);
  if (g("address2")) street.push(g("address2"));
  const city = g("city"), state = g("state");
  let zip = g("zip");
  if (/^\d+$/.test(zip) && zip.length < 5) zip = zip.padStart(5, "0"); // spreadsheets eat leading zeros (e.g. 02134)
  const stateZip = [state, zip].filter(Boolean).join(" ");
  const last = [city, stateZip].filter(Boolean).join(", ");
  let lines = [...street, ...(last ? [last] : [])];
  const country = g("country");
  if (country && !["us", "usa", "united states", "united states of america"].includes(country.toLowerCase())) lines.push(country);
  if (upper) lines = lines.map(l => l.toUpperCase());
  return [name, lines];
}

/** Stable key for a person, used for manual include/exclude and name edits. */
export function personKey(p, data) {
  const parts = data.name_columns.map(c => p.fields[c] || "");
  const addr = data.mapping.address;
  return [...parts, addr ? p.fields[addr] || "" : ""].join("|");
}

/** Pull the sheet id and tab id out of a Google Sheets link. */
export function sheetIds(url) {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(url || "");
  if (!m) return [null, null];
  const g = /[#&?]gid=(\d+)/.exec(url);
  return [m[1], g ? g[1] : null];
}

export function sheetExportUrl(url) {
  const [sid, gid] = sheetIds(url);
  if (!sid) return null;
  return `https://docs.google.com/spreadsheets/d/${sid}/export?format=csv` + (gid ? `&gid=${gid}` : "");
}
