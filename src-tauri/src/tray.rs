use std::sync::RwLock;
use tauri::menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime};
pub const TRAY_ID: &str = "sow-tray";
static LAST_CHAR_NAME: RwLock<String> = RwLock::new(String::new());
static LAST_LANG: RwLock<String> = RwLock::new(String::new());
pub fn set_companion_tray_lang<R: Runtime>(app: &AppHandle<R>, lang: &str) {
    if let Ok(mut lock) = LAST_LANG.write() {
        *lock = lang.to_string();
    }
    sync_tray_click_through(app, crate::commands::companion::get_companion_click_through());
}
pub fn show_companion_tray<R: Runtime>(app: &AppHandle<R>, char_name: &str) -> tauri::Result<()> {
    if let Ok(mut lock) = LAST_CHAR_NAME.write() {
        *lock = char_name.to_string();
    }
    remove_companion_tray(app);
    let click_through = crate::commands::companion::get_companion_click_through();
    let menu = build_companion_menu(app, char_name, click_through)?;
    let tooltip = format!("Soul of Waifu — {}", char_name);
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip(&tooltip)
        .show_menu_on_left_click(false)
        .on_menu_event(handle_menu_event)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_dashboard(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}
fn build_companion_menu<R: Runtime>(
    app: &AppHandle<R>,
    char_name: &str,
    click_through: bool,
) -> tauri::Result<Menu<R>> {
    let is_en = LAST_LANG.read().map(|l| l.as_str() == "en").unwrap_or(false);
    let char_title = format!("Soul Companion: {}", char_name);
    let title_item = MenuItem::with_id(app, "info", &char_title, false, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let open_text = if is_en { "Open main window" } else { "Открыть главное окно" };
    let open = MenuItem::with_id(app, "open", open_text, true, None::<&str>)?;
    let center_text = if is_en { "Center on screen" } else { "В центр экрана" };
    let center = MenuItem::with_id(app, "center", center_text, true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let ct_text = if is_en {
        if click_through {
            "Click-through: ON (Ctrl+Alt+C)"
        } else {
            "Click-through: OFF (Ctrl+Alt+C)"
        }
    } else {
        if click_through {
            "Клики сквозь окно: ВКЛ (Ctrl+Alt+C)"
        } else {
            "Клики сквозь окно: ВЫКЛ (Ctrl+Alt+C)"
        }
    };
    let toggle_ct = CheckMenuItem::with_id(
        app,
        "toggle_click_through",
        ct_text,
        true,
        click_through,
        None::<&str>,
    )?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let close_text = if is_en { "Close companion" } else { "Закрыть компаньона" };
    let quit_text = if is_en { "Exit application" } else { "Закрыть программу" };
    let close_comp = MenuItem::with_id(app, "close_companion", close_text, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", quit_text, true, None::<&str>)?;
    Menu::with_items(
        app,
        &[
            &title_item,
            &sep1,
            &open,
            &center,
            &sep2,
            &toggle_ct,
            &sep3,
            &close_comp,
            &quit,
        ],
    )
}
pub fn remove_companion_tray<R: Runtime>(app: &AppHandle<R>) {
    if let Some(tray) = app.remove_tray_by_id(TRAY_ID) {
        let _ = tray.set_visible(false);
    }
}
pub fn sync_tray_click_through<R: Runtime>(app: &AppHandle<R>, checked: bool) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let char_name = LAST_CHAR_NAME.read().map(|s| s.clone()).unwrap_or_default();
        if !char_name.is_empty() {
            if let Ok(menu) = build_companion_menu(app, &char_name, checked) {
                let _ = tray.set_menu(Some(menu));
            }
        }
    }
}
fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    match event.id().as_ref() {
        "open" => show_dashboard(app),
        "center" => {
            let _ = app.emit(
                crate::commands::companion::COMPANION_CENTER_REQUEST_EVENT,
                (),
            );
        }
        "toggle_click_through" => {
            crate::commands::companion::toggle_companion_click_through_generic(app);
        }
        "close_companion" => {
            let _ = app.emit(crate::commands::companion::COMPANION_CLOSE_REQUEST_EVENT, ());
        }
        "quit" => {
            match app.get_webview_window("main") {
                Some(main) => {
                    let _ = main.close();
                }
                None => app.exit(0),
            }
        }
        _ => {}
    }
}
pub fn show_dashboard<R: Runtime>(app: &AppHandle<R>) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
}
