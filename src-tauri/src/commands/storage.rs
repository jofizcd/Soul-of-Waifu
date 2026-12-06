use base64::Engine;
use crate::models::{
    ApiKeysData, CharacterShard, CharactersIndex, SettingsData, ShardChatMessage,
};
use crate::services::StorageService;
use crate::services::MemoryService;
use crate::services::AppLogger;
use crate::services::PathResolver;
fn validate_write_path(path: &str) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err("Invalid file path.".to_string());
    }
    let ext = std::path::Path::new(trimmed)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    const BLOCKED: &[&str] = &[
        "exe", "dll", "msi", "bat", "cmd", "ps1", "psm1", "vbs", "scr", "com", "sys", "drv",
        "cpl", "jar", "lnk", "reg",
    ];
    if BLOCKED.contains(&ext.as_str()) {
        return Err(format!("Refusing to write executable file type: .{}", ext));
    }
    Ok(())
}
fn normalize_for_compare(path: &std::path::Path) -> std::path::PathBuf {
    path.canonicalize().unwrap_or_else(|_| {
        let parent = path.parent().and_then(|p| p.canonicalize().ok());
        match (parent, path.file_name()) {
            (Some(dir), Some(name)) => dir.join(name),
            _ => path.to_path_buf(),
        }
    })
}
#[cfg(windows)]
fn path_is_within(path: &std::path::Path, base: &std::path::Path) -> bool {
    let key = |p: &std::path::Path| {
        let s = p.to_string_lossy().replace('/', "\\");
        let s = s.strip_prefix("\\\\?\\").unwrap_or(&s);
        s.trim_end_matches('\\').to_lowercase()
    };
    let (p, b) = (key(path), key(base));
    !b.is_empty() && (p == b || p.starts_with(&format!("{b}\\")))
}
#[cfg(not(windows))]
fn path_is_within(path: &std::path::Path, base: &std::path::Path) -> bool {
    path.starts_with(base)
}
fn is_forbidden_system_path(raw: &str) -> bool {
    if raw.trim().is_empty() {
        return true;
    }
    let target = normalize_for_compare(std::path::Path::new(raw));
    for root in [PathResolver::get_app_root(), PathResolver::install_root().unwrap_or_default()] {
        if !root.as_os_str().is_empty() && path_is_within(&target, &normalize_for_compare(&root)) {
            return false;
        }
    }
    #[cfg(windows)]
    {
        let mut first: Option<String> = None;
        for component in target.components() {
            if let std::path::Component::Normal(part) = component {
                first = Some(part.to_string_lossy().to_lowercase());
                break;
            }
        }
        if let Some(name) = first {
            if matches!(name.as_str(), "windows" | "program files" | "program files (x86)" | "programdata") {
                return true;
            }
        }
    }
    #[cfg(unix)]
    {
        for root in ["/etc", "/usr", "/bin", "/sbin", "/system", "/library", "/private/etc"] {
            if target.starts_with(root) {
                return true;
            }
        }
    }
    false
}
fn validate_user_path(path: &str) -> Result<(), String> {
    if is_forbidden_system_path(path) {
        return Err("Access to system directories is not allowed.".to_string());
    }
    Ok(())
}
fn resolve_user_path(path: &str) -> std::path::PathBuf {
    let trimmed = path.trim();
    let direct = std::path::PathBuf::from(trimmed);
    if direct.is_absolute() {
        return direct;
    }
    PathResolver::resolve_owned(trimmed)
}
fn require_main_window(window: &tauri::WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("This file command is only available from the main window.".to_string())
    }
}
fn require_ui_window(window: &tauri::WebviewWindow) -> Result<(), String> {
    match window.label() {
        "main" | "calling" | "companion" | "companion-menu" => Ok(()),
        _ => Err("This image command is not available in this window.".to_string()),
    }
}
#[tauri::command]
pub async fn get_settings() -> Result<SettingsData, String> {
    let res = StorageService::get_settings();
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn save_settings(settings: SettingsData) -> Result<(), String> {
    let res = StorageService::save_settings(&settings);
    AppLogger::op_err("storage", &res);
    res
}
#[tauri::command]
pub async fn get_api_keys() -> Result<ApiKeysData, String> {
    let res = StorageService::get_api_keys();
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn save_api_keys(keys: ApiKeysData) -> Result<(), String> {
    let res = StorageService::save_api_keys(&keys);
    AppLogger::op_err("storage", &res);
    res
}
#[tauri::command]
pub async fn save_api_token(key: String, value: String) -> Result<(), String> {
    let res = StorageService::save_api_token(&key, &value);
    AppLogger::op_err("storage", &res);
    res
}
#[tauri::command]
pub async fn get_characters_index() -> Result<CharactersIndex, String> {
    let res = StorageService::get_characters_index();
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn get_character_shard(name: String) -> Result<CharacterShard, String> {
    let res = StorageService::get_character_shard(&name);
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn save_character_shard(name: String, data: CharacterShard) -> Result<(), String> {
    let res = StorageService::save_character_shard(&name, data);
    AppLogger::op_err("storage", &res);
    res
}
#[tauri::command]
pub async fn read_avatar_data_url(window: tauri::WebviewWindow, path: String) -> Result<String, String> {
    require_ui_window(&window)?;
    let res = StorageService::read_avatar_data_url(&path);
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub fn resolve_stored_path(window: tauri::WebviewWindow, path: String) -> Result<String, String> {
    require_ui_window(&window)?;
    if path.trim().is_empty() {
        return Ok(String::new());
    }
    Ok(PathResolver::resolve_owned(&path)
        .to_string_lossy()
        .replace('\\', "/"))
}
#[tauri::command]
pub async fn get_app_root_dir() -> Result<String, String> {
    StorageService::get_app_root_dir()
}
#[tauri::command]
pub async fn get_install_root_dir() -> Result<String, String> {
    Ok(PathResolver::install_root()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default())
}
#[tauri::command]
pub async fn rename_character(old_name: String, new_name: String) -> Result<(), String> {
    let res = StorageService::rename_character(&old_name, &new_name);
    AppLogger::op_end("storage", &res, |_| format!("Character renamed ({} -> {}).", old_name, new_name));
    res
}
#[tauri::command]
pub async fn delete_character(name: String) -> Result<(), String> {
    let res = StorageService::delete_character(&name);
    AppLogger::op_end("storage", &res, |_| format!("Character deleted ({}).", name));
    res
}
#[tauri::command]
pub async fn branch_chat(
    char_name: String,
    source_chat_id: String,
    fork_msg_id: Option<String>,
    new_name: Option<String>,
) -> Result<String, String> {
    let res = StorageService::branch_chat(
        &char_name,
        &source_chat_id,
        fork_msg_id.as_deref(),
        new_name.as_deref(),
    );
    AppLogger::op_end("storage", &res, |id| format!("Chat branched ({} -> {}).", char_name, id));
    res
}
#[tauri::command]
pub async fn mutate_variables(
    char_name: String,
    chat_id: String,
    updates: serde_json::Value,
    operation: Option<String>,
) -> Result<serde_json::Value, String> {
    let res = StorageService::mutate_variables(
        &char_name,
        &chat_id,
        &updates,
        operation.as_deref(),
    );
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn delete_chat_message(
      char_name: String,
      chat_id: Option<String>,
      message_id: String,
  ) -> Result<bool, String> {
      let res = StorageService::delete_chat_message(&char_name, chat_id.as_deref(), &message_id);
      if res.is_ok() {
          MemoryService::rewind_tracker_after_delete(&char_name, chat_id.as_deref());
      }
      AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
      res
  }
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn append_chat_message(
    char_name: String,
    chat_id: Option<String>,
    author_name: String,
    is_user: bool,
    text: String,
    message_id: Option<String>,
    thought: Option<String>,
    emotion: Option<String>,
    timestamp: Option<i64>,
    variables_state_before: Option<std::collections::HashMap<String, serde_json::Value>>,
    extra: Option<std::collections::HashMap<String, serde_json::Value>>,
) -> Result<ShardChatMessage, String> {
    let res = StorageService::append_chat_message(
        &char_name,
        chat_id.as_deref(),
        author_name,
        is_user,
        text,
        message_id.as_deref(),
        thought.as_deref(),
        emotion.as_deref(),
        timestamp,
        variables_state_before,
        extra,
    );
    AppLogger::op_err("storage", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn summarize_chat(
    char_name: String,
    chat_id: Option<String>,
    overwrite: Option<String>,
    covered_until: Option<u64>,
) -> Result<String, String> {
    AppLogger::info("storage", &format!("Chat summary save ({}).", char_name));
    let res = StorageService::summarize_chat(&char_name, chat_id.as_deref(), overwrite, covered_until);
    AppLogger::op_end("storage", &res.as_ref().map(|s| s.chars().count()), |n| {
        format!("Chat summary saved ({}, {} chars).", char_name, n)
    });
    res
}
#[tauri::command]
pub async fn set_message_extra(
    char_name: String,
    chat_id: Option<String>,
    message_id: String,
    key: String,
    value: serde_json::Value,
) -> Result<(), String> {
    let res = StorageService::set_message_extra(&char_name, chat_id.as_deref(), &message_id, &key, value);
    AppLogger::op_err("storage", &res);
    res
}
#[tauri::command]
pub async fn backfill_message_timestamps(
    char_name: String,
    chat_id: Option<String>,
) -> Result<usize, String> {
    let res = StorageService::backfill_message_timestamps(&char_name, chat_id.as_deref());
    AppLogger::op_end("storage", &res, |n| format!("Timestamps backfilled ({} messages).", n));
    res
}
#[tauri::command]
pub async fn set_chat_author_notes(
    char_name: String,
    chat_id: Option<String>,
    content: String,
    depth: u32,
) -> Result<(), String> {
    let res = StorageService::set_chat_author_notes(&char_name, chat_id.as_deref(), &content, depth);
    AppLogger::op_end("storage", &res, |_| format!("Author notes saved ({}).", char_name));
    res
}
#[tauri::command]
pub fn count_tokens(text: String) -> Result<usize, String> {
    StorageService::count_tokens(&text)
}
#[tauri::command]
pub fn count_tokens_batch(texts: Vec<String>) -> Result<Vec<usize>, String> {
    StorageService::count_tokens_batch(&texts)
}
#[tauri::command]
pub async fn save_text_file(window: tauri::WebviewWindow, path: String, content: String) -> Result<(), String> {
    require_main_window(&window)?;
    let p = resolve_user_path(&path);
    let resolved = p.to_string_lossy();
    validate_user_path(&resolved)?;
    validate_write_path(&resolved)?;
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&p, content.as_bytes()).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn save_binary_file(window: tauri::WebviewWindow, path: String, bytes: Vec<u8>) -> Result<(), String> {
    require_main_window(&window)?;
    let p = resolve_user_path(&path);
    let resolved = p.to_string_lossy();
    validate_user_path(&resolved)?;
    validate_write_path(&resolved)?;
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&p, &bytes).map_err(|e| e.to_string())
}
fn sowlive_projects_dir() -> std::path::PathBuf {
    PathResolver::resolve_write("app/data/sowlive_projects")
}
#[tauri::command]
pub async fn list_sowlive_project_files(window: tauri::WebviewWindow) -> Result<Vec<String>, String> {
    require_main_window(&window)?;
    let dir = sowlive_projects_dir();
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        if name.ends_with(".sowproj.zip") || name == "index.json" {
            out.push(name);
        }
    }
    out.sort();
    Ok(out)
}
#[tauri::command]
pub async fn delete_sowlive_project_file(window: tauri::WebviewWindow, name: String) -> Result<(), String> {
    require_main_window(&window)?;
    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !(name.ends_with(".sowproj.zip") || name == "index.json")
    {
        return Err("Invalid SoW Live project file name.".to_string());
    }
    let path = sowlive_projects_dir().join(name);
    if path.is_file() {
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
pub async fn read_text_file(window: tauri::WebviewWindow, path: String) -> Result<String, String> {
    require_main_window(&window)?;
    let p = resolve_user_path(&path);
    validate_user_path(&p.to_string_lossy())?;
    let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    if meta.len() > 64 * 1024 * 1024 {
        return Err("Text file is too large (limit 64 MB).".to_string());
    }
    std::fs::read_to_string(&p).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn read_file_base64(window: tauri::WebviewWindow, path: String, max_bytes: Option<u64>) -> Result<String, String> {
    require_ui_window(&window)?;
    let p = resolve_user_path(&path);
    validate_user_path(&p.to_string_lossy())?;
    let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    let limit = max_bytes.unwrap_or(512 * 1024 * 1024);
    if meta.len() > limit {
        return Err(format!(
            "File is too large ({} bytes, limit {})",
            meta.len(),
            limit
        ));
    }
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}
pub fn ui_kv_path() -> std::path::PathBuf {
    PathResolver::resolve_write("app/data/ui_kv.json")
}
#[tauri::command]
pub async fn load_ui_kv() -> Result<Option<String>, String> {
    let path = ui_kv_path();
    if !path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&path).map(Some).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn save_ui_kv_patch(
    patch: std::collections::HashMap<String, Option<String>>,
) -> Result<(), String> {
    let path = ui_kv_path();
    StorageService::patch_ui_kv(&path, &patch)
}
