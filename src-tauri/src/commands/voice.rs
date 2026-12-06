use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager};
static VOICE_OWNER_CALL: AtomicBool = AtomicBool::new(false);
static VOICE_OWNER_PET: AtomicBool = AtomicBool::new(false);
fn slot(owner: &str) -> Option<&'static AtomicBool> {
    match owner {
        "call" => Some(&VOICE_OWNER_CALL),
        "pet" => Some(&VOICE_OWNER_PET),
        _ => None,
    }
}
fn other_slot(owner: &str) -> Option<&'static AtomicBool> {
    match owner {
        "call" => Some(&VOICE_OWNER_PET),
        "pet" => Some(&VOICE_OWNER_CALL),
        _ => None,
    }
}
#[tauri::command]
pub fn acquire_voice_owner(owner: String) -> bool {
    let Some(mine) = slot(&owner) else {
        return false;
    };
    if mine.load(Ordering::SeqCst) {
        return true;
    }
    if let Some(other) = other_slot(&owner) {
        if other.load(Ordering::SeqCst) {
            return false;
        }
    }
    mine.store(true, Ordering::SeqCst);
    if let Some(other) = other_slot(&owner) {
        if other.load(Ordering::SeqCst) {
            mine.store(false, Ordering::SeqCst);
            return false;
        }
    }
    true
}
#[tauri::command]
pub fn release_voice_owner(owner: String) {
    if let Some(mine) = slot(&owner) {
        mine.store(false, Ordering::SeqCst);
    }
}
static COMPANION_WAS_OPEN: AtomicBool = AtomicBool::new(false);
pub(crate) fn remember_companion_open(app: &AppHandle) {
    let was = app
        .get_webview_window("companion")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    COMPANION_WAS_OPEN.store(was, Ordering::SeqCst);
    if was {
        if let Some(w) = app.get_webview_window("companion") {
            let _ = w.emit(super::companion::COMPANION_HIDDEN_EVENT, serde_json::json!({}));
            let _ = w.hide();
        }
        release_voice_owner("pet".to_string());
    }
}
pub(crate) fn restore_companion_if_needed(app: &AppHandle) {
    if COMPANION_WAS_OPEN.swap(false, Ordering::SeqCst) {
        if let Some(w) = app.get_webview_window("companion") {
            let _ = w.show();
        }
    }
}
