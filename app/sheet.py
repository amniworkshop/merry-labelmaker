"""Read the address list (CSV or XLSX) and figure out what's what."""
import csv
import io
import re

NAME_HINTS = ["formal name", "informal name", "name", "full name", "recipient", "addressee", "family"]
FIELD_HINTS = {
    "address": ["address", "address 1", "address1", "street", "street address", "addr", "mailing address"],
    "address2": ["address 2", "address2", "apt", "unit", "suite", "apt/unit"],
    "city": ["city", "town"],
    "state": ["state", "st", "province", "region"],
    "zip": ["zip", "zip code", "zipcode", "postal", "postal code", "postcode"],
    "country": ["country"],
}
FALSY = {"", "0", "no", "n", "false", "f", "-", "x-"}


def read_file(data: bytes, filename: str):
    if filename.lower().endswith((".xlsx", ".xlsm")):
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.worksheets[0]
        rows = [["" if v is None else str(v).strip() for v in r] for r in ws.iter_rows(values_only=True)]
    else:
        text = data.decode("utf-8-sig", errors="replace")
        rows = [[c.strip() for c in r] for r in csv.reader(io.StringIO(text))]
    return parse_rows(rows)


def _find(headers, hints):
    low = [h.lower().strip() for h in headers]
    for hint in hints:
        if hint in low:
            return headers[low.index(hint)]
    for hint in hints:
        for i, h in enumerate(low):
            if hint in h:
                return headers[i]
    return None


def truthy(v):
    v = (v or "").strip().lower()
    if v in FALSY:
        return False
    try:
        return float(v.replace("$", "")) > 0
    except ValueError:
        return True


def parse_rows(rows):
    # header = first row with at least 3 non-empty cells
    hdr_i = next((i for i, r in enumerate(rows) if sum(1 for c in r if c) >= 3), 0)
    headers = [h or f"Column {i + 1}" for i, h in enumerate(rows[hdr_i])]
    width = len(headers)
    body = [(r + [""] * width)[:width] for r in rows[hdr_i + 1:]]

    names = [h for h in headers if any(n in h.lower() for n in ("name", "recipient", "addressee"))]
    mapping = {k: _find(headers, v) for k, v in FIELD_HINTS.items()}
    mapping["name"] = names[0] if names else _find(headers, NAME_HINTS) or headers[0]
    used = set(v for v in mapping.values() if v) | set(names)
    # "flag" columns: short-valued columns like "Christmas Card" with 1/x/yes values
    flags = []
    for h in headers:
        if h in used:
            continue
        col = [r[headers.index(h)] for r in body if r[headers.index(h)]]
        if col and sum(len(c) <= 4 for c in col) >= 0.8 * len(col):
            flags.append(h)

    idx = {h: i for i, h in enumerate(headers)}
    people, section = [], ""
    for n, r in enumerate(body):
        filled = [c for c in r if c]
        if not filled:
            continue
        rec = {h: r[idx[h]] for h in headers}
        any_name = any(rec[x] for x in names) if names else bool(rec[mapping["name"]])
        has_addr = bool(mapping["address"] and rec[mapping["address"]])
        # A row with exactly one filled cell (in a name column) and nothing else is a section header
        if len(filled) == 1 and any_name and not has_addr:
            section = filled[0]
            continue
        label = rec.get(mapping["name"], "") or next((rec[x] for x in names if rec[x]), "")
        if re.match(r"^\s*totals?\b", label, re.I) or re.match(r"^\s*total\b", " ".join(filled), re.I):
            continue
        people.append({
            "id": n,
            "section": section or "Everyone",
            "fields": rec,
            "has_address": has_addr,
        })
    return {
        "headers": headers,
        "name_columns": names or [mapping["name"]],
        "mapping": mapping,
        "flag_columns": flags,
        "people": people,
    }


def address_lines(person, mapping, name_col, upper=False):
    f = person["fields"]

    def g(k):
        col = mapping.get(k)
        return (f.get(col) or "").strip() if col else ""

    name = (f.get(name_col) or "").strip()
    if not name:  # fall back to any other name column
        name = next((v for k, v in f.items() if "name" in k.lower() and v), "")
    street = [s.strip() for s in re.split(r"[\r\n]+", g("address")) if s.strip()]
    if g("address2"):
        street.append(g("address2"))
    city, state, zipc = g("city"), g("state"), g("zip")
    if zipc.isdigit() and len(zipc) < 5:  # spreadsheets eat leading zeros (e.g. 02134)
        zipc = zipc.zfill(5)
    last = ", ".join(x for x in [city, " ".join(x for x in [state, zipc] if x)] if x)
    lines = street + ([last] if last else [])
    country = g("country")
    if country and country.lower() not in ("us", "usa", "united states", "united states of america"):
        lines.append(country)
    if upper:
        lines = [l.upper() for l in lines]
    return name, lines
