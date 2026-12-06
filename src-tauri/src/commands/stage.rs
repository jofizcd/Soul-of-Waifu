use crate::services::{AppLogger, PathResolver, StorageService};
use std::path::PathBuf;
fn safe_id(id: &str) -> String {
    let clean: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(64)
        .collect();
    if clean.is_empty() {
        "default".to_string()
    } else {
        clean
    }
}
fn stage_scenes_path() -> PathBuf {
    PathResolver::resolve_write("app/data/soul_stage/scenes.json")
}
fn stage_folders_path() -> PathBuf {
    PathResolver::resolve_write("app/data/soul_stage/folders.json")
}
fn stage_session_path(scene_id: &str) -> PathBuf {
    let sid = safe_id(scene_id);
    PathResolver::resolve_write(&format!("app/data/soul_stage/sessions/{}.json", sid))
}
fn stage_ui_path() -> PathBuf {
    PathResolver::resolve_write("app/data/soul_stage/ui.json")
}
#[tauri::command]
pub fn load_stage_scenes_file() -> Result<String, String> {
    let path = stage_scenes_path();
    if path.is_file() {
        std::fs::read_to_string(&path).map_err(|e| format!("Failed to read stage scenes: {}", e))
    } else {
        Ok("{}".to_string())
    }
}
#[tauri::command]
pub fn save_stage_scenes_file(json: String) -> Result<(), String> {
    let v: serde_json::Value = serde_json::from_str(&json)
        .map_err(|e| format!("Invalid stage scenes JSON: {}", e))?;
    if !v.is_object() {
        return Err("Invalid stage scenes JSON: expected an object".to_string());
    }
    let path = stage_scenes_path();
    PathResolver::ensure_parent_dir(&path).map_err(|e| e.to_string())?;
    StorageService::atomic_write_bytes(&path, json.as_bytes())
        .map_err(|e| format!("Failed to save stage scenes: {}", e))?;
    AppLogger::info("stage", "Saved stage scenes to disk.");
    Ok(())
}
#[tauri::command]
pub fn load_stage_folders_file() -> Result<String, String> {
    let path = stage_folders_path();
    if path.is_file() {
        std::fs::read_to_string(&path).map_err(|e| format!("Failed to read stage folders: {}", e))
    } else {
        Ok("{}".to_string())
    }
}
#[tauri::command]
pub fn save_stage_folders_file(json: String) -> Result<(), String> {
    let path = stage_folders_path();
    PathResolver::ensure_parent_dir(&path).map_err(|e| e.to_string())?;
    StorageService::atomic_write_bytes(&path, json.as_bytes())
        .map_err(|e| format!("Failed to save stage folders: {}", e))?;
    Ok(())
}
#[tauri::command]
pub fn load_stage_session_file(scene_id: String) -> Result<String, String> {
    let path = stage_session_path(&scene_id);
    if path.is_file() {
        std::fs::read_to_string(&path).map_err(|e| format!("Failed to read stage session for {}: {}", scene_id, e))
    } else {
        Ok(String::new())
    }
}
#[tauri::command]
pub fn save_stage_session_file(scene_id: String, json: String) -> Result<(), String> {
    let path = stage_session_path(&scene_id);
    PathResolver::ensure_parent_dir(&path).map_err(|e| e.to_string())?;
    StorageService::atomic_write_bytes(&path, json.as_bytes())
        .map_err(|e| format!("Failed to save stage session for {}: {}", scene_id, e))?;
    Ok(())
}
#[tauri::command]
pub fn delete_stage_session_file(scene_id: String) -> Result<(), String> {
    let path = stage_session_path(&scene_id);
    if path.is_file() {
        std::fs::remove_file(&path).map_err(|e| format!("Failed to delete stage session for {}: {}", scene_id, e))?;
    }
    Ok(())
}
#[tauri::command]
pub fn load_all_stage_sessions() -> Result<std::collections::HashMap<String, String>, String> {
    let dir = PathResolver::resolve_write("app/data/soul_stage/sessions");
    let mut out = std::collections::HashMap::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            if p.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                if let Ok(content) = std::fs::read_to_string(&p) {
                    out.insert(stem.to_string(), content);
                }
            }
        }
    }
    Ok(out)
}
#[tauri::command]
pub fn load_stage_ui() -> Result<String, String> {
    let path = stage_ui_path();
    if path.is_file() {
        std::fs::read_to_string(&path).map_err(|e| format!("Failed to read stage ui: {}", e))
    } else {
        Ok("{}".to_string())
    }
}
#[tauri::command]
pub fn save_stage_ui(json: String) -> Result<(), String> {
    let path = stage_ui_path();
    PathResolver::ensure_parent_dir(&path).map_err(|e| e.to_string())?;
    StorageService::atomic_write_bytes(&path, json.as_bytes())
        .map_err(|e| format!("Failed to save stage ui: {}", e))
}
