import fonts
import paths


def test_bundled_fonts_are_registered():
    meta = fonts.load()
    keys = {item["key"] for item in meta}
    assert "b:MountainsofChristmas" in keys
    assert "b:Quicksand" in keys
    path = fonts.path_for("b:MountainsofChristmas")
    assert path
    assert paths.FONTS.joinpath("MountainsofChristmas.ttf").exists()


def test_unknown_font_key_returns_none():
    assert fonts.path_for("b:NotARealFont") is None


def test_ensure_falls_back_when_font_is_missing():
    assert fonts.ensure("b:NotARealFont") == "Helvetica"
