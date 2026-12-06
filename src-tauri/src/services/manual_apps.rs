#[cfg(windows)]
use std::path::Path;
use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use crate::services::path_resolver::PathResolver;
use super::app_catalog::{CatalogEntry, LaunchTarget};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManualApp {
    pub id: String,
    pub name: String,
    pub target: String,
    #[serde(default)]
    pub args: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub is_game: bool,
}
const STORE_REL_PATH: &str = "app/data/manual_apps.json";
fn store_path() -> PathBuf {
    PathResolver::resolve_write(STORE_REL_PATH)
}
fn legacy_store_path() -> Option<PathBuf> {
    let base = std::env::var("APPDATA")
        .ok()
        .map(PathBuf::from)
        .or_else(|| std::env::var("HOME").ok().map(|h| PathBuf::from(h).join(".soul-of-waifu")))?;
    Some(base.join("Soul-of-Waifu/manual_apps.json"))
}
fn parse_items(text: &str) -> Vec<ManualApp> {
    serde_json::from_str(text).unwrap_or_default()
}
fn import_legacy_once() {
    let path = store_path();
    if path.is_file() {
        return;
    }
    let legacy = match legacy_store_path() {
        Some(p) => p,
        None => return,
    };
    if legacy == path {
        return;
    }
    let text = match std::fs::read_to_string(&legacy) {
        Ok(t) => t,
        Err(_) => return,
    };
    if parse_items(&text).is_empty() {
        return;
    }
    if let Some(parent) = path.parent() {
        if std::fs::create_dir_all(parent).is_err() {
            return;
        }
    }
    if std::fs::write(&path, text).is_ok() {
        crate::services::AppLogger::info(
            "manual_apps",
            "Imported manual launch targets from the legacy shared store.",
        );
    }
}
pub fn list() -> Vec<CatalogEntry> {
    import_legacy_once();
    let p = store_path();
    let Ok(text) = std::fs::read_to_string(&p) else {
        return Vec::new();
    };
    parse_items(&text)
        .into_iter()
        .filter(|m| !m.name.trim().is_empty() && !m.target.trim().is_empty())
        .map(|m| CatalogEntry {
            id: m.id,
            name: m.name,
            kind: LaunchTarget::Executable,
            target: m.target,
            args: m.args,
            aliases: m.aliases,
            is_game: m.is_game,
        })
        .collect()
}
fn save_all(items: &[ManualApp]) -> Result<(), String> {
    let p = store_path();
    if let Some(parent) = p.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("MANUAL_STORE_FAILED: {e}"))?;
    }
    let text = serde_json::to_string_pretty(items).map_err(|e| format!("MANUAL_STORE_FAILED: {e}"))?;
    std::fs::write(&p, text).map_err(|e| format!("MANUAL_STORE_FAILED: {e}"))?;
    super::app_catalog::refresh();
    Ok(())
}
fn load_raw() -> Vec<ManualApp> {
    import_legacy_once();
    let p = store_path();
    let Ok(text) = std::fs::read_to_string(&p) else {
        return Vec::new();
    };
    parse_items(&text)
}
pub fn add(picked: &str, is_game: bool) -> Result<ManualApp, String> {
    let raw = picked.trim().to_string();
    if raw.is_empty() {
        return Err("MANUAL_EMPTY_PATH".to_string());
    }
    if raw.len() > 1024 {
        return Err("MANUAL_PATH_TOO_LONG".to_string());
    }
    if raw.starts_with("\\\\") || raw.to_ascii_lowercase().starts_with("//") {
        return Err("MANUAL_REMOTE_REJECTED: network paths are not allowed as launch targets".to_string());
    }
    let path = PathBuf::from(&raw);
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let is_lnk = ext == "lnk";
    #[cfg(target_os = "windows")]
    let ext_ok = is_lnk || ext == "exe";
    #[cfg(target_os = "macos")]
    let ext_ok = ext == "app" || ext == "exe";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let ext_ok = ext.is_empty() || ext == "exe" || ext == "lnk" || ext == "desktop" || ext == "sh" || ext == "appimage";
    if !ext_ok {
        return Err(format!(
            "MANUAL_BAD_EXT: this platform accepts {} (got .{ext}); scripts and installers never launch",
            if cfg!(target_os = "windows") {
                ".exe or .lnk"
            } else if cfg!(target_os = "macos") {
                ".app"
            } else {
                "extension-less binaries, .desktop, .sh or .AppImage"
            }
        ));
    }
    let is_macos_app = cfg!(target_os = "macos") && path.is_dir() && ext == "app";
    if !path.is_file() && !is_macos_app {
        return Err(format!("MANUAL_NOT_FOUND: {raw} does not exist"));
    }
    let (name, target, args) = if is_lnk {
        #[cfg(windows)]
        {
            let resolved = super::shell_link::resolve(&path)
                .ok_or_else(|| "MANUAL_LNK_BROKEN: shortcut could not be read".to_string())?;
            if resolved.target.trim().is_empty() {
                return Err("MANUAL_LNK_BROKEN: shortcut has no target".to_string());
            }
            let l = resolved.target.to_lowercase();
            if l.ends_with(".bat")
                || l.ends_with(".cmd")
                || l.ends_with(".ps1")
                || l.ends_with(".vbs")
                || l.ends_with(".js")
                || l.ends_with(".msi")
            {
                return Err(
                    "MANUAL_LNK_DENIED: this shortcut points at a script/installer".to_string(),
                );
            }
            let stem = Path::new(&raw)
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| resolved.target.clone());
            let name = resolved.name.filter(|n| !n.trim().is_empty()).unwrap_or(stem);
            (name, resolved.target, resolved.args.unwrap_or_default())
        }
        #[cfg(not(windows))]
        {
            let code = format!(
                "PLATFORM_UNSUPPORTED:lnk_shortcut:{}",
                std::env::consts::OS
            );
            crate::services::AppLogger::warn(
                "platform",
                &format!("{code} — .lnk shortcuts can only be resolved on Windows."),
            );
            return Err(code);
        }
    } else {
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "app".to_string());
        (stem, raw.clone(), String::new())
    };
    let mut items = load_raw();
    if let Some(existing) = items.iter().find(|m| m.target.eq_ignore_ascii_case(&target)) {
        return Ok(existing.clone());
    }
    let id = format!(
        "file:{:x}",
        fnv(&format!("{}|{target}", name.to_lowercase()))
    );
    let entry = ManualApp {
        id: id.clone(),
        name: name.clone(),
        target,
        args,
        aliases: vec![name.to_lowercase()],
        is_game,
    };
    items.retain(|m| m.id != id);
    items.push(entry.clone());
    save_all(&items)?;
    Ok(entry)
}
pub fn remove(id: &str) -> Result<bool, String> {
    let mut items = load_raw();
    let before = items.len();
    items.retain(|m| m.id != id);
    if items.len() == before {
        return Ok(false);
    }
    save_all(&items)?;
    Ok(true)
}
fn fnv(s: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}
