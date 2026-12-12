"""Check the app's public asset boundary without installing Node or the native SDKs."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from package_app import stage_app
from package_site import ASSETS, ROOT, board_pages


class PackageAppTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.out = Path(temporary.name) / "web"
        self.pdf = Path(temporary.name) / "pdfjs-dist"
        for name in ("legacy/build/pdf.min.mjs", "legacy/build/pdf.worker.min.mjs", "LICENSE",
                     "cmaps/map.bcmap", "standard_fonts/font.ttf", "legacy/build/dev.map"):
            target = self.pdf / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.touch()

    def test_public_assets_and_app_only_ui(self):
        stage_app(self.out, self.pdf)
        (self.out / "obsolete.html").touch()
        stage_app(self.out, self.pdf)
        staged = {p.relative_to(self.out).as_posix() for p in self.out.rglob("*") if p.is_file()}
        expected = set(ASSETS) | set(board_pages()) | {
            "index.html", "boards.zip", "app.js", "app.css", "pdf.js",
            "pdfjs/pdf.min.mjs", "pdfjs/pdf.worker.min.mjs", "pdfjs/LICENSE",
            "pdfjs/cmaps/map.bcmap", "pdfjs/standard_fonts/font.ttf",
        }
        self.assertEqual(staged, expected)
        html = (self.out / "index.html").read_text(encoding="utf-8")
        for marker in ('src="app.js"', 'href="app.css"', 'id="boardsDialog"', 'id="pdfDialog"'):
            self.assertEqual(html.count(marker), 1)
            self.assertNotIn(marker, (ROOT / "index.html").read_text(encoding="utf-8"))
        self.assertEqual((self.out / "boards.zip").read_bytes(), (ROOT / "boards.zip").read_bytes())

    def test_keep_unrelated_files(self):
        self.out.mkdir()
        (self.out / "keep").touch()
        with self.assertRaises(ValueError):
            stage_app(self.out, self.pdf)
        self.assertTrue((self.out / "keep").exists())
