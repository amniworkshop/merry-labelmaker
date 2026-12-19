import os
import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOME = pathlib.Path(tempfile.mkdtemp(prefix="merry-labelmaker-test-"))
os.environ["LABELMAKER_HOME"] = str(HOME)
os.environ["LABELMAKER_NO_WINDOW"] = "1"
sys.path.insert(0, str(ROOT / "app"))

import paths  # noqa: E402

paths.ensure_dirs()
