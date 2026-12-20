use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use crate::services::StorageService;
use crate::services::AppLogger;
pub const MAIN_WINDOW_LABEL: &str = "main";
pub const CALLING_WINDOW_LABEL: &str = "calling";
pub const CALLING_CLOSE_REQUEST_EVENT: &str = "calling_window_close_requested";
static CALLING_DESTROY_EXPECTED: AtomicBool = AtomicBool::new(false);
static CALLING_WINDOW_GENERATION: AtomicU64 = AtomicU64::new(0);
static CALL_SELECTION: std::sync::Mutex<Option<serde_json::Value>> = std::sync::Mutex::new(None);
static CALL_SELECTION_ID: AtomicU64 = AtomicU64::new(0);

#[tauri::command]
pub fn calling_selection(window: WebviewWindow) -> Option<serde_json::Value> {
    if window.label() != CALLING_WINDOW_LABEL {
        return None;
    }
    CALL_SELECTION.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

fn build_calling_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    WebviewWindowBuilder::new(
        app,
        CALLING_WINDOW_LABEL,
        WebviewUrl::App("index.html#calling".into()),
    )
    .title("Soul of Waifu System")
    .inner_size(900.0, 900.0)
    .min_inner_size(720.0, 640.0)
    .decorations(false)
    .transparent(true)
    .center()
    .shadow(true)
    .visible(false)
    .build()
    .map_err(|e| format!("Cannot create the call window: {e}"))
}
fn ensure_calling_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    CALLING_WINDOW_GENERATION.fetch_add(1, Ordering::SeqCst);
    CALLING_DESTROY_EXPECTED.store(false, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window(CALLING_WINDOW_LABEL) {
        return Ok(window);
    }
    build_calling_window(app)
}
fn schedule_calling_window_destroy(window: WebviewWindow) {
    let generation = CALLING_WINDOW_GENERATION.load(Ordering::SeqCst);
    CALLING_DESTROY_EXPECTED.store(true, Ordering::SeqCst);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(400)).await;
        if CALLING_WINDOW_GENERATION.load(Ordering::SeqCst) == generation {
            let _ = window.destroy();
        }
    });
}
pub fn consume_calling_destroy_expected() -> bool {
    CALLING_DESTROY_EXPECTED.swap(false, Ordering::SeqCst)
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CallingWindowSignal {
    CloseRequested,
    Destroyed,
    Other,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CallingWindowEventAction {
    AskOverlayToClose,
    RestoreMain,
    Ignore,
}
pub fn calling_window_event_action(
    label: &str,
    signal: CallingWindowSignal,
) -> CallingWindowEventAction {
    if label != CALLING_WINDOW_LABEL {
        return CallingWindowEventAction::Ignore;
    }
    match signal {
        CallingWindowSignal::CloseRequested => CallingWindowEventAction::AskOverlayToClose,
        CallingWindowSignal::Destroyed => CallingWindowEventAction::RestoreMain,
        CallingWindowSignal::Other => CallingWindowEventAction::Ignore,
    }
}
pub fn restore_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
}
fn hide_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main.hide();
    }
}
fn reveal_calling_window(app: &AppHandle) -> Result<(), String> {
    let window = ensure_calling_window(app)?;
    window.show().map_err(|e| format!("Cannot show the call window: {e}"))?;
    window.set_focus().map_err(|e| format!("Cannot focus the call window: {e}"))?;
    Ok(())
}
#[tauri::command]
pub async fn open_calling_window(
    app: AppHandle,
    char_name: String,
    character: serde_json::Value,
) -> Result<(), String> {
    if !StorageService::character_exists(&char_name) {
        return Err(format!("Cannot open calling window: character \"{}\" does not exist.", char_name));
    }
    let selection = serde_json::json!({
        "character": character,
        "charName": char_name,
        "revision": CALL_SELECTION_ID.fetch_add(1, Ordering::SeqCst) + 1
    });
    *CALL_SELECTION.lock().unwrap_or_else(|e| e.into_inner()) = Some(selection.clone());
    reveal_calling_window(&app)?;
    hide_main_window(&app);
    super::voice::remember_companion_open(&app);
    if let Some(window) = app.get_webview_window(CALLING_WINDOW_LABEL) {
        let _ = window.emit("calling_character_selected", selection);
    }
    let _ = app.emit("discord_rpc_update", serde_json::json!({
        "state": format!("In Voice Call with {}", char_name),
        "details": "Soul of Waifu System",
        "charName": char_name
    }));
    AppLogger::info("call", &format!("Voice call window opened ({}).", char_name));
    Ok(())
}
#[tauri::command]
pub async fn close_calling_window(app: AppHandle) -> Result<(), String> {
    *CALL_SELECTION.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let window = app.get_webview_window(CALLING_WINDOW_LABEL);
    if let Some(window) = window {
        let _ = window.hide();
        schedule_calling_window_destroy(window);
    }
    restore_main_window(&app);
    super::voice::release_voice_owner("call".to_string());
    super::voice::restore_companion_if_needed(&app);
    let _ = app.emit("discord_rpc_update", serde_json::json!({
        "state": "Idling",
        "details": "Main Hub"
    }));
    AppLogger::info("call", "Voice call window closed.");
    Ok(())
}
