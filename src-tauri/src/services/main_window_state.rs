use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow, Window};
use crate::services::path_resolver::PathResolver;

const STATE_REL_PATH: &str = "app/data/ui/main_window.json";
const SAVE_THROTTLE: Duration = Duration::from_millis(800);
const MIN_DIM: u32 = 200;
const MAX_DIM: u32 = 7680;
pub const DEFAULT_WIDTH: u32 = 1300;
pub const DEFAULT_HEIGHT: u32 = 800;

static LAST_SAVE: Mutex<Option<Instant>> = Mutex::new(None);
static IS_CLOSING: AtomicBool = AtomicBool::new(false);
static IS_RESTORING: AtomicBool = AtomicBool::new(true);

pub(crate) fn mark_closing() {
    IS_CLOSING.store(true, Ordering::SeqCst);
}

pub(crate) fn is_closing() -> bool {
    IS_CLOSING.load(Ordering::SeqCst)
}

pub(crate) fn finish_restoring() {
    IS_RESTORING.store(false, Ordering::SeqCst);
}

pub(crate) fn is_restoring() -> bool {
    IS_RESTORING.load(Ordering::SeqCst)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub(crate) struct MainWindowState {
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub maximized: bool,
    #[serde(default)]
    pub fullscreen: bool,
    #[serde(default)]
    pub v: u32,
}

fn state_path() -> PathBuf {
    PathResolver::resolve_write(STATE_REL_PATH)
}

fn sanitize_size(width: u32, height: u32) -> Option<(u32, u32)> {
    if width < MIN_DIM || height < MIN_DIM || width > MAX_DIM || height > MAX_DIM {
        return None;
    }
    Some((width, height))
}

fn window_on_monitors(
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitors: &[(i32, i32, u32, u32)],
) -> bool {
    monitors.iter().any(|&(mx, my, mw, mh)| {
        let ix1 = x.max(mx);
        let ix2 = (x + width as i32).min(mx + mw as i32);
        let iy1 = y.max(my);
        let iy2 = (y + height as i32).min(my + mh as i32);
        (ix2 - ix1) >= 100 && (iy2 - iy1) >= 40
    })
}

fn load_saved() -> Option<MainWindowState> {
    let raw = std::fs::read_to_string(state_path()).ok()?;
    let state: MainWindowState = serde_json::from_str(&raw).ok()?;
    let (width, height) = sanitize_size(state.width, state.height)?;
    Some(MainWindowState { width, height, ..state })
}

pub(crate) trait WindowGeom {
    fn geom_minimized(&self) -> bool;
    fn geom_fullscreen(&self) -> bool;
    fn geom_maximized(&self) -> bool;
    fn geom_outer_size(&self) -> Option<PhysicalSize<u32>>;
    fn geom_inner_size(&self) -> Option<PhysicalSize<u32>>;
    fn geom_outer_position(&self) -> Option<PhysicalPosition<i32>>;
    fn geom_set_size(&self, width: u32, height: u32);
    fn geom_set_position(&self, x: i32, y: i32);
    fn geom_maximize(&self);
    fn geom_set_fullscreen(&self, fullscreen: bool);
    fn geom_center(&self);
    fn geom_monitors(&self) -> Vec<(i32, i32, u32, u32)>;
}

macro_rules! impl_window_geom {
    ($($t:ty),+) => {$(
        impl WindowGeom for $t {
            fn geom_minimized(&self) -> bool {
                self.is_minimized().unwrap_or(false)
            }
            fn geom_fullscreen(&self) -> bool {
                self.is_fullscreen().unwrap_or(false)
            }
            fn geom_maximized(&self) -> bool {
                self.is_maximized().unwrap_or(false)
            }
            fn geom_outer_size(&self) -> Option<PhysicalSize<u32>> {
                self.outer_size().ok()
            }
            fn geom_inner_size(&self) -> Option<PhysicalSize<u32>> {
                self.inner_size().ok()
            }
            fn geom_outer_position(&self) -> Option<PhysicalPosition<i32>> {
                self.outer_position().ok()
            }
            fn geom_set_size(&self, width: u32, height: u32) {
                let _ = self.set_size(tauri::Size::Physical(tauri::PhysicalSize { width, height }));
            }
            fn geom_set_position(&self, x: i32, y: i32) {
                let _ = self.set_position(tauri::Position::Physical(tauri::PhysicalPosition { x, y }));
            }
            fn geom_maximize(&self) {
                let _ = self.maximize();
            }
            fn geom_set_fullscreen(&self, fullscreen: bool) {
                let _ = self.set_fullscreen(fullscreen);
            }
            fn geom_center(&self) {
                let _ = self.center();
            }
            fn geom_monitors(&self) -> Vec<(i32, i32, u32, u32)> {
                self.available_monitors()
                    .unwrap_or_default()
                    .iter()
                    .map(|m| {
                        let pos = m.position();
                        let size = m.size();
                        (pos.x, pos.y, size.width, size.height)
                    })
                    .collect()
            }
        }
    )+};
}

impl_window_geom!(Window, WebviewWindow);

fn read_geometry<W: WindowGeom>(window: &W) -> Option<MainWindowState> {
    if window.geom_minimized() {
        return None;
    }
    let is_fullscreen = window.geom_fullscreen();
    let is_maximized = window.geom_maximized();

    if is_fullscreen || is_maximized {
        let prev = load_saved();
        let (width, height, x, y) = match prev {
            Some(s) if !s.maximized && !s.fullscreen => (s.width, s.height, s.x, s.y),
            Some(s) => {
                let (w, h) = sanitize_size(s.width, s.height).unwrap_or((DEFAULT_WIDTH, DEFAULT_HEIGHT));
                let px = if s.x < 0 && s.x >= -32 { 100 } else { s.x };
                let py = if s.y < 0 && s.y >= -32 { 100 } else { s.y };
                (w, h, px, py)
            }
            None => (DEFAULT_WIDTH, DEFAULT_HEIGHT, 100, 100),
        };
        return Some(MainWindowState {
            width,
            height,
            x,
            y,
            maximized: is_maximized,
            fullscreen: is_fullscreen,
            v: 1,
        });
    }

    let size = window.geom_inner_size()?;
    let pos = window.geom_outer_position()?;
    let (width, height) = sanitize_size(size.width, size.height)?;
    Some(MainWindowState {
        width,
        height,
        x: pos.x,
        y: pos.y,
        maximized: false,
        fullscreen: false,
        v: 1,
    })
}

fn write_state(state: &MainWindowState) {
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(raw) = serde_json::to_string(state) {
        let _ = std::fs::write(&path, raw);
    }
}

pub(crate) fn save_now<W: WindowGeom>(window: &W) {
    if let Some(state) = read_geometry(window) {
        write_state(&state);
        if let Ok(mut last) = LAST_SAVE.lock() {
            *last = Some(Instant::now());
        }
    }
}

pub(crate) fn save_throttled<W: WindowGeom>(window: &W) {
    if is_restoring() || is_closing() {
        return;
    }
    let due = match LAST_SAVE.lock() {
        Ok(last) => last.map(|t| t.elapsed() >= SAVE_THROTTLE).unwrap_or(true),
        Err(_) => true,
    };
    if due {
        save_now(window);
    }
}

pub(crate) fn restore_main_window<W: WindowGeom>(window: &W) {
    let saved = match load_saved() {
        Some(s) => s,
        None => {
            window.geom_center();
            finish_restoring();
            return;
        }
    };

    let is_corrupted_maximized = !saved.maximized
        && !saved.fullscreen
        && saved.x < 0
        && saved.x >= -32
        && saved.y < 0
        && saved.y >= -32;

    let should_maximize = saved.maximized || is_corrupted_maximized;
    let should_fullscreen = saved.fullscreen;

    let mut width = saved.width;
    let mut height = saved.height;
    if saved.v < 1 {
        if let (Some(outer), Some(inner)) = (window.geom_outer_size(), window.geom_inner_size()) {
            let dw = outer.width.saturating_sub(inner.width);
            let dh = outer.height.saturating_sub(inner.height);
            if dw <= 64 && dh <= 128 {
                width = width.saturating_sub(dw).max(MIN_DIM);
                height = height.saturating_sub(dh).max(MIN_DIM);
            }
        }
    }
    let (mut width, mut height) =
        sanitize_size(width, height).unwrap_or((DEFAULT_WIDTH, DEFAULT_HEIGHT));

    if is_corrupted_maximized && (width >= 1900 || height >= 1000) {
        width = DEFAULT_WIDTH;
        height = DEFAULT_HEIGHT;
    }

    window.geom_set_size(width, height);

    let monitors = window.geom_monitors();
    let pos_valid = !monitors.is_empty()
        && !is_corrupted_maximized
        && window_on_monitors(saved.x, saved.y, width, height, &monitors);

    if pos_valid {
        window.geom_set_position(saved.x, saved.y);
    } else {
        window.geom_center();
    }

    if should_fullscreen {
        window.geom_set_fullscreen(true);
        crate::services::app_logger::AppLogger::info(
            "window",
            "Main window state restored: fullscreen.",
        );
    } else if should_maximize {
        window.geom_maximize();
        crate::services::app_logger::AppLogger::info(
            "window",
            "Main window state restored: maximized.",
        );
    } else {
        crate::services::app_logger::AppLogger::info(
            "window",
            &format!(
                "Main window state restored: {}x{} at {},{}.",
                width, height, saved.x, saved.y
            ),
        );
    }

    finish_restoring();
}
