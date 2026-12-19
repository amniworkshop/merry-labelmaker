import labels
import render


SETTINGS = {
    "theme": "classic",
    "name_font": "b:MountainsofChristmas",
    "addr_font": "b:Quicksand",
    "name_ratio": 1.35,
    "max_size": 16,
    "line_spacing": 1.15,
    "align": "center",
    "name_in_color": True,
    "icon": "holly",
    "icon_pos": "left",
    "icon_scale": 1.0,
    "surprise": False,
    "decor": "none",
    "background_tint": False,
    "tagline": "",
    "uppercase": False,
    "start_pos": 0,
    "nudge_x": 0,
    "nudge_y": 0,
    "print_outlines": False,
}


def test_build_pdf_returns_a_pdf_and_page_count():
    layout = labels.get("avery-5160")
    items = [("The Kringle Family", ["1 Candy Cane Lane", "North Pole, AK 99705"])] * 31
    pdf, pages = render.build_pdf(items, layout, SETTINGS)
    assert pdf.startswith(b"%PDF")
    assert pages == 2


def test_start_position_skips_used_slots():
    layout = labels.get("avery-5160")
    items = [("Santa Claus", ["1 Candy Cane Lane"])]
    settings = dict(SETTINGS, start_pos=29)
    pdf, pages = render.build_pdf(items, layout, settings)
    assert pdf.startswith(b"%PDF")
    assert pages == 1


def test_preview_png_is_a_png():
    layout = labels.get("avery-5160")
    pdf, _ = render.build_pdf([("Santa Claus", ["1 Candy Cane Lane"])], layout, SETTINGS, preview=True, max_pages=1)
    png = render.pdf_page_png(pdf, 0, dpi=40)
    assert png.startswith(b"\x89PNG")


def test_every_theme_and_icon_can_draw_one_label():
    layout = {"w": 2.625, "h": 1.0, "shape": "round"}
    sample = ("The Elf Family", ["42 Workshop Way", "North Pole, AK 99705"])
    for theme in render.THEMES:
        png = render.single_label_png(sample, layout, dict(SETTINGS, theme=theme), dpi=36)
        assert png.startswith(b"\x89PNG")
    for icon in ["none", *render.ICONS]:
        png = render.single_label_png(sample, layout, dict(SETTINGS, icon=icon), dpi=36)
        assert png.startswith(b"\x89PNG")
