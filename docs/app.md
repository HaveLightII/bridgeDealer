# Bridge Dealer App

[網站說明](../README.md) · [網站維護](maintenance.md)

macOS 和 Android 共用同一份牌桌、叫牌規則與制度資料。安裝後可以離線發牌、試算、瀏覽 316 副靜態牌局及查閱兩份制度 PDF。從「牌庫」或「查原文」返回時，手牌和本副叫序會保留。發下一副或關閉 App 時不保存牌局。

## 操作

- 牌桌上方有「牌庫」「制度」「全螢幕」「設定」和「發牌」。macOS 也可從系統選單「牌桌」操作。⌘N 發牌，⌘F 開啟制度，⌘B 開啟牌庫，⌘, 切換設定。查看制度或牌庫時會暫停牌桌快捷鍵，以免清掉目前的手牌。
- 按「匯出圖片」會儲存當前桌面的 PNG，蓋住的手牌仍會蓋住。「複製牌型」在組局者的裝置上會複製整副牌。若只想讓各家看自己的手牌，請在發牌前選「分享座位連結」。
- App 在本機產生指向 GitHub Pages 的連結。牌局內容放在網址的 `#hand=` 片段。接收者只需要瀏覽器，請勿公開座位連結。
- 「牌庫 → 儲存 ZIP」和「制度 → 查原文 → 儲存 PDF」使用系統的儲存對話框。Android 返回鍵可退回上一層、關閉設定或退出全螢幕。

## 建置

在專案根目錄執行。一般網站的 `make check` 不需要 Tauri 或 npm 套件。App 需 Python 3.9 以上、Node.js 22.13 以上、Rust 1.90 以上與 Tauri CLI 2。macOS 需安裝 Xcode Command Line Tools。

```sh
cargo tauri --version
# 若尚未安裝 CLI，可執行 cargo install tauri-cli --version '^2' --locked
npm ci --omit=optional --ignore-scripts
make check
cargo tauri dev
```

`cargo tauri dev` 和建置指令會先執行 [package_app.py](../package_app.py)，在 `_app/` 建立網頁副本。修改網頁後重新執行 `python3 -B package_app.py` 或重啟開發指令。修改網站共用檔案後，依[維護指南](maintenance.md)重建離線下載包。

### macOS

```sh
cargo tauri build --bundles app --ci
```

輸出在 `src-tauri/target/release/bundle/macos/Bridge Dealer.app`，預設使用建置主機的架構。目標系統為 macOS 13 以上，預設使用本機 ad hoc 簽章，未經 Apple 公證。可用 Finder 開啟，或複製到「應用程式」。

### Android

已包含 `src-tauri/gen/android`，不必重新初始化。以下範例適用於本機的 macOS、JDK 17、Android SDK 37、NDK 28 和 ARM64 裝置。其他環境請依實際安裝位置調整。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
export ANDROID_HOME="$HOME/Android/Sdk"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
rustup target add aarch64-linux-android
cargo tauri android build --debug --apk --target aarch64 --ci
```

在 `src-tauri/gen/android/app/build/outputs/apk/universal/debug/` 下取得測試用 APK。此指令使用本機 Android 偵錯簽章。雖然輸出目錄名稱是 `universal`，加上 `--target aarch64` 後只包含 ARM64 程式庫。

若要取得較小的安裝檔，請建置 release 版。以下範例先檢查 APK 對齊，再以 Uber APK Signer 及本機偵錯金鑰簽署。請將 `UBER_APK_SIGNER` 設為工具的 JAR 路徑，並依已安裝的 Build Tools 版本調整路徑。

```sh
cargo tauri android build --apk --target aarch64 --ci
apk=src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk
"$ANDROID_HOME/build-tools/36.0.0/zipalign" -c -P 16 4 "$apk" &&
  java -jar "$UBER_APK_SIGNER" -a "$apk" --skipZipAlign --ksDebug "$HOME/.android/debug.keystore" -o dist
```

覆蓋安裝必須沿用原簽章。其他電腦產生的偵錯金鑰通常不同。若要上架，請使用專用的正式簽章，切勿提交金鑰。

## 維護邊界

- [package_site.py](../package_site.py) 提供公開資源清單和牌庫索引。App 只複製清單內的網頁、資源和已核對的牌庫 ZIP，再加上 [app/](../app/) 的介面及 PDF.js 閱讀程式。不要把 Tauri 的 `frontendDist` 指向專案根目錄。
- [app/app.js](../app/app.js) 負責工具列、系統儲存、剪貼簿和分享網址。[app/pdf.js](../app/pdf.js) 只在開啟原文時載入 PDF.js。網站仍可直接開啟 `index.html`。
- [src-tauri/](../src-tauri/) 管理視窗、原生選單、平台工程和權限。Android 入口另處理系統列、螢幕缺口與鍵盤留白。升級 Tauri 後請重新測試直橫向、返回鍵、PDF 指定頁、儲存與取消。
