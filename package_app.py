"""從網站的公開清單準備 Tauri WebView，不複製整個工作目錄。"""
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from package_site import ROOT, package_files, verify


def stage_app(destination, pdf=ROOT / "node_modules/pdfjs-dist"):
    packages = package_files()
    verify({"boards.zip": packages["boards.zip"]})
    if not (pdf / "legacy/build/pdf.min.mjs").is_file():
        raise ValueError("請先執行 npm ci --omit=optional --ignore-scripts")
    if destination.exists() and (not destination.is_dir() or destination.is_symlink()
                                 or not (destination / "app.js").is_file()):
        raise ValueError(f"請確認 App 輸出目錄不是其他資料：{destination}")

    with TemporaryDirectory(dir=destination.parent) as tmp:
        build = Path(tmp) / "web"
        build.mkdir()
        for name in packages["bridgeDealer.tar.gz"]:
            if name in ("index.html", "staticDealer.py"):
                continue
            target = build / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, target)

        html = (ROOT / "index.html").read_text(encoding="utf-8")
        dialogs = (ROOT / "app/dialogs.html").read_text(encoding="utf-8")
        if "</head>" not in html or "</body>" not in html:
            raise ValueError("首頁缺少 </head> 或 </body>，無法加入 App 工具列")
        html = html.replace("</head>", '  <link rel="stylesheet" href="app.css">\n'
                                        '  <script defer src="app.js"></script>\n</head>')
        (build / "index.html").write_text(html.replace("</body>", dialogs + "</body>"), encoding="utf-8")
        for name in ("app.js", "app.css", "pdf.js"):
            shutil.copyfile(ROOT / "app" / name, build / name)

        # Only the browser runtime, font resources and their licenses are needed.
        vendor = build / "pdfjs"
        vendor.mkdir()
        for name in ("pdf.min.mjs", "pdf.worker.min.mjs"):
            shutil.copyfile(pdf / "legacy/build" / name, vendor / name)
        shutil.copyfile(pdf / "LICENSE", vendor / "LICENSE")
        for name in ("cmaps", "standard_fonts"):
            shutil.copytree(pdf / name, vendor / name)

        if destination.exists():
            destination.rename(Path(tmp) / "old")
        build.rename(destination)


if __name__ == "__main__":
    try:
        stage_app(ROOT / "_app")
    except (OSError, ValueError) as error:
        raise SystemExit(str(error))
