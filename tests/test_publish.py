import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
PRIVATE_NAMES = (
    "address_list",
    "settings.json",
    "window_profile",
    "system_fonts.json",
    "app.log",
)


def test_git_does_not_track_private_runtime_files():
    tracked = subprocess.check_output(["git", "ls-files"], cwd=ROOT, text=True).splitlines()
    for path in tracked:
        lowered = path.replace("\\", "/").lower()
        assert not any(name in lowered for name in PRIVATE_NAMES)
        assert not lowered.endswith(".pdf")
        assert not lowered.startswith(".venv/")
        assert "data/" not in lowered or lowered == "data/.gitkeep"
        assert "output/" not in lowered or lowered == "output/.gitkeep"


def test_sample_list_uses_pretend_people_only():
    for name in ("nice_list.csv", "address_template.csv"):
        text = (ROOT / "samples" / name).read_text(encoding="utf-8")
        assert "Candy Cane Lane" in text
        assert "Williams" not in text
        assert "Malinowski" not in text
