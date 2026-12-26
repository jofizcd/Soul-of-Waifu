#[cfg(target_os = "windows")]
use tauri::Manager;
use tauri::{AppHandle, Runtime};
pub fn start_companion_hotkey_listener<R: Runtime>(app: AppHandle<R>) {
    #[cfg(target_os = "windows")]
    {
        std::thread::spawn(move || {
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT,
            };
            use windows::Win32::UI::WindowsAndMessaging::{
                GetMessageW, MSG, WM_HOTKEY, WM_QUIT,
            };
            const HOTKEY_ID: i32 = 0x534F;
            const VK_C: u32 = 0x43;
            unsafe {
                let modifiers: HOT_KEY_MODIFIERS = MOD_CONTROL | MOD_ALT | MOD_NOREPEAT;
                if let Err(e) = RegisterHotKey(None, HOTKEY_ID, modifiers, VK_C) {
                    crate::services::AppLogger::warn(
                        "hotkey",
                        &format!("Failed to register Ctrl+Alt+C hotkey: {}", e),
                    );
                    return;
                }
                crate::services::AppLogger::info(
                    "hotkey",
                    "Global hotkey registered: Ctrl+Alt+C toggles Companion click-through.",
                );
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    if msg.message == WM_HOTKEY && msg.wParam.0 as i32 == HOTKEY_ID {
                        if let Some(comp_win) = app.get_webview_window("companion") {
                            if comp_win.is_visible().unwrap_or(false) {
                                crate::commands::companion::toggle_companion_click_through_generic(&app);
                            }
                        }
                    } else if msg.message == WM_QUIT {
                        break;
                    }
                }
                let _ = UnregisterHotKey(None, HOTKEY_ID);
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        crate::services::AppLogger::warn(
            "platform",
            &format!(
                "PLATFORM_UNSUPPORTED:global_hotkey:{} — hidden global Ctrl+Alt+C is unavailable; Ctrl+Alt+C works while the Companion window is focused, and the tray menu toggles click-through from anywhere.",
                std::env::consts::OS
            ),
        );
    }
}
