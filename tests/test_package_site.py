"""Exercise the download and deployment paths without touching the published deals."""
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import zipfile

import package_site


class PackageSiteTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        for name in ("index.html", "staticDealer.py"):
            shutil.copyfile(package_site.ROOT / name, self.root / name)
        for name in package_site.ASSETS:
            self.write(name, name)
        subprocess.run(
            [sys.executable, "staticDealer.py", "--seed", "42", "--random-count", "2",
             "--with-duplicate", "--with-three-player", "--three-player-count", "1"],
            cwd=self.root, check=True, stdout=subprocess.DEVNULL,
        )
        root = patch.object(package_site, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def test_only_public_files_reach_downloads_and_site(self):
        for name in ("private/source.xlsx", "assets/systems/draft.pdf", "assets/.DS_Store",
                     "assets/.dealer.js.swp", "boards/notes.html", "boards/random/board-0003.html"):
            self.write(name, "local only")

        packages = package_site.package_files()
        package_site.build(packages)
        package_site.verify(packages)
        site = self.root / "_site"
        package_site.stage_site(site, packages)

        # 19 deals, four indexes and the generator.
        with zipfile.ZipFile(site / "boards.zip") as archive:
            boards = set(archive.namelist())
            self.assertEqual(len(boards), 24)
            self.assertIn("boards/three-player/board-0001.html", boards)
            self.assertIn("boards/duplicate/board-16.html", boards)
            self.assertIn("boards/random/board-0002.html", boards)
            self.assertIn("staticDealer.py", boards)
        with tarfile.open(site / "boards.tar.gz") as archive:
            self.assertEqual(set(archive.getnames()), boards)
        offline = boards | set(package_site.ASSETS) | {"index.html", "boards.zip"}
        with tarfile.open(site / "bridgeDealer.tar.gz") as archive:
            self.assertEqual(set(archive.getnames()), offline)
            self.assertEqual(archive.extractfile("boards.zip").read(), (site / "boards.zip").read_bytes())
        staged = {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
        self.assertEqual(staged, offline | {"boards.tar.gz", "bridgeDealer.tar.gz"})

    def test_reject_stale_download(self):
        packages = package_site.package_files()
        package_site.build(packages)
        self.write("assets/dealer.js", "changed")
        with self.assertRaisesRegex(ValueError, "bridgeDealer.tar.gz"):
            package_site.verify(packages)

    def test_preserve_existing_site(self):
        packages = package_site.package_files()
        self.write("_site/keep.txt", "existing")
        with self.assertRaises(ValueError):
            package_site.stage_site(self.root / "_site", packages)
        self.assertEqual((self.root / "_site/keep.txt").read_text(), "existing")

    def test_reject_unlisted_homepage_asset(self):
        self.write("index.html", '<script src="assets/new.js"></script>')
        with self.assertRaisesRegex(ValueError, "assets/new.js"):
            package_site.package_files()

    def test_reject_missing_board(self):
        self.write("boards/random/index.html", '<a href="board-9999.html">Missing</a>')
        with self.assertRaisesRegex(ValueError, "board-9999.html"):
            package_site.package_files()

    def test_reject_links_to_private_files(self):
        self.write("boards/random/index.html", '<a href="../../private/notes.html">Draft</a>')
        with self.assertRaisesRegex(ValueError, "private/notes.html"):
            package_site.package_files()
