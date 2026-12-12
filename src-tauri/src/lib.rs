#[cfg(desktop)]
fn menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem, Submenu};

    let menu = Menu::default(app)?;
    let table = Submenu::new(app, "牌桌", true)?;
    for (id, label, shortcut) in [
        ("dealBtn", "發牌／發下一副", "CmdOrCtrl+N"),
        ("systemBtn", "查制度與試算", "CmdOrCtrl+F"),
        ("boardsBtn", "瀏覽牌庫", "CmdOrCtrl+B"),
        ("settingsBtn", "發牌設定", "CmdOrCtrl+,"),
    ] {
        table.append(&MenuItem::with_id(app, id, label, true, Some(shortcut))?)?;
    }
    menu.insert(&table, 1)?;
    Ok(menu)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init());

    #[cfg(desktop)]
    let builder = builder.menu(menu).on_menu_event(|app, event| {
        use tauri::Emitter;
        let id = event.id().as_ref();
        if id.ends_with("Btn") {
            let _ = app.emit_to("main", "table-action", id);
        }
    });

    builder
        .run(tauri::generate_context!())
        .expect("無法啟動 Bridge Dealer");
}
