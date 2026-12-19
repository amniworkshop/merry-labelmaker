"""Draws label sheets into a PDF with ReportLab, and rasterizes previews with PyMuPDF.

All the Christmas artwork is vector-drawn here, so it prints crisp at any size.
Icons are drawn in a 0..100 box (y up) and scaled into place.
"""
import io
import math
import random

import pymupdf as fitz
from reportlab.lib.colors import HexColor, Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas as rl_canvas

import fonts

PT = 72.0

# --------------------------------------------------------------------------- themes
THEMES = {
    "classic":   {"label": "Classic Christmas", "a": "#B3202A", "b": "#1F6B3A", "c": "#D4A72C", "ink": "#1E2622", "name": "#B3202A", "tint": "#FFF5EA"},
    "frosty":    {"label": "Frosty Morning",    "a": "#2E6FA8", "b": "#7FB8E0", "c": "#A9B8C6", "ink": "#1C3550", "name": "#2E6FA8", "tint": "#EEF6FC"},
    "candy":     {"label": "Candy Cane Lane",   "a": "#D7263D", "b": "#3C8D5A", "c": "#F4A6B6", "ink": "#3A1A1F", "name": "#D7263D", "tint": "#FFF0F3"},
    "gilded":    {"label": "Gilded & Gold",     "a": "#B8902F", "b": "#2B2B2B", "c": "#D9B85C", "ink": "#2B2B2B", "name": "#9A7524", "tint": "#FBF6E9"},
    "woodland":  {"label": "Woodland Cabin",    "a": "#9E2A2B", "b": "#2F5D3A", "c": "#C08A4B", "ink": "#2A2A22", "name": "#2F5D3A", "tint": "#F4EFE4"},
    "midnight":  {"label": "Silent Night",      "a": "#1B2A4A", "b": "#3D6B8C", "c": "#D9B24C", "ink": "#1B2A4A", "name": "#1B2A4A", "tint": "#EEF1F7"},
    "nordic":    {"label": "Nordic Sweater",    "a": "#C8102E", "b": "#2E4A3C", "c": "#9AA5A0", "ink": "#2A2A2A", "name": "#C8102E", "tint": "#FFFFFF"},
    "grinchy":   {"label": "Mean One Green",    "a": "#5FA829", "b": "#C8202F", "c": "#F2C230", "ink": "#203015", "name": "#4A8A1F", "tint": "#F3FAEA"},
    "mono":      {"label": "Ink Saver (B&W)",   "a": "#222222", "b": "#666666", "c": "#999999", "ink": "#111111", "name": "#111111", "tint": "#F4F4F4"},
}


def H(x, alpha=None):
    col = HexColor(x)
    if alpha is not None:
        return Color(col.red, col.green, col.blue, alpha)
    return col


def shade(hexcol, f):
    """f<1 darkens, f>1 lightens toward white."""
    c = HexColor(hexcol)
    if f <= 1:
        r, g, b = c.red * f, c.green * f, c.blue * f
    else:
        t = f - 1
        r, g, b = c.red + (1 - c.red) * t, c.green + (1 - c.green) * t, c.blue + (1 - c.blue) * t
    return Color(min(r, 1), min(g, 1), min(b, 1))


# --------------------------------------------------------------------------- icon helpers
def _poly(c, pts, fill=None, stroke=None, lw=1):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for pt in pts[1:]:
        p.lineTo(*pt)
    p.close()
    if fill is not None:
        c.setFillColor(fill)
    if stroke is not None:
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
    c.drawPath(p, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)


def _leaf(c, x0, y0, ang, L, W, color, rib):
    c.saveState()
    c.translate(x0, y0)
    c.rotate(ang)
    n = 7
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        hw = W / 2 * math.sin(math.pi * t) ** 0.75
        k = 1.0 if i % 2 else 0.62
        top.append((t * L, hw * k))
        bot.append((t * L, -hw * k))
    _poly(c, top + bot[::-1], fill=color)
    c.setStrokeColor(rib)
    c.setLineWidth(1.6)
    c.line(2, 0, L * 0.9, 0)
    c.restoreState()


def _berry(c, x, y, r, col):
    c.setFillColor(H(col))
    c.circle(x, y, r, stroke=0, fill=1)
    c.setFillColor(Color(1, 1, 1, 0.7))
    c.circle(x - r * 0.35, y + r * 0.35, r * 0.28, stroke=0, fill=1)


def _star_pts(cx, cy, R, r, n=5, rot=90):
    pts = []
    for i in range(n * 2):
        rad = R if i % 2 == 0 else r
        a = math.radians(rot + i * 180 / n)
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    return pts


def _bow(c, cx, cy, s, col):
    c.setFillColor(col)
    for sgn in (-1, 1):
        p = c.beginPath()
        p.moveTo(cx, cy)
        p.curveTo(cx + sgn * 6 * s, cy + 22 * s, cx + sgn * 30 * s, cy + 18 * s, cx + sgn * 24 * s, cy + 2 * s)
        p.curveTo(cx + sgn * 20 * s, cy - 6 * s, cx + sgn * 8 * s, cy - 2 * s, cx, cy)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
        p = c.beginPath()
        p.moveTo(cx, cy)
        p.lineTo(cx + sgn * 14 * s, cy - 22 * s)
        p.lineTo(cx + sgn * 6 * s, cy - 20 * s)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
    c.circle(cx, cy, 4.5 * s, stroke=0, fill=1)


# --------------------------------------------------------------------------- icons (0..100 box)
def icon_holly(c, P):
    green, dark = H(P["b"]), shade(P["b"], 0.6)
    _leaf(c, 50, 46, 152, 48, 26, green, dark)
    _leaf(c, 50, 46, 28, 48, 26, green, dark)
    _leaf(c, 50, 46, 268, 38, 22, shade(P["b"], 0.85), dark)
    for x, y in ((50, 52), (41, 45), (59, 45)):
        _berry(c, x, y, 8, P["a"])


def icon_tree(c, P):
    g = H(P["b"])
    c.setFillColor(H("#7A4E2D"))
    c.rect(43, 4, 14, 16, stroke=0, fill=1)
    _poly(c, [(12, 18), (88, 18), (50, 58)], fill=g)
    _poly(c, [(20, 40), (80, 40), (50, 74)], fill=shade(P["b"], 1.12))
    _poly(c, [(28, 60), (72, 60), (50, 88)], fill=g)
    _poly(c, _star_pts(50, 89, 10, 4.2), fill=H(P["c"]))
    for x, y, col in ((34, 26, "a"), (62, 30, "c"), (46, 48, "c"), (63, 51, "a"), (42, 66, "a"), (56, 70, "c")):
        _berry(c, x, y, 3.6, P[col])


def icon_gift(c, P):
    a, rib = H(P["a"]), H(P["c"])
    c.setFillColor(a)
    c.rect(14, 6, 72, 52, stroke=0, fill=1)
    c.setFillColor(shade(P["a"], 0.8))
    c.rect(8, 54, 84, 16, stroke=0, fill=1)
    c.setFillColor(rib)
    c.rect(44, 6, 12, 64, stroke=0, fill=1)
    c.setFillColor(shade(P["c"], 0.85))
    c.rect(14, 28, 72, 8, stroke=0, fill=1)
    _bow(c, 50, 72, 1.0, rib)


def icon_star(c, P):
    g = H(P["c"])
    _poly(c, _star_pts(48, 48, 42, 17), fill=g)
    _poly(c, _star_pts(48, 48, 26, 10), fill=shade(P["c"], 1.35))
    for x, y, s in ((86, 86, 10), (14, 82, 7), (84, 18, 7), (20, 14, 5)):
        _poly(c, _star_pts(x, y, s, s * 0.28, n=4), fill=g)


def icon_snowman(c, P):
    c.setStrokeColor(H("#7A4E2D"))
    c.setLineWidth(2.5)
    c.setLineCap(1)
    c.line(36, 54, 16, 68)
    c.line(64, 54, 84, 68)
    c.setFillColor(H("#FFFFFF"))
    c.setStrokeColor(H("#9FB3C8"))
    c.setLineWidth(1.8)
    for y, r in ((22, 20), (52, 14), (74, 10)):
        c.circle(50, y, r, stroke=1, fill=1)
    ink = H("#1E2622")
    c.setFillColor(ink)
    c.rect(36, 82, 28, 3.5, stroke=0, fill=1)
    c.rect(41, 84, 18, 13, stroke=0, fill=1)
    c.setFillColor(H(P["a"]))
    c.rect(41, 84, 18, 3.5, stroke=0, fill=1)
    c.setFillColor(ink)
    for x, y in ((46, 77), (54, 77), (50, 54), (50, 46), (50, 26), (50, 18)):
        c.circle(x, y, 1.6, stroke=0, fill=1)
    _poly(c, [(50, 74), (50, 70.5), (64, 71.5)], fill=H("#F08A24"))
    c.setFillColor(H(P["a"]))
    c.roundRect(37, 61, 26, 6, 2, stroke=0, fill=1)
    c.roundRect(54, 47, 6, 16, 2, stroke=0, fill=1)


def icon_gingerbread(c, P):
    body = H("#B5713A")
    c.setStrokeColor(body)
    c.setLineCap(1)
    c.setLineWidth(13)
    c.line(38, 58, 17, 50)
    c.line(62, 58, 83, 50)
    c.line(43, 32, 33, 8)
    c.line(57, 32, 67, 8)
    c.setFillColor(body)
    c.circle(50, 78, 15, stroke=0, fill=1)
    c.roundRect(34, 26, 32, 42, 11, stroke=0, fill=1)
    c.setStrokeColor(H("#FFFFFF"))
    c.setLineWidth(1.8)
    for x0 in (14, 80):
        c.line(x0, 46, x0 + 3, 55)
    for x0 in (30, 64):
        c.line(x0, 12, x0 + 6, 10)
    c.setFillColor(H("#FFFFFF"))
    c.circle(45, 82, 2, stroke=0, fill=1)
    c.circle(55, 82, 2, stroke=0, fill=1)
    p = c.beginPath()
    p.arc(43, 66, 57, 78, startAng=200, extent=140)
    c.drawPath(p, stroke=1, fill=0)
    for y, col in ((56, "a"), (46, "b"), (36, "a")):
        c.setFillColor(H(P[col]))
        c.circle(50, y, 3.4, stroke=0, fill=1)


def icon_ornament(c, P):
    a, g = H(P["a"]), H(P["c"])
    c.setStrokeColor(g)
    c.setLineWidth(2.2)
    c.circle(50, 92, 5, stroke=1, fill=0)
    c.setFillColor(g)
    c.rect(42, 78, 16, 10, stroke=0, fill=1)
    c.setFillColor(a)
    c.circle(50, 44, 34, stroke=0, fill=1)
    c.saveState()
    p = c.beginPath()
    p.circle(50, 44, 34)
    c.clipPath(p, stroke=0, fill=0)
    c.setFillColor(g)
    c.rect(10, 38, 80, 12, stroke=0, fill=1)
    c.setFillColor(H(P["b"]))
    c.rect(10, 22, 80, 4, stroke=0, fill=1)
    c.rect(10, 62, 80, 4, stroke=0, fill=1)
    c.setFillColor(H("#FFFFFF"))
    for x in range(18, 86, 10):
        c.circle(x, 44, 2, stroke=0, fill=1)
    c.restoreState()
    c.setFillColor(Color(1, 1, 1, 0.45))
    c.ellipse(28, 56, 40, 70, stroke=0, fill=1)


def icon_snowflake(c, P):
    col = H(P["a"] if P.get("_mono") else P["b"])
    c.setStrokeColor(col)
    c.setLineCap(1)
    c.setLineWidth(5)
    for k in range(6):
        a = math.radians(90 + 60 * k)
        ex, ey = 50 + 44 * math.cos(a), 50 + 44 * math.sin(a)
        c.line(50, 50, ex, ey)
        for t, ln in ((0.55, 14), (0.8, 8)):
            bx, by = 50 + 44 * t * math.cos(a), 50 + 44 * t * math.sin(a)
            for d in (-45, 45):
                b = a + math.radians(d)
                c.line(bx, by, bx + ln * math.cos(b), by + ln * math.sin(b))
    c.setFillColor(col)
    c.circle(50, 50, 6, stroke=0, fill=1)


def icon_candycane(c, P):
    def path():
        p = c.beginPath()
        p.moveTo(60, 6)
        p.lineTo(60, 66)
        p.curveTo(60, 94, 22, 94, 22, 70)
        return p
    c.setLineCap(0)
    c.setStrokeColor(H("#D9D9D9"))
    c.setLineWidth(17)
    c.drawPath(path(), stroke=1, fill=0)
    c.setStrokeColor(H("#FFFFFF"))
    c.setLineWidth(14)
    c.drawPath(path(), stroke=1, fill=0)
    c.setStrokeColor(H(P["a"]))
    c.setDash(7, 7)
    c.drawPath(path(), stroke=1, fill=0)
    c.setDash()
    _bow(c, 60, 40, 0.55, H(P["b"]))


def icon_bell(c, P):
    g = H(P["c"])
    c.setFillColor(shade(P["c"], 0.75))
    c.circle(50, 14, 7, stroke=0, fill=1)
    p = c.beginPath()
    p.moveTo(16, 24)
    p.curveTo(26, 32, 28, 46, 30, 60)
    p.curveTo(32, 82, 68, 82, 70, 60)
    p.curveTo(72, 46, 74, 32, 84, 24)
    p.close()
    c.setFillColor(g)
    c.drawPath(p, stroke=0, fill=1)
    c.setFillColor(shade(P["c"], 0.8))
    c.roundRect(12, 18, 76, 9, 4, stroke=0, fill=1)
    c.setFillColor(Color(1, 1, 1, 0.4))
    c.ellipse(36, 40, 42, 70, stroke=0, fill=1)
    _bow(c, 50, 80, 0.75, H(P["a"]))


def icon_wreath(c, P):
    for i in range(26):
        a = 2 * math.pi * i / 26
        c.setFillColor(H(P["b"]) if i % 2 else shade(P["b"], 0.75))
        c.circle(50 + 32 * math.cos(a), 54 + 32 * math.sin(a), 12, stroke=0, fill=1)
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.4
        _berry(c, 50 + 33 * math.cos(a), 54 + 33 * math.sin(a), 4.2, P["a"])
    _bow(c, 50, 22, 0.95, H(P["a"]))


def icon_stocking(c, P):
    p = c.beginPath()
    p.moveTo(34, 78)
    p.lineTo(34, 42)
    p.curveTo(34, 24, 46, 12, 62, 12)
    p.lineTo(78, 12)
    p.curveTo(94, 12, 94, 36, 78, 36)
    p.lineTo(64, 38)
    p.lineTo(64, 78)
    p.close()
    c.setFillColor(H(P["a"]))
    c.drawPath(p, stroke=0, fill=1)
    c.saveState()
    c.clipPath(p, stroke=0, fill=0)
    c.setFillColor(H(P["b"]))
    for y in (50, 58):
        c.rect(20, y, 60, 3, stroke=0, fill=1)
    c.restoreState()
    c.setFillColor(H("#FFFFFF"))
    c.setStrokeColor(H("#D0D0D0"))
    c.setLineWidth(1.2)
    c.roundRect(28, 76, 42, 16, 6, stroke=1, fill=1)


def icon_cocoa(c, P):
    c.setStrokeColor(Color(0.6, 0.6, 0.6, 0.7))
    c.setLineWidth(2.5)
    c.setLineCap(1)
    for x in (34, 46, 58):
        p = c.beginPath()
        p.moveTo(x, 74)
        p.curveTo(x - 6, 80, x + 6, 86, x, 94)
        c.drawPath(p, stroke=1, fill=0)
    c.setStrokeColor(H(P["a"]))
    c.setLineWidth(7)
    c.circle(72, 40, 12, stroke=1, fill=0)
    c.setFillColor(H(P["a"]))
    c.roundRect(20, 10, 50, 58, 9, stroke=0, fill=1)
    c.setFillColor(H("#6B3E26"))
    c.ellipse(23, 60, 67, 72, stroke=0, fill=1)
    c.setFillColor(H("#FFFFFF"))
    for x, y in ((32, 64), (42, 66), (52, 63), (58, 67)):
        c.roundRect(x - 4, y - 3, 8, 7, 2, stroke=0, fill=1)
    c.setFillColor(H("#FFFFFF"))
    for x in (30, 45, 60):
        _poly(c, _star_pts(x, 34, 5, 2), fill=H("#FFFFFF"))


def icon_reindeer(c, P):
    brown = H("#8B5A33")
    c.setStrokeColor(H("#6B4226"))
    c.setLineCap(1)
    c.setLineWidth(4)
    for sgn in (-1, 1):
        x0 = 50 + sgn * 12
        c.line(x0, 70, x0 + sgn * 14, 94)
        c.line(x0 + sgn * 7, 82, x0 + sgn * 20, 82)
        c.line(x0 + sgn * 10, 87, x0 + sgn * 4, 96)
    c.setFillColor(brown)
    for sgn in (-1, 1):
        c.saveState()
        c.translate(50 + sgn * 22, 66)
        c.rotate(sgn * -30)
        c.ellipse(-9, -4, 9, 4, stroke=0, fill=1)
        c.restoreState()
    c.ellipse(28, 18, 72, 76, stroke=0, fill=1)
    c.setFillColor(H("#D9B48F"))
    c.ellipse(34, 14, 66, 40, stroke=0, fill=1)
    c.setFillColor(H("#1E2622"))
    c.circle(42, 54, 3.2, stroke=0, fill=1)
    c.circle(58, 54, 3.2, stroke=0, fill=1)
    c.setFillColor(H("#E0262F"))
    c.circle(50, 32, 8, stroke=0, fill=1)
    c.setFillColor(Color(1, 1, 1, 0.7))
    c.circle(47, 35, 2.2, stroke=0, fill=1)


ICONS = {
    "holly": ("Holly", icon_holly),
    "tree": ("Tree", icon_tree),
    "gift": ("Present", icon_gift),
    "star": ("Star", icon_star),
    "snowman": ("Snowman", icon_snowman),
    "gingerbread": ("Gingerbread", icon_gingerbread),
    "ornament": ("Ornament", icon_ornament),
    "snowflake": ("Snowflake", icon_snowflake),
    "candycane": ("Candy Cane", icon_candycane),
    "bell": ("Bell", icon_bell),
    "wreath": ("Wreath", icon_wreath),
    "stocking": ("Stocking", icon_stocking),
    "cocoa": ("Cocoa", icon_cocoa),
    "reindeer": ("Rudolph-ish", icon_reindeer),
}


def draw_icon(c, name, cx, cy, size, P, alpha=None):
    fn = ICONS[name][1]
    c.saveState()
    c.translate(cx - size / 2, cy - size / 2)
    c.scale(size / 100, size / 100)
    if alpha is None:
        fn(c, P)
    else:
        # ReportLab resets alpha whenever a color is set, so fade every color the icon uses
        of, os_ = c.setFillColor, c.setStrokeColor

        def fade(col):
            a = getattr(col, "alpha", 1)
            return Color(col.red, col.green, col.blue, (1 if a is None else a) * alpha)

        c.setFillColor = lambda col, alpha=None: of(fade(col))
        c.setStrokeColor = lambda col, alpha=None: os_(fade(col))
        try:
            fn(c, P)
        finally:
            del c.setFillColor
            del c.setStrokeColor
    c.restoreState()


# --------------------------------------------------------------------------- label shape
def shape_path(c, x, y, w, h, shape, inset=0.0):
    p = c.beginPath()
    if shape == "circle":
        p.ellipse(x + inset, y + inset, w - 2 * inset, h - 2 * inset)
    elif shape == "round":
        r = max(min(w, h) * 0.08 - inset, 0)
        p.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, min(r, 6) if r else 0)
    else:
        p.rect(x + inset, y + inset, w - 2 * inset, h - 2 * inset)
    return p


# --------------------------------------------------------------------------- decorations
# Each returns insets (l, r, t, b) in points and is drawn under the text.
def _u(w, h):
    return min(w, h)


def decor_insets(name, w, h, shape):
    u = _u(w, h)
    base = u * 0.07
    table = {
        "none": (0, 0, 0, 0), "tint": (0, 0, 0, 0), "snowfall": (0, 0, 0, 0),
        "line": (base, base, base, base), "double": (base * 1.3,) * 4, "stitched": (base * 1.2,) * 4,
        "candycane": (u * 0.13,) * 4, "scallop": (u * 0.15,) * 4,
        "lights": (base, base, u * 0.30, base * 0.5),
        "garland": (base, base, u * 0.26, base * 0.5),
        "plaid": (min(u * 0.30, w * 0.16), base, base, base),
        "hills": (base, base, base * 0.5, u * 0.24),
        "ribbon": (base, min(u * 0.35, w * 0.16), base, base),
        "corners": (u * 0.16, u * 0.16, base, base),
    }
    return table.get(name, (0, 0, 0, 0))


def draw_decor(c, name, x, y, w, h, P, shape, rng):
    u = _u(w, h)
    if name in ("none",):
        return
    if name == "tint":
        c.setFillColor(H(P["tint"]))
        c.drawPath(shape_path(c, x, y, w, h, shape), stroke=0, fill=1)
    elif name == "line":
        c.setStrokeColor(H(P["a"]))
        c.setLineWidth(max(u * 0.012, 0.6))
        c.drawPath(shape_path(c, x, y, w, h, shape, u * 0.04), stroke=1, fill=0)
    elif name == "double":
        c.setStrokeColor(H(P["a"]))
        c.setLineWidth(max(u * 0.016, 0.8))
        c.drawPath(shape_path(c, x, y, w, h, shape, u * 0.035), stroke=1, fill=0)
        c.setStrokeColor(H(P["c"]))
        c.setLineWidth(max(u * 0.008, 0.5))
        c.drawPath(shape_path(c, x, y, w, h, shape, u * 0.075), stroke=1, fill=0)
    elif name == "stitched":
        c.setStrokeColor(H(P["b"]))
        c.setLineWidth(max(u * 0.014, 0.7))
        c.setDash(u * 0.05, u * 0.035)
        c.drawPath(shape_path(c, x, y, w, h, shape, u * 0.06), stroke=1, fill=0)
        c.setDash()
    elif name == "candycane":
        t = u * 0.075
        p = lambda: shape_path(c, x, y, w, h, shape, t * 0.5 + u * 0.01)
        c.setLineWidth(t)
        c.setStrokeColor(H("#FFFFFF"))
        c.drawPath(p(), stroke=1, fill=0)
        c.setStrokeColor(H(P["a"]))
        c.setDash(t * 1.1, t * 1.1)
        c.drawPath(p(), stroke=1, fill=0)
        c.setDash()
        c.setLineWidth(max(u * 0.006, 0.3))
        c.setStrokeColor(shade(P["a"], 0.8))
        c.drawPath(shape_path(c, x, y, w, h, shape, u * 0.01 + t), stroke=1, fill=0)
    elif name == "scallop":
        r = u * 0.06
        c.setFillColor(H(P["a"], 0.18))
        c.drawPath(shape_path(c, x, y, w, h, shape), stroke=0, fill=1)
        c.setFillColor(H("#FFFFFF"))
        inner = r * 1.2
        c.roundRect(x + inner, y + inner, w - 2 * inner, h - 2 * inner, r, stroke=0, fill=1)
        step = r * 1.6
        n = int((w - 2 * inner) / step)
        for i in range(n + 1):
            cx = x + inner + i * (w - 2 * inner) / max(n, 1)
            c.circle(cx, y + inner, r * 0.8, stroke=0, fill=1)
            c.circle(cx, y + h - inner, r * 0.8, stroke=0, fill=1)
        n = int((h - 2 * inner) / step)
        for i in range(n + 1):
            cy = y + inner + i * (h - 2 * inner) / max(n, 1)
            c.circle(x + inner, cy, r * 0.8, stroke=0, fill=1)
            c.circle(x + w - inner, cy, r * 0.8, stroke=0, fill=1)
    elif name == "lights":
        top = y + h
        sag = u * 0.08
        x0, x1 = x - u * 0.05, x + w + u * 0.05
        nseg = max(2, int(w / (u * 1.1)))
        seg = (x1 - x0) / nseg

        def wire_y(px):
            t = ((px - x0) % seg) / seg
            return top - u * 0.06 - sag * math.sin(math.pi * t)

        c.setStrokeColor(H("#2A3A2E"))
        c.setLineWidth(max(u * 0.012, 0.6))
        p = c.beginPath()
        p.moveTo(x0, wire_y(x0))
        steps = 80
        for i in range(1, steps + 1):
            px = x0 + (x1 - x0) * i / steps
            p.lineTo(px, wire_y(px + 0.0001) if i < steps else wire_y(px - 0.0001))
        c.drawPath(p, stroke=1, fill=0)
        cols = [P["a"], P["c"], P["b"], "#3A7BD5", "#F2C230"]
        nb = max(3, int(w / (u * 0.22)))
        for i in range(nb):
            bx = x + (i + 0.5) * w / nb
            by = wire_y(bx)
            ang = (rng.random() - 0.5) * 30
            c.saveState()
            c.translate(bx, by)
            c.rotate(ang)
            c.setFillColor(H("#555555"))
            c.rect(-u * 0.018, -u * 0.035, u * 0.036, u * 0.035, stroke=0, fill=1)
            c.setFillColor(H(cols[i % len(cols)]))
            c.ellipse(-u * 0.035, -u * 0.13, u * 0.035, -u * 0.03, stroke=0, fill=1)
            c.setFillColor(Color(1, 1, 1, 0.5))
            c.ellipse(-u * 0.018, -u * 0.1, -u * 0.004, -u * 0.06, stroke=0, fill=1)
            c.restoreState()
    elif name == "garland":
        top = y + h - u * 0.11
        n = int(w / (u * 0.045)) + 2
        for i in range(n):
            gx = x + i * (w / (n - 1))
            gy = top - u * 0.05 * math.sin(i / n * math.pi * max(2, round(w / u)) * 2)
            c.setFillColor(H(P["b"]) if i % 3 else shade(P["b"], 0.7))
            c.circle(gx, gy + (rng.random() - 0.5) * u * 0.03, u * 0.055, stroke=0, fill=1)
        nb = max(3, int(w / (u * 0.35)))
        for i in range(nb):
            gx = x + (i + 0.5) * w / nb
            gy = top - u * 0.05 * math.sin((gx - x) / w * math.pi * max(2, round(w / u)) * 2)
            _berry(c, gx, gy, u * 0.028, P["a"] if i % 2 else P["c"])
    elif name == "plaid":
        bw = min(u * 0.22, w * 0.12)
        c.saveState()
        p = c.beginPath()
        p.rect(x, y, bw, h)
        c.clipPath(p, stroke=0, fill=0)
        c.setFillColor(H(P["a"]))
        c.rect(x, y, bw, h, stroke=0, fill=1)
        s = bw / 3
        for k in range(-1, int(h / s) + 2):
            c.setFillColor(H(P["b"], 0.55))
            c.rect(x, y + k * s * 2, bw, s * 0.7, stroke=0, fill=1)
            c.setFillColor(H("#000000", 0.25))
            c.rect(x, y + k * s * 2 + s, bw, s * 0.25, stroke=0, fill=1)
        for k in range(0, 4):
            c.setFillColor(H(P["b"], 0.55))
            c.rect(x + k * s - s * 0.35, y, s * 0.7, h, stroke=0, fill=1)
        c.setFillColor(H(P["c"], 0.9))
        c.rect(x + bw * 0.5 - s * 0.06, y, s * 0.12, h, stroke=0, fill=1)
        c.restoreState()
    elif name == "hills":
        base = y
        c.setFillColor(H(P["b"], 0.18))
        p = c.beginPath()
        p.moveTo(x, base)
        p.lineTo(x, base + u * 0.16)
        p.curveTo(x + w * 0.3, base + u * 0.30, x + w * 0.5, base + u * 0.05, x + w, base + u * 0.2)
        p.lineTo(x + w, base)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
        c.setFillColor(H(P["b"], 0.32))
        p = c.beginPath()
        p.moveTo(x, base)
        p.lineTo(x, base + u * 0.06)
        p.curveTo(x + w * 0.4, base + u * 0.2, x + w * 0.7, base + u * 0.0, x + w, base + u * 0.12)
        p.lineTo(x + w, base)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
        for i in range(max(2, int(w / (u * 0.5)))):
            tx = x + w * (0.08 + 0.84 * rng.random())
            ts = u * (0.08 + 0.06 * rng.random())
            ty = base + u * 0.08
            _poly(c, [(tx - ts * 0.45, ty), (tx + ts * 0.45, ty), (tx, ty + ts * 1.3)], fill=H(P["b"], 0.75))
        c.setFillColor(H(P["b"], 0.35))
        for i in range(int(w / u * 6)):
            c.circle(x + w * rng.random(), y + h * rng.random(), u * 0.008 + u * 0.01 * rng.random(), stroke=0, fill=1)
    elif name == "snowfall":
        for i in range(int(w / u * 5) + 3):
            sx, sy = x + w * rng.random(), y + h * rng.random()
            s = u * (0.08 + 0.12 * rng.random())
            draw_icon(c, "snowflake", sx, sy, s, P, alpha=0.18)
    elif name == "ribbon":
        rw = min(u * 0.22, w * 0.12)
        cx = x + w - rw * 1.6
        c.setFillColor(H(P["a"]))
        c.rect(cx, y, rw, h, stroke=0, fill=1)
        c.setFillColor(H(P["c"]))
        c.rect(cx + rw * 0.12, y, rw * 0.06, h, stroke=0, fill=1)
        c.rect(cx + rw * 0.82, y, rw * 0.06, h, stroke=0, fill=1)
        _bow(c, cx + rw / 2, y + h * 0.62, rw / 22, H(P["a"]))
    elif name == "corners":
        s = u * 0.42
        draw_icon(c, "holly", x + s * 0.32, y + h - s * 0.32, s, P)
        draw_icon(c, "holly", x + w - s * 0.32, y + s * 0.32, s, P)


DECOR = {
    "none": "Plain", "tint": "Soft tint", "line": "Thin frame", "double": "Double frame",
    "stitched": "Stitched", "candycane": "Candy cane", "scallop": "Scalloped",
    "lights": "String lights", "garland": "Garland", "plaid": "Plaid band",
    "hills": "Snowy hills", "snowfall": "Snowfall", "ribbon": "Ribbon & bow", "corners": "Holly corners",
}


# --------------------------------------------------------------------------- text
def _fit_text(c, box, name, lines, S, P):
    bx, by, bw, bh = box
    if bw <= 4 or bh <= 4:
        return
    name_font = fonts.ensure(S.get("name_font"))
    addr_font = fonts.ensure(S.get("addr_font"))
    ratio = float(S.get("name_ratio", 1.35))
    lead = float(S.get("line_spacing", 1.15))
    tagline = (S.get("tagline") or "").strip()
    tag_ratio = 0.62

    # heights at size 1
    name_h = ratio * 1.18 if name else 0
    tag_h = tag_ratio * 1.25 if tagline else 0
    total_h = name_h + tag_h + len(lines) * lead
    size = bh / max(total_h, 0.1)
    widths = [pdfmetrics.stringWidth(l, addr_font, 1) for l in lines]
    # Size to the typical line; an unusually long line gets shrunk on its own below
    if widths and max(widths) > 0:
        ws = sorted(widths)
        typical = ws[len(ws) // 2] if len(ws) % 2 else (ws[len(ws) // 2 - 1] + ws[len(ws) // 2]) / 2
        size = min(size, max(bw / ws[-1], 0.85 * bw / typical))
    size = min(size, float(S.get("max_size", 13)))
    name_size = size * ratio
    if name:
        nw = pdfmetrics.stringWidth(name, name_font, 1)
        if nw > 0:
            name_size = min(name_size, bw / nw)
    tag_size = size * tag_ratio
    if tagline:
        tw = pdfmetrics.stringWidth(tagline, name_font, 1)
        tag_size = min(tag_size, bw / max(tw, 0.01))

    block = (name_size * 1.18 if name else 0) + (tag_size * 1.25 if tagline else 0) + len(lines) * size * lead
    cur = by + bh / 2 + block / 2
    align = S.get("align", "center")

    def put(text, font, sz, color, lh):
        nonlocal cur
        asc, desc = pdfmetrics.getAscentDescent(font, sz)
        line_box = lh
        # baseline: center the glyph box (asc..desc) within the line box
        base = cur - line_box / 2 - (asc + desc) / 2
        c.setFont(font, sz)
        c.setFillColor(color)
        if align == "left":
            c.drawString(bx, base, text)
        elif align == "right":
            c.drawRightString(bx + bw, base, text)
        else:
            c.drawCentredString(bx + bw / 2, base, text)
        cur -= line_box

    ink = H(S.get("ink_color") or P["ink"])
    name_col = H(S.get("name_color") or (P["name"] if S.get("name_in_color", True) else P["ink"]))
    if tagline:
        put(tagline, name_font, tag_size, H(P["c"] if S.get("theme") != "mono" else P["b"]), tag_size * 1.25)
    if name:
        put(name, name_font, name_size, name_col, name_size * 1.18)
    for l, lw in zip(lines, widths):
        put(l, addr_font, min(size, bw / lw) if lw else size, ink, size * lead)


# --------------------------------------------------------------------------- one label
ICON_KEYS = list(ICONS.keys())


def draw_label(c, x, y, w, h, shape, item, S, index, preview=False):
    """item = (name, lines). Coordinates in points, (x, y) = bottom-left."""
    P = dict(THEMES.get(S.get("theme", "classic"), THEMES["classic"]))
    if S.get("theme") == "mono":
        P["_mono"] = True
    rng = random.Random(index * 7919 + 17)
    name, lines = item

    c.saveState()
    if preview:
        c.setFillColor(H("#FFFFFF"))
        c.drawPath(shape_path(c, x, y, w, h, shape), stroke=0, fill=1)
    clip = shape_path(c, x, y, w, h, shape)
    c.clipPath(clip, stroke=0, fill=0)

    decor = S.get("decor", "none")
    if S.get("background_tint") and decor != "tint":
        draw_decor(c, "tint", x, y, w, h, P, shape, rng)
    draw_decor(c, decor, x, y, w, h, P, shape, rng)
    l, r, t, b = decor_insets(decor, w, h, shape)

    # text box
    pad = min(w, h) * 0.06
    bx, by, bw, bh = x + l + pad, y + b + pad, w - l - r - 2 * pad, h - t - b - 2 * pad
    if shape == "circle":
        # largest comfortable box inside the circle
        cw, ch = w * 0.74, h * 0.56
        bx, by, bw, bh = x + (w - cw) / 2, y + (h - ch) / 2, cw, ch

    icon = S.get("icon", "none")
    if S.get("surprise"):
        icon = rng.choice(ICON_KEYS)
    pos = S.get("icon_pos", "left")
    if shape == "circle" and pos in ("left", "right"):
        pos = "top"
    if icon in ICONS and item[0] is not None:
        scale = float(S.get("icon_scale", 1.0))
        if pos == "watermark":
            s = min(w, h) * 0.95 * scale
            draw_icon(c, icon, x + w / 2, y + h / 2, s, P, alpha=float(S.get("watermark_alpha", 0.13)))
        elif pos == "top":
            s = min(bh * 0.42, bw * 0.4) * scale
            draw_icon(c, icon, bx + bw / 2, by + bh - s / 2, s, P)
            bh -= s * 1.05
        elif pos == "corner":
            s = min(w, h) * 0.38 * scale
            draw_icon(c, icon, x + w - r - s * 0.5 - pad * 0.3, y + h - t - s * 0.5 - pad * 0.3, s, P)
            bw -= s * 0.75
        else:
            s = min(bh * 0.95, bw * 0.3) * scale
            if pos == "right":
                draw_icon(c, icon, bx + bw - s / 2, by + bh / 2, s, P)
                bw -= s * 1.08
            else:
                draw_icon(c, icon, bx + s / 2, by + bh / 2, s, P)
                bx += s * 1.08
                bw -= s * 1.08

    _fit_text(c, (bx, by, bw, bh), name, lines, S, P)
    c.restoreState()


# --------------------------------------------------------------------------- sheets
def layout_slots(L, S):
    pw, ph = L["page"][0] * PT, L["page"][1] * PT
    nx, ny = float(S.get("nudge_x", 0)) * PT, float(S.get("nudge_y", 0)) * PT
    slots = []
    for r in range(L["rows"]):
        for col in range(L["cols"]):
            x = (L["left"] + col * L["hp"]) * PT + nx
            ytop = ph - (L["top"] + r * L["vp"]) * PT - ny
            slots.append((x, ytop - L["h"] * PT))
    return pw, ph, slots


def build_pdf(items, L, S, preview=False, max_pages=None):
    """items: list of (name, lines). Returns (pdf_bytes, page_count)."""
    buf = io.BytesIO()
    pw, ph, slots = layout_slots(L, S)
    c = rl_canvas.Canvas(buf, pagesize=(pw, ph))
    c.setTitle("Christmas Labels")
    c.setAuthor("Christmas Card Label Maker")
    per = len(slots)
    start = max(0, min(int(S.get("start_pos", 0)), per - 1))
    seq = [None] * start + list(items)
    pages = max(1, math.ceil(len(seq) / per))
    w, h = L["w"] * PT, L["h"] * PT
    shape = L.get("shape", "round")
    outlines = S.get("print_outlines")
    for pg in range(pages):
        if max_pages is not None and pg >= max_pages:
            break
        if preview:
            c.setFillColor(H("#E9E4DA"))
            c.rect(0, 0, pw, ph, stroke=0, fill=1)
        for i, (x, y) in enumerate(slots):
            k = pg * per + i
            item = seq[k] if k < len(seq) else None
            if preview and item is None:
                c.setFillColor(H("#FFFFFF") if k >= len(seq) else H("#F5F1EA"))
                c.drawPath(shape_path(c, x, y, w, h, shape), stroke=0, fill=1)
                if k < len(seq):  # skipped ("already used") slot
                    c.setStrokeColor(H("#C9BFAE"))
                    c.setLineWidth(0.5)
                    c.line(x + 6, y + 6, x + w - 6, y + h - 6)
                continue
            if item is not None:
                draw_label(c, x, y, w, h, shape, item, S, k, preview=preview)
            if outlines or preview:
                c.setStrokeColor(H("#BDB4A5") if preview else H("#999999"))
                c.setLineWidth(0.4)
                c.drawPath(shape_path(c, x, y, w, h, shape), stroke=1, fill=0)
        c.showPage()
    c.save()
    return buf.getvalue(), pages


def pdf_page_png(pdf_bytes, page=0, dpi=110):
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    page = max(0, min(page, doc.page_count - 1))
    pix = doc[page].get_pixmap(dpi=dpi, alpha=False)
    data = pix.tobytes("png")
    doc.close()
    return data


def single_label_png(item, L, S, dpi=150, index=0, w_in=None, h_in=None):
    w = (w_in or L["w"]) * PT
    h = (h_in or L["h"]) * PT
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=(w + 8, h + 8))
    c.setFillColor(H("#00000000") if False else H("#FFFFFF"))
    shape = L.get("shape", "round")
    draw_label(c, 4, 4, w, h, shape, item, S, index, preview=True)
    c.setStrokeColor(H("#D8D0C2"))
    c.setLineWidth(0.6)
    c.drawPath(shape_path(c, 4, 4, w, h, shape), stroke=1, fill=0)
    c.showPage()
    c.save()
    return pdf_page_png(buf.getvalue(), 0, dpi)
