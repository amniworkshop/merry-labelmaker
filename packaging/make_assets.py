"""Create the Windows icon and Microsoft Store logo PNGs."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "msix" / "Assets"
ASSETS.mkdir(parents=True, exist_ok=True)

PINE = (15, 42, 31, 255)
CREAM = (255, 250, 241, 255)
RED = (192, 57, 43, 255)
GOLD = (212, 167, 44, 255)
GREEN = (46, 125, 70, 255)


def tree(draw, cx, cy, scale):
    w = 18 * scale
    h = 22 * scale
    draw.polygon(
        [(cx, cy - h), (cx - w, cy + h * 0.15), (cx + w, cy + h * 0.15)],
        fill=GREEN,
    )
    draw.polygon(
        [(cx, cy - h * 0.45), (cx - w * 1.15, cy + h * 0.55), (cx + w * 1.15, cy + h * 0.55)],
        fill=GREEN,
    )
    draw.rectangle(
        [cx - 3 * scale, cy + h * 0.5, cx + 3 * scale, cy + h * 0.85],
        fill=(120, 72, 36, 255),
    )
    r = 2.2 * scale
    draw.ellipse([cx - r, cy - h - r, cx + r, cy - h + r], fill=GOLD)


def make_square(size):
    img = Image.new("RGBA", (size, size), PINE)
    draw = ImageDraw.Draw(img)
    pad = max(2, size // 16)
    draw.rounded_rectangle([pad, pad, size - pad - 1, size - pad - 1], radius=size // 8, outline=GOLD, width=max(1, size // 32))
    tree(draw, size / 2, size / 2 + size * 0.04, size / 70)
    return img


def make_wide(width, height):
    img = Image.new("RGBA", (width, height), PINE)
    draw = ImageDraw.Draw(img)
    tree(draw, height * 0.42, height * 0.52, height / 82)
    try:
        font = ImageFont.truetype(str(ROOT.parent / "fonts" / "MountainsofChristmasBold.ttf"), max(14, height // 7))
    except OSError:
        font = ImageFont.load_default()
    draw.text((height * 0.82, height * 0.36), "Merry Labelmaker", fill=CREAM, font=font)
    return img


def save_png(img, name):
    path = ASSETS / name
    img.save(path, "PNG")
    return path


def main():
    squares = {
        "StoreLogo.png": 50,
        "Square44x44Logo.png": 44,
        "Square71x71Logo.png": 71,
        "Square150x150Logo.png": 150,
        "Square310x310Logo.png": 310,
        "SmallTile.png": 71,
    }
    for name, size in squares.items():
        save_png(make_square(size), name)
    save_png(make_wide(310, 150), "Wide310x150Logo.png")
    save_png(make_wide(620, 300), "SplashScreen.png")

    icon_sizes = [16, 24, 32, 48, 64, 128, 256]
    icons = [make_square(size) for size in icon_sizes]
    ico = ROOT / "MerryLabelmaker.ico"
    icons[-1].save(ico, format="ICO", sizes=[(s, s) for s in icon_sizes])
    print(f"Wrote {ico} and Store assets in {ASSETS}")


if __name__ == "__main__":
    main()
