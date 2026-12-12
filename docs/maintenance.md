# 維護指南

[使用說明](../README.md) · [互動牌桌](../index.html) · [靜態牌庫](../boards/index.html)

這是純靜態網站。開啟 `index.html` 即可使用，首頁、手牌分享與制度 PDF 皆須支援離線開啟及子路徑部署。以下指令在專案根目錄執行。

## 檔案分工

| 要修改的部分 | 入口 |
| --- | --- |
| 牌桌、分享、全螢幕、手機操作 | [index.html](../index.html)、[dealer.js](../assets/dealer.js)、[table.css](../assets/table.css) |
| 制度速查、版本對照、試算介面與原文連結 | [reader.js](../assets/systems/reader.js)、[reader.css](../assets/systems/reader.css) |
| 解析叫序、補 Pass、檢查合法性與比對情境 | [auction.js](../assets/systems/auction.js) 的 `parse()` 和 `context()` |
| 根據一手明牌、位置與情境列出叫品、理由及出處 | [calls.js](../assets/systems/calls.js) 的 `candidateCalls()` |
| 匯出制度資料 | [export_system.py](../export_system.py) 產生 [data.js](../assets/systems/data.js) |
| 純 HTML 牌庫 | [staticDealer.py](../staticDealer.py) 產生 [boards/](../boards/) |
| 下載包與公開網站 | [package_site.py](../package_site.py) |
| 測試與自動檢查 | [tests/](../tests/)、[Makefile](../Makefile)、[GitHub Actions](../.github/workflows/check-downloads.yml) |

## 日常檢查

建議使用 Python 3.9 以上、Node.js 20 以上及 Make。一般測試和打包只用標準函式庫，不需要原始活頁簿。

| 指令 | 用途 |
| --- | --- |
| `make test` | 測試叫序、候選叫品與打包流程。測試用的牌局產生在暫存目錄 |
| `make package` | 依現有檔案重建三個下載包，保留原本的牌局 |
| `make check` | 執行測試，並逐檔核對三個下載包。推送和拉取請求也會執行這項檢查 |

沒有 Make 時，可直接用 `python3 package_site.py` 打包。以下三個指令合起來等同 `make check`。

```sh
node --test tests/*.test.cjs
python3 -B -m unittest discover -s tests
python3 package_site.py --check
```

修改首頁、公開資源、靜態牌庫或產生器後，執行 `make package`、`make check` 及 `git diff --check`，將變動的下載包一起提交。新增網站資源時，請更新 `package_site.py` 的 `ASSETS`。第三方程式和授權檔都要保留。

## 更新制度

只有更新 [data.js](../assets/systems/data.js) 時需要本機整理版和 openpyxl。把原始活頁簿放在 `private/制度整理版.xlsx`。舊版根目錄的同名檔仍可讀取，兩處都有檔案時優先使用 `private/`。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install openpyxl
.venv/bin/python export_system.py --check
```

`--check` 只比對資料。若有差異，先核對 `SHEETS` 的工作表、列號和欄位，確認不包含隊員資料或原卡影像，再執行以下指令。

```sh
.venv/bin/python export_system.py
git diff -- assets/systems/data.js
```

資料鍵值沿用工作表列號，調整時也要檢查 `reader.js` 的版本對照、`auction.js` 的情境和 `calls.js` 的規則。制度有歧義時，先列整理版，再並列 2026 卡和 2020 講義的條件與出處。牌型按 ♠、♥、♦、♣ 排列。

## 重新發牌

只有需要更換整批牌局時才執行。這會覆寫同名牌局和索引。要先預覽，可把 `--out` 換成新的暫存目錄。加上 `--seed 整數` 可重現同一批牌。

```sh
python3 staticDealer.py --out boards --random-count 200 --with-duplicate --with-three-player
make package
make check
```

目前有四人隨機 200 副、複式 16 副、三人 100 副。打包只收錄牌庫索引列出的牌局。若改變牌局數量，請同步檢查目錄中是否留有舊檔，以及 [開叫測試](../tests/calls.test.cjs) 的樣本數。牌庫沒有專家答案，測試只能檢查規則輸出與邊界。

## 準備公開網站

```sh
python3 package_site.py --site _site
```

指令會先核對下載包，再把首頁、核准的資源、牌庫、產生器與三個下載包複製到指定目錄。請使用空目錄或新路徑，避免把舊檔一起上傳。這個步驟只產生本機檔案。可直接開啟 `_site/index.html` 測試。

[GitHub Pages 工作流程](../.github/workflows/pages.yml) 手動觸發時使用相同指令。其他平台也只上傳這份輸出。專案根目錄可能含私人來源，不可整份部署。將 Git 歷史公開前需另外確認過往提交。
