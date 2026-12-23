mod backup;
mod export;
mod fonts;
mod package;
mod plugin_server;
mod process;
mod shelf;
mod snapshots;
mod storage;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(shelf::ShelfState::new())
        .setup(|app| {
            // The shelf's background clipboard/Desktop-screenshot watcher
            // (shelf.rs) — spawned once here and left running for the app's
            // whole lifetime, same reasoning as the global shortcut below:
            // this needs a persistent loop, not a one-shot shell-out. It
            // does nothing until `start_shelf_watch` flips `ShelfState.active`
            // (a Settings toggle, off by default), so this alone doesn't
            // start reading the clipboard.
            tauri::async_runtime::spawn(shelf::run_watch_loop(app.handle().clone()));

            // Localhost receiver for the Figma plugin (task 56, plugin_server.rs):
            // a tiny 127.0.0.1 HTTP listener the plugin POSTs an exported
            // selection to, which lands in the Shelf. Always-on and idle (one
            // thread blocked on accept), like the shelf loop above; it only
            // ever writes into ~/Moodboards/.shelf/ in response to an explicit
            // POST, never reads anything unprompted.
            plugin_server::spawn_plugin_server(app.handle().clone());

            // ⌃⌥M (Control+Option+M) shows or hides the Float window from any
            // app, per the wireframe. Only the hotkey lives here; what it does
            // (switch to Float mode, show/hide) is app/React state, so this
            // just tells the frontend a key was pressed and lets it decide —
            // see the "toggle-float" listener in src/App.tsx.
            #[cfg(desktop)]
            {
                use tauri::Emitter;
                use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

                let float_shortcut = Shortcut::new(Some(Modifiers::CONTROL.union(Modifiers::ALT)), Code::KeyM);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_handler(move |app_handle, shortcut, event| {
                            if shortcut == &float_shortcut && event.state() == ShortcutState::Pressed {
                                let _ = app_handle.emit("toggle-float", ());
                            }
                        })
                        .build(),
                )?;
                app.global_shortcut().register(float_shortcut)?;
            }

            // A real File menu (macOS menu bar) — Open/Save As/Save All
            // (task 48). Rust's job here is only "which item was clicked":
            // it emits a plain `menu-action` event with that item's name and
            // nothing else, same division of labor as the global shortcut
            // above — the frontend (App.tsx) already has working
            // open/save-as/save-all behavior wired to a keyboard shortcut,
            // so this just gives the exact same callbacks a second way in.
            //
            // Starts from Tauri's own platform-default menu (`Menu::default`,
            // which gives the usual App/Edit/Window/Help structure) and
            // extends its *existing* "File" submenu (on macOS that default
            // already has one, holding only "Close Window") rather than
            // inserting a second top-level "File" — caught live, in the real
            // app, when `menu.insert(&file_menu, 1)` on a first attempt
            // produced two separate "File" entries in the menu bar, since
            // `Menu::default` already supplies its own. Building the menu
            // from scratch instead of extending the default was avoided for
            // a separate reason: WKWebView's responder chain on macOS leans
            // on the Edit menu's Cut/Copy/Paste/Undo/Redo key equivalents
            // actually existing for those to work reliably in text fields,
            // and losing that to gain a File menu would be a worse trade
            // than this app has ever asked for.
            #[cfg(desktop)]
            {
                use tauri::menu::{Menu, MenuItemBuilder};
                use tauri::Emitter;

                let open_item = MenuItemBuilder::with_id("menu_open", "Open Board…")
                    .accelerator("CmdOrCtrl+O")
                    .build(app)?;
                let save_as_item = MenuItemBuilder::with_id("menu_save_as", "Save As…")
                    .accelerator("CmdOrCtrl+Shift+S")
                    .build(app)?;
                let save_all_item = MenuItemBuilder::with_id("menu_save_all", "Save All")
                    .accelerator("CmdOrCtrl+S")
                    .build(app)?;

                let app_handle = app.handle().clone();
                let menu = Menu::default(&app_handle)?;
                let file_submenu = menu
                    .items()?
                    .into_iter()
                    .find_map(|item| {
                        let submenu = item.as_submenu()?.clone();
                        (submenu.text().ok()?.trim_end_matches("...") == "File").then_some(submenu)
                    })
                    .expect("Menu::default() always includes a File submenu on desktop targets");
                file_submenu.insert_items(&[&open_item, &save_as_item, &save_all_item], 0)?;
                file_submenu.insert(
                    &tauri::menu::PredefinedMenuItem::separator(&app_handle)?,
                    3,
                )?;
                app.set_menu(menu)?;

                app.on_menu_event(move |_app, event| {
                    let action = match event.id().as_ref() {
                        "menu_open" => "open",
                        "menu_save_as" => "save-as",
                        "menu_save_all" => "save-all",
                        _ => return,
                    };
                    let _ = app_handle.emit("menu-action", action);
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage::save_board,
            storage::list_boards,
            storage::load_board,
            storage::save_thumbnail,
            storage::load_thumbnail,
            storage::load_image,
            storage::get_boards_dir,
            storage::reveal_boards_dir,
            storage::duplicate_board,
            storage::delete_board,
            backup::run_backup,
            backup::reveal_path,
            fonts::list_system_fonts,
            fonts::list_google_fonts,
            export::choose_save_path,
            export::choose_folder,
            export::choose_open_file,
            export::write_export_file,
            export::write_png_as_pdf,
            package::export_board_package,
            package::import_board_package,
            snapshots::save_snapshot,
            snapshots::list_snapshots,
            snapshots::load_snapshot,
            snapshots::delete_snapshot,
            shelf::start_shelf_watch,
            shelf::stop_shelf_watch,
            shelf::list_shelf_items,
            shelf::load_shelf_image,
            shelf::remove_shelf_item,
            shelf::clear_shelf,
            shelf::set_shelf_max_items,
            shelf::set_shelf_watch_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running Moodboard Companion");
}
