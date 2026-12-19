"""Download the bundled (open-licensed) Google Fonts into ./fonts.

Safe to re-run: fonts that already exist are skipped.
"""
import pathlib
import urllib.request

BASE = "https://raw.githubusercontent.com/google/fonts/main/"
FONTS = {
    # Festive / display
    "Mountains of Christmas": "apache/mountainsofchristmas/MountainsofChristmas-Regular.ttf",
    "Mountains of Christmas Bold": "apache/mountainsofchristmas/MountainsofChristmas-Bold.ttf",
    "Snowburst One": "ofl/snowburstone/SnowburstOne-Regular.ttf",
    "Emilys Candy": "ofl/emilyscandy/EmilysCandy-Regular.ttf",
    "Henny Penny": "ofl/hennypenny/HennyPenny-Regular.ttf",
    "Berkshire Swash": "ofl/berkshireswash/BerkshireSwash-Regular.ttf",
    "Lobster": "ofl/lobster/Lobster-Regular.ttf",
    "Luckiest Guy": "apache/luckiestguy/LuckiestGuy-Regular.ttf",
    "Chewy": "apache/chewy/Chewy-Regular.ttf",
    "Cinzel Decorative": "ofl/cinzeldecorative/CinzelDecorative-Regular.ttf",
    "Cinzel Decorative Bold": "ofl/cinzeldecorative/CinzelDecorative-Bold.ttf",
    "Oleo Script": "ofl/oleoscript/OleoScript-Regular.ttf",
    # Scripts
    "Great Vibes": "ofl/greatvibes/GreatVibes-Regular.ttf",
    "Pacifico": "ofl/pacifico/Pacifico-Regular.ttf",
    "Dancing Script": "ofl/dancingscript/DancingScript[wght].ttf",
    "Satisfy": "apache/satisfy/Satisfy-Regular.ttf",
    "Sacramento": "ofl/sacramento/Sacramento-Regular.ttf",
    "Parisienne": "ofl/parisienne/Parisienne-Regular.ttf",
    "Allura": "ofl/allura/Allura-Regular.ttf",
    "Alex Brush": "ofl/alexbrush/AlexBrush-Regular.ttf",
    "Pinyon Script": "ofl/pinyonscript/PinyonScript-Regular.ttf",
    "Tangerine Bold": "ofl/tangerine/Tangerine-Bold.ttf",
    "Cookie": "ofl/cookie/Cookie-Regular.ttf",
    "Courgette": "ofl/courgette/Courgette-Regular.ttf",
    "Kaushan Script": "ofl/kaushanscript/KaushanScript-Regular.ttf",
    "Yesteryear": "ofl/yesteryear/Yesteryear-Regular.ttf",
    "Rochester": "apache/rochester/Rochester-Regular.ttf",
    "Sofia": "ofl/sofia/Sofia-Regular.ttf",
    "Marck Script": "ofl/marckscript/MarckScript-Regular.ttf",
    # Handwriting
    "Caveat": "ofl/caveat/Caveat[wght].ttf",
    "Kalam": "ofl/kalam/Kalam-Regular.ttf",
    "Patrick Hand": "ofl/patrickhand/PatrickHand-Regular.ttf",
    "Amatic SC Bold": "ofl/amaticsc/AmaticSC-Bold.ttf",
    "Handlee": "ofl/handlee/Handlee-Regular.ttf",
    "Indie Flower": "ofl/indieflower/IndieFlower-Regular.ttf",
    "Shadows Into Light": "ofl/shadowsintolight/ShadowsIntoLight.ttf",
    "Gloria Hallelujah": "ofl/gloriahallelujah/GloriaHallelujah.ttf",
    "Architects Daughter": "ofl/architectsdaughter/ArchitectsDaughter-Regular.ttf",
    # Clean & readable (great for the address lines)
    "Quicksand": "ofl/quicksand/Quicksand[wght].ttf",
    "Comfortaa": "ofl/comfortaa/Comfortaa[wght].ttf",
    "Nunito": "ofl/nunito/Nunito[wght].ttf",
    "Fredoka": "ofl/fredoka/Fredoka[wdth,wght].ttf",
    "Sniglet": "ofl/sniglet/Sniglet-Regular.ttf",
    "Playfair Display": "ofl/playfairdisplay/PlayfairDisplay[wght].ttf",
    "Josefin Sans": "ofl/josefinsans/JosefinSans[wght].ttf",
    "Lora": "ofl/lora/Lora[wght].ttf",
    "Special Elite": "apache/specialelite/SpecialElite-Regular.ttf",
}


def main():
    out = pathlib.Path(__file__).resolve().parent.parent / "fonts"
    out.mkdir(exist_ok=True)
    ok, failed = 0, []
    for name, path in FONTS.items():
        dest = out / (name.replace(" ", "") + ".ttf")
        if dest.exists() and dest.stat().st_size > 1000:
            ok += 1
            continue
        url = BASE + urllib.parse.quote(path)
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                data = r.read()
            if not data.startswith((b"\x00\x01\x00\x00", b"true", b"OTTO")):
                raise ValueError("not a font file")
            dest.write_bytes(data)
            ok += 1
        except Exception as e:  # noqa: BLE001
            failed.append(f"{name}: {e}")
    print(f"{ok} fonts ready in {out}")
    for f in failed:
        print("  FAILED", f)


if __name__ == "__main__":
    import urllib.parse  # noqa: F401
    main()
