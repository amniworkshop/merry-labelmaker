// Minimal .xlsx reader: values of the first worksheet as rows of strings.
// Uses the browser's built-in DecompressionStream, so no library is needed.

async function inflateRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const out = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Map of path -> async () => Uint8Array for every file in a zip. */
export function readZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("That .xlsx file looks damaged. Try saving it again, or export it as CSV.");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const files = new Map();
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    files.set(name, async () => {
      const ln = v.getUint16(local + 26, true), lx = v.getUint16(local + 28, true);
      const data = bytes.subarray(local + 30 + ln + lx, local + 30 + ln + lx + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error("That .xlsx uses a compression this page can't read. Try exporting it as CSV.");
    });
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? unxml(m[1]) : null;
};
const texts = xml => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join("");

function colIndex(ref) {
  const letters = /^[A-Z]+/.exec(ref || "")?.[0];
  if (!letters) return null;
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function numberText(s) {
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : s;
}

export async function readXlsxRows(bytes) {
  const zip = readZip(bytes);
  const dec = new TextDecoder();
  const text = async path => (zip.has(path) ? dec.decode(await zip.get(path)()) : null);

  // First sheet in workbook order
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wb = await text("xl/workbook.xml");
  const rels = await text("xl/_rels/workbook.xml.rels");
  if (wb && rels) {
    const first = /<sheet\b[^>]*>/.exec(wb)?.[0];
    const rid = first && (attr(first, "r:id") || attr(first, "[a-z]+:id"));
    const rel = rid && [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(r => attr(r, "Id") === rid);
    const target = rel && attr(rel, "Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
  }
  const sheet = await text(sheetPath);
  if (!sheet) throw new Error("I couldn't find a worksheet in that .xlsx file.");
  const ssXml = await text("xl/sharedStrings.xml");
  const shared = ssXml ? [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1])) : [];

  const rows = [];
  let maxCol = 0;
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rnum = parseInt(attr(rm[0].slice(0, rm[0].indexOf(">") + 1), "r"), 10);
    const r = Number.isFinite(rnum) ? rnum - 1 : rows.length;
    const row = [];
    let next = 0;
    for (const cm of (rm[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = "<c" + cm[1] + ">";
      const ci = colIndex(attr(tag, "r")) ?? next;
      next = ci + 1;
      const t = attr(tag, "t"), inner = cm[2] || "";
      const vRaw = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      const v = vRaw == null ? null : unxml(vRaw);
      let val = "";
      if (t === "s") val = v == null ? "" : shared[+v] ?? "";
      else if (t === "inlineStr") val = texts(inner);
      else if (t === "b") val = v === "1" ? "True" : v === "0" ? "False" : v ?? "";
      else if (t === "str" || t === "e") val = v ?? "";
      else val = v == null ? "" : numberText(v);
      row[ci] = val.trim();
      maxCol = Math.max(maxCol, ci + 1);
    }
    rows[r] = row;
  }
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    out.push(Array.from({ length: maxCol }, (_, j) => row[j] ?? ""));
  }
  return out;
}
