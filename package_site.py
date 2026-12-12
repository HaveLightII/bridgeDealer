"""建立離線下載包、核對內容，或輸出可直接部署的靜態網站。"""
import argparse
import gzip
from html.parser import HTMLParser
import io
from pathlib import Path
import re
import shutil
import tarfile
from tempfile import TemporaryDirectory
import zipfile


ROOT = Path(__file__).resolve().parent
# Keep this list explicit. Drafts, original documents and editor files stay local.
ASSETS = (
    "assets/dealer.js",
    "assets/systems/auction.js",
    "assets/systems/calls.js",
    "assets/systems/card-2026.pdf",
    "assets/systems/data.js",
    "assets/systems/guide-2020.pdf",
    "assets/systems/reader.css",
    "assets/systems/reader.js",
    "assets/table.css",
    "assets/vendor/html2canvas.LICENSE",
    "assets/vendor/html2canvas.min.js",
)


class Links(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.paths = []
        self.feed((ROOT / page).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag in ("a", "link", "script"):
            path = dict(attrs).get("src" if tag == "script" else "href")
            if path:
                self.paths.append(path)


def board_pages():
    # Follow the generated indexes so a smaller re-deal doesn't publish old boards.
    index = "boards/index.html"
    pages = [index]
    for section in Links(index).paths:
        if not re.fullmatch(r"(random|duplicate|three-player)/index\.html", section):
            raise ValueError(f"{index} 含未預期的連結 {section}")
        listing = "boards/" + section
        pages.append(listing)
        for name in Links(listing).paths:
            if name == "../index.html":
                continue
            if not re.fullmatch(r"board-[0-9]+\.html", name):
                raise ValueError(f"{listing} 含未預期的連結 {name}")
            pages.append((Path(listing).parent / name).as_posix())
    if len(pages) == 1 or len(set(pages)) != len(pages):
        raise ValueError("牌庫索引空白或含重複連結")
    return sorted(pages)


def package_files():
    boards = ["staticDealer.py", *board_pages()]
    site = ["index.html", *ASSETS, *boards, "boards.zip"]
    for name in site:
        path = ROOT / name
        if path.resolve() != path:
            raise ValueError(f"公開檔案不可使用符號連結：{name}")
        if name != "boards.zip" and not path.is_file():
            raise ValueError(f"缺少公開檔案：{name}")
    for link in Links("index.html").paths:
        if link not in site:
            raise ValueError(f"首頁連結未列入離線包：{link}")
    return {
        "boards.zip": boards,
        "boards.tar.gz": boards,
        "bridgeDealer.tar.gz": site,
    }


def write_tar(path, files):
    with path.open("wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode="w") as archive:
            for name in files:
                data = (ROOT / name).read_bytes()
                entry = tarfile.TarInfo(name)
                entry.size = len(data)
                archive.addfile(entry, io.BytesIO(data))


def build(packages):
    # Install boards.zip first because the full offline site links to it.
    with TemporaryDirectory(dir=ROOT) as tmp:
        for name, files in packages.items():
            target = Path(tmp, name)
            if name.endswith(".zip"):
                with zipfile.ZipFile(target, "w") as archive:
                    for file in files:
                        archive.writestr(zipfile.ZipInfo(file), (ROOT / file).read_bytes(),
                                         compress_type=zipfile.ZIP_DEFLATED)
            else:
                write_tar(target, files)
            target.replace(ROOT / name)


def verify(packages):
    for name, files in packages.items():
        path = ROOT / name
        try:
            if name.endswith(".zip"):
                with zipfile.ZipFile(path) as archive:
                    ok = sorted(archive.namelist()) == sorted(files) and all(
                        archive.read(f) == (ROOT / f).read_bytes() for f in files)
            else:
                with tarfile.open(path, "r:gz") as archive:
                    ok = sorted(archive.getnames()) == sorted(files) and all(
                        archive.getmember(f).isfile() and
                        archive.extractfile(f).read() == (ROOT / f).read_bytes() for f in files)
        except (OSError, EOFError, tarfile.TarError, zipfile.BadZipFile):
            ok = False
        if not ok:
            raise ValueError(f"{name} 缺少、損壞或已過期，請執行 python3 package_site.py")


def stage_site(destination, packages):
    if destination.exists() and (not destination.is_dir() or any(destination.iterdir())):
        raise ValueError(f"請指定空的網站輸出目錄：{destination}")
    for name in sorted(set(packages["bridgeDealer.tar.gz"]).union(packages)):
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="只核對現有下載包")
    mode.add_argument("--site", type=Path, metavar="DIR", help="核對下載包後，將公開檔案複製到空目錄")
    args = parser.parse_args()
    try:
        packages = package_files()
        if args.check or args.site:
            verify(packages)
            if args.site:
                stage_site(args.site, packages)
        else:
            build(packages)
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
