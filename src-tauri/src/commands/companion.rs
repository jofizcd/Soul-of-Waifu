use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use tauri::{
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use crate::models::SystemMetrics;
use crate::services::StorageService;
use crate::services::AppLogger;
pub const COMPANION_CLOSE_REQUEST_EVENT: &str = "companion_window_close_requested";
pub const COMPANION_TOGGLE_CLICK_THROUGH_EVENT: &str = "companion_toggle_click_through";
pub const COMPANION_HIDDEN_EVENT: &str = "companion_window_hidden";
pub const COMPANION_CENTER_REQUEST_EVENT: &str = "companion_center_requested";
const COMPANION_LABEL: &str = "companion";
const COMPANION_MENU_LABEL: &str = "companion-menu";
const COMPANION_MENU_WIDTH: f64 = 296.0;
const COMPANION_MENU_HEIGHT: f64 = 456.0;
static COMPANION_DESTROY_EXPECTED: AtomicBool = AtomicBool::new(false);
static COMPANION_WINDOW_GENERATION: AtomicU64 = AtomicU64::new(0);
static COMPANION_MENU_GENERATION: AtomicU64 = AtomicU64::new(0);
struct CompanionMenuLifecycle {
    ready: bool,
    pending: Option<serde_json::Value>,
}

static COMPANION_MENU: Mutex<CompanionMenuLifecycle> = Mutex::new(CompanionMenuLifecycle {
    ready: false,
    pending: None,
});

fn clear_pending_menu_open() {
    if let Ok(mut menu) = COMPANION_MENU.lock() {
        menu.pending = None;
    }
}

fn show_companion_menu(window: &WebviewWindow, payload: serde_json::Value) {
    let _ = window.emit("companion_menu_opened", serde_json::json!({ "data": payload }));
    let _ = window.show();
    let _ = window.set_focus();
}

fn build_companion_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    WebviewWindowBuilder::new(
        app,
        COMPANION_LABEL,
        WebviewUrl::App("index.html#companion".into()),
    )
    .title("Soul Companion")
    .inner_size(440.0, 660.0)
    .min_inner_size(280.0, 420.0)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .skip_taskbar(true)
    .always_on_top(true)
    .focused(false)
    .center()
    .resizable(false)
    .visible(false)
    .build()
    .map_err(|e| format!("Cannot create the companion window: {e}"))
}
fn ensure_companion_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    COMPANION_WINDOW_GENERATION.fetch_add(1, Ordering::SeqCst);
    COMPANION_DESTROY_EXPECTED.store(false, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window(COMPANION_LABEL) {
        return Ok(window);
    }
    build_companion_window(app)
}
fn schedule_companion_window_destroy(window: WebviewWindow) {
    let generation = COMPANION_WINDOW_GENERATION.load(Ordering::SeqCst);
    COMPANION_DESTROY_EXPECTED.store(true, Ordering::SeqCst);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(400)).await;
        if COMPANION_WINDOW_GENERATION.load(Ordering::SeqCst) == generation {
            let _ = window.destroy();
        }
    });
}
fn schedule_menu_destroy(window: WebviewWindow, delay: std::time::Duration) {
    let generation = COMPANION_MENU_GENERATION.load(Ordering::SeqCst);
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(delay).await;
        if COMPANION_MENU_GENERATION.load(Ordering::SeqCst) == generation {
            let _ = window.destroy();
        }
    });
}
pub fn consume_companion_destroy_expected() -> bool {
    COMPANION_DESTROY_EXPECTED.swap(false, Ordering::SeqCst)
}
fn build_companion_menu_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    let window = WebviewWindowBuilder::new(
        app,
        COMPANION_MENU_LABEL,
        WebviewUrl::App("index.html#companion-menu".into()),
    )
    .title("Soul Companion Menu")
    .inner_size(COMPANION_MENU_WIDTH, COMPANION_MENU_HEIGHT)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .skip_taskbar(true)
    .always_on_top(true)
    .focused(false)
    .center()
    .resizable(false)
    .visible(false)
    .build()
    .map_err(|e| format!("Cannot create the companion menu window: {e}"))?;
    let app = app.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Focused(false)) {
            if let Some(menu) = app.get_webview_window(COMPANION_MENU_LABEL) {
                if !menu.is_focused().unwrap_or(false) {
                    let _ = menu.hide();
                }
            }
        }
    });
    Ok(window)
}
fn ensure_companion_menu_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    COMPANION_MENU_GENERATION.fetch_add(1, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window(COMPANION_MENU_LABEL) {
        return Ok(window);
    }
    if let Ok(mut menu) = COMPANION_MENU.lock() {
        menu.ready = false;
        menu.pending = None;
    }
    build_companion_menu_window(app)
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CompanionWindowSignal {
    CloseRequested,
    Destroyed,
    Other,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CompanionWindowEventAction {
    AskOverlayToClose,
    RestoreMain,
    Ignore,
}
pub fn companion_window_event_action(
    label: &str,
    signal: CompanionWindowSignal,
) -> CompanionWindowEventAction {
    if label != "companion" {
        return CompanionWindowEventAction::Ignore;
    }
    match signal {
        CompanionWindowSignal::CloseRequested => CompanionWindowEventAction::AskOverlayToClose,
        CompanionWindowSignal::Destroyed => CompanionWindowEventAction::RestoreMain,
        CompanionWindowSignal::Other => CompanionWindowEventAction::Ignore,
    }
}
pub const COMPANION_MIN_WIDTH: f64 = 280.0;
pub const COMPANION_MIN_HEIGHT: f64 = 420.0;
pub fn clamp_pet_size(width: f64, height: f64) -> (f64, f64) {
    let w = if width.is_finite() { width } else { 440.0 };
    let h = if height.is_finite() { height } else { 660.0 };
    (
        w.max(COMPANION_MIN_WIDTH),
        h.max(COMPANION_MIN_HEIGHT),
    )
}
static ACTIVE_COMPANION_CHARACTER: std::sync::RwLock<Option<serde_json::Value>> = std::sync::RwLock::new(None);
pub fn clear_active_companion_character() {
    if let Ok(mut lock) = ACTIVE_COMPANION_CHARACTER.write() {
        *lock = None;
    }
}
#[tauri::command]
pub async fn open_companion_window(
    app: AppHandle,
    char_name: String,
    character: serde_json::Value,
) -> Result<(), String> {
    if !StorageService::character_exists(&char_name) {
        return Err(format!("Cannot open companion: character \"{}\" does not exist.", char_name));
    }
    if let Ok(mut lock) = ACTIVE_COMPANION_CHARACTER.write() {
        *lock = Some(character.clone());
    }
    let window = ensure_companion_window(&app)?;
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    let _ = window.show();
    let _ = window.emit("companion_window_shown", serde_json::json!({}));
    let _ = window.emit("companion_character_selected", serde_json::json!({
        "charName": char_name,
        "character": character
    }));
    if let Ok(menu) = ensure_companion_menu_window(&app) {
        let _ = menu.emit("companion_character_selected", serde_json::json!({
            "charName": char_name,
            "character": character
        }));
    }
    let _ = app.emit("discord_rpc_update", serde_json::json!({
        "state": format!("Companion Overlay: {}", char_name),
        "details": "Soul Companion Mode",
        "charName": char_name
    }));
    if let Err(e) = crate::tray::show_companion_tray(&app, &char_name) {
        AppLogger::warn("companion", &format!("Failed to show companion tray: {}", e));
    }
    AppLogger::info("companion", &format!("Companion overlay opened ({}).", char_name));
    Ok(())
}
#[tauri::command]
pub async fn close_companion_window(app: AppHandle) -> Result<(), String> {
    COMPANION_CLICK_THROUGH.store(false, std::sync::atomic::Ordering::SeqCst);
    clear_active_companion_character();
    clear_pending_menu_open();
    if let Some(menu) = app.get_webview_window(COMPANION_MENU_LABEL) {
        let _ = menu.hide();
        schedule_menu_destroy(menu, std::time::Duration::from_millis(400));
    }
    if let Some(window) = app.get_webview_window(COMPANION_LABEL) {
        let _ = window.emit(COMPANION_HIDDEN_EVENT, serde_json::json!({}));
        let _ = window.set_ignore_cursor_events(false);
        let _ = window.hide();
        schedule_companion_window_destroy(window);
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
    super::voice::release_voice_owner("pet".to_string());
    crate::tray::remove_companion_tray(&app);
    let _ = app.emit("discord_rpc_update", serde_json::json!({
        "state": "Idling",
        "details": "Main Hub"
    }));
    AppLogger::info("companion", "Companion overlay closed.");
    Ok(())
}
#[tauri::command]
pub fn companion_is_open(app: AppHandle) -> bool {
    app.get_webview_window("companion")
        .map(|w| w.is_visible().unwrap_or(false))
        .unwrap_or(false)
}
pub static COMPANION_CLICK_THROUGH: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
pub fn get_companion_click_through() -> bool {
    COMPANION_CLICK_THROUGH.load(std::sync::atomic::Ordering::SeqCst)
}
pub fn toggle_companion_click_through_generic<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> bool {
    let current = COMPANION_CLICK_THROUGH.load(std::sync::atomic::Ordering::SeqCst);
    let new_val = !current;
    COMPANION_CLICK_THROUGH.store(new_val, std::sync::atomic::Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("companion") {
        let _ = window.set_ignore_cursor_events(new_val);
        let _ = window.emit(
            COMPANION_TOGGLE_CLICK_THROUGH_EVENT,
            serde_json::json!({ "clickThrough": new_val }),
        );
    }
    crate::tray::sync_tray_click_through(app, new_val);
    crate::services::AppLogger::info(
        "companion",
        &format!("Companion click-through toggled to: {}", new_val),
    );
    new_val
}
#[tauri::command]
pub async fn set_companion_click_through(app: AppHandle, click_through: bool) -> Result<(), String> {
    COMPANION_CLICK_THROUGH.store(click_through, std::sync::atomic::Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("companion") {
        window.set_ignore_cursor_events(click_through).map_err(|e| e.to_string())?;
    }
    crate::tray::sync_tray_click_through(&app, click_through);
    Ok(())
}
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PetHitBox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}
struct Silhouette {
    width: usize,
    height: usize,
    bits: Vec<u8>,
    updated: std::time::Instant,
}
static MASK: std::sync::RwLock<Option<Silhouette>> = std::sync::RwLock::new(None);
static VRM_INPUT: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn companion_mask(width: usize, height: usize, bits: String) -> Result<(), String> {
    use base64::Engine;
    if !(1..=512).contains(&width) || !(1..=512).contains(&height) || bits.len() > 44000 {
        return Err("Invalid mask size".into());
    }
    let bits = base64::engine::general_purpose::STANDARD
        .decode(bits)
        .map_err(|e| e.to_string())?;
    if bits.len() != (width * height).div_ceil(8) {
        return Err("Invalid mask".into());
    }
    *MASK.write().map_err(|e| e.to_string())? = Some(Silhouette {
        width,
        height,
        bits,
        updated: std::time::Instant::now(),
    });
    Ok(())
}

fn hit(x: f64, y: f64, w: f64, h: f64) -> bool {
    if let Ok(boxes) = COMPANION_HITBOXES.read() {
        if boxes
            .iter()
            .any(|b| x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)
        {
            return true;
        }
        if !VRM_INPUT.load(Ordering::Acquire) {
            return boxes.is_empty()
                && x >= w * 0.15
                && x <= w * 0.85
                && y >= h * 0.05
                && y <= h * 0.95;
        }
    }
    let Ok(mask) = MASK.read() else { return false };
    let Some(m) = mask.as_ref() else { return false };
    if m.updated.elapsed().as_millis() > 350 {
        return false;
    }
    let i = (y / h * m.height as f64) as usize * m.width + (x / w * m.width as f64) as usize;
    m.bits
        .get(i / 8)
        .is_some_and(|byte| byte & (1 << (i % 8)) != 0)
}
static COMPANION_HITBOXES: std::sync::RwLock<Vec<PetHitBox>> = std::sync::RwLock::new(Vec::new());
#[tauri::command]
pub fn update_companion_hitboxes(boxes: Vec<PetHitBox>, vrm: Option<bool>) -> Result<(), String> {
    if !vrm.unwrap_or(false) {
        if let Ok(mut mask) = MASK.write() {
            *mask = None;
        }
    }
    VRM_INPUT.store(vrm.unwrap_or(false), Ordering::Release);
    if let Ok(mut write) = COMPANION_HITBOXES.write() {
        *write = boxes;
    }
    Ok(())
}
#[tauri::command]
pub async fn open_companion_menu_window(
    app: AppHandle,
    screen_x: f64,
    screen_y: f64,
    payload: Option<serde_json::Value>,
) -> Result<(), String> {
    let cursor = app.cursor_position().ok();
    let mut effective_payload = payload.unwrap_or_else(|| serde_json::json!({}));
    let needs_char = effective_payload.get("char").map_or(true, |v| v.is_null());
    if needs_char {
        if let Some(cached_char) = ACTIVE_COMPANION_CHARACTER.read().ok().and_then(|r| r.clone()) {
            if let Some(obj) = effective_payload.as_object_mut() {
                obj.insert("char".to_string(), cached_char);
            }
        }
    }
    let menu_win = ensure_companion_menu_window(&app)?;
    let mut target_x = screen_x;
    let mut target_y = screen_y;
    if let Some(cursor) = cursor {
        target_x = cursor.x;
        target_y = cursor.y;
        if let Ok(Some(monitor)) = menu_win.monitor_from_point(cursor.x, cursor.y) {
            let area = monitor.work_area();
            let scale = monitor.scale_factor();
            let margin = 8.0 * scale;
            let left = f64::from(area.position.x) + margin;
            let top = f64::from(area.position.y) + margin;
            let right = f64::from(area.position.x) + f64::from(area.size.width) - margin;
            let bottom = f64::from(area.position.y) + f64::from(area.size.height) - margin;
            let width = COMPANION_MENU_WIDTH * scale;
            let height = COMPANION_MENU_HEIGHT * scale;
            if target_x + margin + width <= right {
                target_x += margin;
            } else {
                target_x -= width + margin;
            }
            if target_y + height > bottom {
                target_y = bottom - height;
            }
            target_x = target_x.clamp(left, (right - width).max(left));
            target_y = target_y.clamp(top, (bottom - height).max(top));
        }
        let _ = menu_win.set_position(tauri::PhysicalPosition::new(
            target_x.round() as i32,
            target_y.round() as i32,
        ));
    } else {
        let _ = menu_win.set_position(tauri::LogicalPosition::new(target_x, target_y));
    }
    let payload = {
        let mut menu = COMPANION_MENU.lock().map_err(|e| e.to_string())?;
        if menu.ready {
            Some(effective_payload)
        } else {
            menu.pending = Some(effective_payload);
            None
        }
    };
    if let Some(payload) = payload {
        show_companion_menu(&menu_win, payload);
    }
    Ok(())
}
#[tauri::command]
pub fn get_companion_character() -> Result<Option<serde_json::Value>, String> {
    Ok(ACTIVE_COMPANION_CHARACTER.read().ok().and_then(|r| r.clone()))
}

#[tauri::command]
pub async fn companion_menu_ready(window: WebviewWindow) -> Result<(), String> {
    if window.label() != COMPANION_MENU_LABEL {
        return Err("Only the Companion menu can register its readiness.".into());
    }
    let pending = {
        let mut menu = COMPANION_MENU.lock().map_err(|e| e.to_string())?;
        menu.ready = true;
        menu.pending.take()
    };
    if let Some(payload) = pending {
        show_companion_menu(&window, payload);
    }
    Ok(())
}
#[tauri::command]
pub async fn send_companion_menu_action(
    app: AppHandle,
    action: String,
) -> Result<(), String> {
    if let Some(companion_win) = app.get_webview_window("companion") {
        let _ = companion_win.emit("companion_menu_action", serde_json::json!({ "action": action }));
    }
    Ok(())
}
#[tauri::command]
pub async fn close_companion_menu_window(app: AppHandle) -> Result<(), String> {
    clear_pending_menu_open();
    if let Some(menu_win) = app.get_webview_window(COMPANION_MENU_LABEL) {
        let _ = menu_win.hide();
    }
    Ok(())
}
#[cfg(target_os = "windows")]
pub fn start_companion_hit_test_loop(app: AppHandle) {
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetWindowRect};
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    std::thread::spawn(move || {
        let mut last_ignore: Option<bool> = None;
        let mut forced_through = false;
        let mut was_down = false;
        let mut drag_inside = false;
        loop {
            std::thread::sleep(std::time::Duration::from_millis(8));
            let Some(window) = app.get_webview_window(COMPANION_LABEL) else {
                last_ignore = None;
                was_down = false;
                drag_inside = false;
                std::thread::sleep(std::time::Duration::from_millis(200));
                continue;
            };
            if !window.is_visible().unwrap_or(false) {
                last_ignore = None;
                was_down = false;
                drag_inside = false;
                std::thread::sleep(std::time::Duration::from_millis(200));
                continue;
            }
            if COMPANION_CLICK_THROUGH.load(Ordering::SeqCst) {
                forced_through = true;
                was_down = false;
                drag_inside = false;
                if last_ignore != Some(true) && window.set_ignore_cursor_events(true).is_ok() {
                    last_ignore = Some(true);
                }
                continue;
            }
            if forced_through {
                last_ignore = None;
                forced_through = false;
            }
            let mut pt = POINT { x: 0, y: 0 };
            unsafe {
                if GetCursorPos(&mut pt).is_err() {
                    continue;
                }
            }
            let Ok(raw_hwnd) = window.hwnd() else {
                continue;
            };
            let hwnd = HWND(raw_hwnd.0 as _);
            let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            unsafe {
                if GetWindowRect(hwnd, &mut rect).is_err() {
                    continue;
                }
            }
            let win_w = (rect.right - rect.left) as f64;
            let win_h = (rect.bottom - rect.top) as f64;
            if win_w <= 0.0 || win_h <= 0.0 {
                continue;
            }
            let scale = window.scale_factor().unwrap_or(1.0);
            let logical_x = (pt.x - rect.left) as f64 / scale;
            let logical_y = (pt.y - rect.top) as f64 / scale;
            let logical_w = win_w / scale;
            let logical_h = win_h / scale;
            let in_window = logical_x >= 0.0 && logical_x < logical_w && logical_y >= 0.0 && logical_y < logical_h;
            let should_ignore = if !in_window {
                true
            } else {
                let is_hit = hit(logical_x, logical_y, logical_w, logical_h);
                !is_hit
            };
            let down = unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) } < 0;
            if down && !was_down {
                drag_inside = !should_ignore && last_ignore == Some(false);
            } else if !down {
                drag_inside = false;
            }
            was_down = down;
            let ignore = should_ignore && !drag_inside;
            if last_ignore != Some(ignore) && window.set_ignore_cursor_events(ignore).is_ok() {
                last_ignore = Some(ignore);
            }
        }
    });
}
#[cfg(not(target_os = "windows"))]
pub fn start_companion_hit_test_loop(app: AppHandle) {
    use enigo::{Enigo, Mouse, Settings};
    std::thread::spawn(move || {
        let mut enigo: Option<Enigo> = Enigo::new(&Settings::default()).ok();
        let mut last_ignore: Option<bool> = None;
        let mut forced_through = false;
        let mut engine_logged = false;
        loop {
            std::thread::sleep(std::time::Duration::from_millis(30));
            let Some(window) = app.get_webview_window(COMPANION_LABEL) else {
                last_ignore = None;
                forced_through = false;
                std::thread::sleep(std::time::Duration::from_millis(200));
                continue;
            };
            if !window.is_visible().unwrap_or(false) {
                last_ignore = None;
                forced_through = false;
                std::thread::sleep(std::time::Duration::from_millis(200));
                continue;
            }
            if COMPANION_CLICK_THROUGH.load(Ordering::SeqCst) {
                forced_through = true;
                if last_ignore != Some(true) && window.set_ignore_cursor_events(true).is_ok() {
                    last_ignore = Some(true);
                }
                continue;
            }
            if forced_through {
                last_ignore = None;
                forced_through = false;
            }
            if enigo.is_none() {
                enigo = Enigo::new(&Settings::default()).ok();
            }
            let Some(engine) = enigo.as_ref() else {
                if !engine_logged {
                    engine_logged = true;
                    AppLogger::warn(
                        "platform",
                        &format!(
                            "PLATFORM_UNSUPPORTED:cursor_position:{} — click-through hit testing fallback unavailable.",
                            std::env::consts::OS
                        ),
                    );
                }
                continue;
            };
            let Ok((cursor_x, cursor_y)) = engine.location() else {
                continue;
            };
            let (Ok(outer), Ok(inner), Ok(scale)) = (
                window.outer_position(),
                window.inner_size(),
                window.scale_factor(),
            ) else {
                continue;
            };
            let scale = if scale > 0.0 { scale } else { 1.0 };
            let logical_x = (cursor_x as f64 - outer.x as f64) / scale;
            let logical_y = (cursor_y as f64 - outer.y as f64) / scale;
            let logical_w = inner.width as f64 / scale;
            let logical_h = inner.height as f64 / scale;
            if logical_w <= 0.0 || logical_h <= 0.0 {
                continue;
            }
            let in_window = logical_x >= 0.0 && logical_x < logical_w && logical_y >= 0.0 && logical_y < logical_h;
            let should_ignore = if !in_window {
                true
            } else {
                let is_hit = hit(logical_x, logical_y, logical_w, logical_h);
                !is_hit
            };
            if last_ignore != Some(should_ignore) && window.set_ignore_cursor_events(should_ignore).is_ok() {
                last_ignore = Some(should_ignore);
            }
        }
    });
}
#[tauri::command]
pub async fn set_companion_tray_lang(app: AppHandle, lang: String) -> Result<(), String> {
    crate::tray::set_companion_tray_lang(&app, &lang);
    Ok(())
}
#[tauri::command]
pub async fn set_companion_always_on_top(app: AppHandle, on_top: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("companion") {
        window.set_always_on_top(on_top).map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
pub async fn set_companion_window_size(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let (w, h) = clamp_pet_size(width, height);
    if let Some(window) = app.get_webview_window("companion") {
        window
            .set_size(tauri::LogicalSize::new(w, h))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[cfg(not(target_os = "windows"))]
fn platform_unsupported(feature: &str) -> String {
    format!(
        "PLATFORM_UNSUPPORTED:{}:{}",
        feature,
        std::env::consts::OS
    )
}
#[cfg(not(target_os = "windows"))]
fn log_platform_once(flag: &std::sync::atomic::AtomicBool, feature: &str) {
    if !flag.swap(true, std::sync::atomic::Ordering::SeqCst) {
        AppLogger::warn(
            "platform",
            &format!(
                "{} — feature is not available on this platform; using a graceful fallback.",
                platform_unsupported(feature)
            ),
        );
    }
}
#[cfg(not(target_os = "windows"))]
static FOREGROUND_UNSUPPORTED_LOGGED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);
#[cfg(not(target_os = "windows"))]
static IDLE_UNSUPPORTED_LOGGED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);
#[cfg(not(target_os = "windows"))]
static CURSOR_UNSUPPORTED_LOGGED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);
#[tauri::command]
pub fn get_foreground_window_title() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW,
        };
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd == HWND(std::ptr::null_mut()) {
                return Ok(String::new());
            }
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return Ok(String::new());
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let copied = GetWindowTextW(hwnd, &mut buf);
            if copied <= 0 {
                return Ok(String::new());
            }
            Ok(String::from_utf16_lossy(&buf[..copied as usize]))
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Some(title) = platform_foreground_title() {
            return Ok(title);
        }
        log_platform_once(&FOREGROUND_UNSUPPORTED_LOGGED, "foreground_window");
        Err(platform_unsupported("foreground_window"))
    }
}
#[cfg(not(target_os = "windows"))]
fn platform_foreground_title() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        if let Some(title) = macos_lsappinfo_title() {
            return Some(title);
        }
        return macos_osascript_title();
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(title) = linux_xdotool_active_title() {
            return Some(title);
        }
        return linux_xprop_active_title();
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    {
        None
    }
}
#[cfg(target_os = "macos")]
fn macos_lsappinfo_title() -> Option<String> {
    let front = std::process::Command::new("lsappinfo").arg("front").output().ok()?;
    if !front.status.success() {
        return None;
    }
    let id = String::from_utf8_lossy(&front.stdout).trim().to_string();
    if id.is_empty() {
        return None;
    }
    let info = std::process::Command::new("lsappinfo")
        .args(["info", "-only", "name", &id])
        .output()
        .ok()?;
    if !info.status.success() {
        return None;
    }
    let raw = String::from_utf8_lossy(&info.stdout);
    let name = raw.split_once('=').map(|(_, v)| v).unwrap_or(raw.as_ref());
    let name = name.trim().trim_matches('"').trim();
    if name.is_empty() { None } else { Some(name.to_string()) }
}
#[cfg(target_os = "macos")]
fn macos_osascript_title() -> Option<String> {
    let out = std::process::Command::new("osascript")
        .args([
            "-e",
            "tell application \"System Events\" to get name of first application process whose frontmost is true",
        ])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let title = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if title.is_empty() { None } else { Some(title) }
}
#[cfg(target_os = "linux")]
fn linux_xdotool_active_title() -> Option<String> {
    let out = std::process::Command::new("xdotool")
        .args(["getactivewindow", "getwindowname"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let title = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if title.is_empty() { None } else { Some(title) }
}
#[cfg(target_os = "linux")]
fn linux_xprop_active_title() -> Option<String> {
    let active = std::process::Command::new("xprop")
        .args(["-root", "_NET_ACTIVE_WINDOW"])
        .output()
        .ok()?;
    if !active.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&active.stdout);
    let id = stdout.split('#').nth(1)?.split_whitespace().next()?.trim();
    if id.is_empty() || id == "0x0" {
        return None;
    }
    let named = std::process::Command::new("xprop")
        .args(["-id", id, "_NET_WM_NAME", "WM_NAME"])
        .output()
        .ok()?;
    if !named.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&named.stdout);
    for line in text.lines() {
        let Some((_, value)) = line.split_once(" = ") else {
            continue;
        };
        let title = value.trim().trim_matches('"').trim();
        if !title.is_empty() && !title.eq_ignore_ascii_case("not found") {
            return Some(title.to_string());
        }
    }
    None
}
#[cfg(not(target_os = "windows"))]
fn platform_idle_ms() -> Option<u64> {
    #[cfg(target_os = "macos")]
    {
        let out = std::process::Command::new("ioreg")
            .args(["-c", "IOHIDSystem"])
            .output()
            .ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let line = text.lines().find(|l| l.contains("HIDIdleTime"))?;
        let raw = line.split_once('=')?.1.trim().trim_matches('"');
        let ns = raw.parse::<u64>().ok()?;
        return Some(ns / 1_000_000);
    }
    #[cfg(target_os = "linux")]
    {
        if let Ok(out) = std::process::Command::new("xprintidle").output() {
            if out.status.success() {
                if let Ok(ms) = String::from_utf8_lossy(&out.stdout).trim().parse::<u64>() {
                    return Some(ms);
                }
            }
        }
        let out = std::process::Command::new("xssstate").arg("-i").output().ok()?;
        if !out.status.success() {
            return None;
        }
        return String::from_utf8_lossy(&out.stdout).trim().parse::<u64>().ok();
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    {
        None
    }
}
#[tauri::command]
pub fn companion_get_idle_ms() -> Result<u64, String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::System::SystemInformation::GetTickCount;
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        unsafe {
            let mut info = LASTINPUTINFO {
                cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            if GetLastInputInfo(&mut info).ok().is_err() {
                return Err("IDLE_TIME_UNAVAILABLE: GetLastInputInfo failed".to_string());
            }
            let idle_ms = GetTickCount().wrapping_sub(info.dwTime);
            Ok(idle_ms as u64)
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Some(ms) = platform_idle_ms() {
            return Ok(ms);
        }
        log_platform_once(&IDLE_UNSUPPORTED_LOGGED, "idle_time");
        Err(platform_unsupported("idle_time"))
    }
}
#[tauri::command]
pub fn companion_get_cursor_pos() -> Result<(i32, i32), String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::POINT;
        use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
        unsafe {
            let mut pt = POINT { x: 0, y: 0 };
            if GetCursorPos(&mut pt).is_err() {
                return Err("CURSOR_POS_UNAVAILABLE: GetCursorPos failed".to_string());
            }
            Ok((pt.x, pt.y))
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        use enigo::{Enigo, Mouse, Settings};
        let enigo = Enigo::new(&Settings::default()).map_err(|e| {
            log_platform_once(&CURSOR_UNSUPPORTED_LOGGED, "cursor_position");
            format!("{} ({e})", platform_unsupported("cursor_position"))
        })?;
        enigo.location().map_err(|e| {
            log_platform_once(&CURSOR_UNSUPPORTED_LOGGED, "cursor_position");
            format!("{} ({e})", platform_unsupported("cursor_position"))
        })
    }
}
#[cfg(target_os = "windows")]
static FOREGROUND_HOOK_APP: std::sync::OnceLock<AppHandle> = std::sync::OnceLock::new();
#[cfg(target_os = "windows")]
static FOREGROUND_HOOK_STARTED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);
#[cfg(target_os = "windows")]
unsafe extern "system" fn foreground_win_event_hook(
    _hook: windows::Win32::UI::Accessibility::HWINEVENTHOOK,
    event: u32,
    hwnd: windows::Win32::Foundation::HWND,
    _id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    use windows::Win32::UI::WindowsAndMessaging::{
        EVENT_SYSTEM_FOREGROUND, GetWindowTextLengthW, GetWindowTextW,
    };
    if event != EVENT_SYSTEM_FOREGROUND {
        return;
    }
    let title = unsafe {
        if hwnd.0.is_null() {
            String::new()
        } else {
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                String::new()
            } else {
                let mut buf = vec![0u16; (len + 1) as usize];
                let copied = GetWindowTextW(hwnd, &mut buf);
                if copied <= 0 {
                    String::new()
                } else {
                    String::from_utf16_lossy(&buf[..copied as usize])
                }
            }
        }
    };
    if let Some(app) = FOREGROUND_HOOK_APP.get() {
        let _ = app.emit("foreground_changed", serde_json::json!({ "title": title }));
    }
}
pub fn start_foreground_hook(app: AppHandle) {
    #[cfg(target_os = "windows")]
    {
        if FOREGROUND_HOOK_STARTED.swap(true, std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        let _ = FOREGROUND_HOOK_APP.set(app.clone());
        std::thread::spawn(move || {
            use windows::Win32::UI::Accessibility::{
                SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK,
            };
            use windows::Win32::UI::WindowsAndMessaging::{
                EVENT_SYSTEM_FOREGROUND, GetMessageW, MSG, WINEVENT_OUTOFCONTEXT,
                WINEVENT_SKIPOWNPROCESS,
            };
            unsafe {
                let hook: HWINEVENTHOOK = SetWinEventHook(
                    EVENT_SYSTEM_FOREGROUND,
                    EVENT_SYSTEM_FOREGROUND,
                    None,
                    Some(foreground_win_event_hook),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
                );
                if hook.is_invalid() {
                    crate::services::AppLogger::warn(
                        "companion",
                        "SetWinEventHook(EVENT_SYSTEM_FOREGROUND) failed; foreground poll remains the fallback.",
                    );
                    return;
                }
                crate::services::AppLogger::info(
                    "companion",
                    "Foreground hook armed (EVENT_SYSTEM_FOREGROUND).",
                );
                let mut msg = MSG::default();
                loop {
                    let has_msg = GetMessageW(&mut msg, None, 0, 0);
                    if !has_msg.as_bool() {
                        break;
                    }
                }
                let _ = UnhookWinEvent(hook);
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
    }
}
#[tauri::command]
pub async fn companion_get_system_info() -> Result<SystemMetrics, String> {
    let vitals = crate::commands::tools::sys_vitals().await?;
    Ok(SystemMetrics {
        cpu_usage_percent: vitals.cpu_usage_percent,
        ram_used_mb: vitals.ram_used_bytes / (1024 * 1024),
        ram_total_mb: vitals.ram_total_bytes / (1024 * 1024),
        os_platform: sysinfo::System::name()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| std::env::consts::OS.to_string()),
        timestamp: vitals.timestamp,
    })
}

#[tauri::command]
pub fn companion_ledges(app: AppHandle) -> Vec<[i64; 9]> {
    #[cfg(not(windows))]
    {
        let _ = app;
        Vec::new()
    }
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{HWND, LPARAM, RECT};
        use windows::Win32::Graphics::Dwm::{
            DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            EnumWindows, GetForegroundWindow, GetWindowTextLengthW, IsIconic, IsWindowVisible, IsZoomed,
        };
        struct Scan {
            skip: Vec<isize>,
            covers: Vec<RECT>,
            edges: Vec<[i64; 9]>,
        }
        unsafe extern "system" fn visit(hwnd: HWND, param: LPARAM) -> windows::core::BOOL {
            unsafe {
                let scan = &mut *(param.0 as *mut Scan);
                if scan.skip.contains(&(hwnd.0 as isize))
                    || !IsWindowVisible(hwnd).as_bool()
                    || IsIconic(hwnd).as_bool()
                {
                    return true.into();
                }
                let mut rect = RECT::default();
                let mut hidden = 0u32;
                let _ =
                    DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, (&mut hidden as *mut u32).cast(), 4);
                if hidden != 0
                    || DwmGetWindowAttribute(
                        hwnd,
                        DWMWA_EXTENDED_FRAME_BOUNDS,
                        (&mut rect as *mut RECT).cast(),
                        std::mem::size_of::<RECT>() as u32,
                    )
                    .is_err()
                {
                    return true.into();
                }
                if GetWindowTextLengthW(hwnd) > 0 && rect.bottom - rect.top > 75 {
                    let mut spans = vec![(rect.left, rect.right)];
                    for c in &scan.covers {
                        if c.top <= rect.top && rect.top < c.bottom {
                            spans = spans
                                .into_iter()
                                .flat_map(|(a, b)| [(a, b.min(c.left)), (a.max(c.right), b)])
                                .filter(|(a, b)| b - a >= 90)
                                .collect();
                        }
                    }
                    let state = i64::from(GetForegroundWindow() == hwnd)
                        | (i64::from(IsZoomed(hwnd).as_bool()) << 1);
                    let depth = scan.covers.len() as i64;
                    scan.edges.extend(spans.into_iter().filter(|(l,r)| r-l >= 90).map(|(l,r)| [
                        l as i64, r as i64, rect.top as i64, hwnd.0 as isize as i64,
                        rect.left as i64, rect.right as i64, rect.bottom as i64, state, depth,
                    ]));
                }
                scan.covers.push(rect);
                (scan.covers.len() < 256).into()
            }
        }
        let skip = app
            .webview_windows()
            .values()
            .filter_map(|w| w.hwnd().ok().map(|h| h.0 as isize))
            .collect();
        let mut scan = Scan {
            skip,
            covers: vec![],
            edges: vec![],
        };
        unsafe {
            let _ = EnumWindows(Some(visit), LPARAM(&mut scan as *mut Scan as isize));
        }
        scan.edges
    }
}

#[tauri::command]
pub fn companion_menu_visible(app: AppHandle) -> bool {
    app.get_webview_window(COMPANION_MENU_LABEL)
        .is_some_and(|w| w.is_visible().unwrap_or(false))
}
