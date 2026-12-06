use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use crate::services::path_resolver::PathResolver;
use crate::services::storage::StorageService;
fn lounge_locks() -> &'static Mutex<HashMap<String, Arc<Mutex<()>>>> {
    static LOCKS: OnceLock<Mutex<HashMap<String, Arc<Mutex<()>>>>> = OnceLock::new();
    LOCKS.get_or_init(|| Mutex::new(HashMap::new()))
}
fn with_room_lock<T>(room_id: &str, f: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    let room_mutex = {
        let mut map = lounge_locks().lock().map_err(|e| e.to_string())?;
        map.entry(room_id.to_string())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    };
    let _guard = room_mutex.lock().map_err(|e| e.to_string())?;
    f()
}
fn validate_room_id(id: &str) -> Result<(), String> {
    if id.len() < 8 || id.len() > 80 {
        return Err("LOUNGE_BAD_ROOM_ID".to_string());
    }
    if !id.starts_with("lounge_") {
        return Err("LOUNGE_BAD_ROOM_ID".to_string());
    }
    if id.contains("..") || id.contains('/') || id.contains('\\') || id.contains(':') {
        return Err("LOUNGE_BAD_ROOM_ID".to_string());
    }
    if !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return Err("LOUNGE_BAD_ROOM_ID".to_string());
    }
    Ok(())
}
fn rooms_dir() -> PathBuf {
    PathResolver::resolve_write("app/data/soul_lounge/rooms")
}
fn room_path(room_id: &str) -> PathBuf {
    rooms_dir().join(format!("{}.json", room_id))
}
fn history_path(room_id: &str) -> PathBuf {
    rooms_dir().join(room_id).join("history.jsonl")
}
fn summary_path(room_id: &str) -> PathBuf {
    rooms_dir().join(room_id).join("summary.json")
}
fn sync_room_snippet(room_id: &str, last_message: Option<&Value>) {
    let rp = room_path(room_id);
    if !rp.exists() {
        return;
    }
    if let Ok(data) = std::fs::read_to_string(&rp) {
        if let Ok(mut v) = serde_json::from_str::<Value>(&data) {
            if let Some(msg) = last_message {
                let content = msg.get("content").and_then(|x| x.as_str()).unwrap_or("");
                let snippet: String = content.chars().take(140).collect();
                v["lastMessageSnippet"] = Value::from(snippet);
                v["updatedAt"] = msg
                    .get("timestamp")
                    .cloned()
                    .unwrap_or_else(|| Value::from(chrono::Utc::now().timestamp_millis()));
            } else if let Some(obj) = v.as_object_mut() {
                obj.remove("lastMessageSnippet");
                obj.insert(
                    "updatedAt".to_string(),
                    Value::from(chrono::Utc::now().timestamp_millis()),
                );
            }
            let _ = StorageService::atomic_write_json(&rp, &v);
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoungeRoomIndexEntry {
    pub id: String,
    pub title: String,
    pub topic: Option<String>,
    pub participant_count: usize,
    pub updated_at: i64,
    pub last_message_snippet: Option<String>,
    pub avatar_url: Option<String>,
}
#[tauri::command]
pub fn list_lounge_rooms() -> Result<Vec<LoungeRoomIndexEntry>, String> {
    let dir = rooms_dir();
    let mut out: Vec<LoungeRoomIndexEntry> = Vec::new();
    if !dir.exists() {
        return Ok(out);
    }
    let entries = std::fs::read_dir(&dir).map_err(|e| e.to_string())?;
    for e in entries.flatten() {
        let p = e.path();
        if p.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let data = std::fs::read_to_string(&p).unwrap_or_default();
        if data.trim().is_empty() {
            continue;
        }
        let v: Value = serde_json::from_str(&data).unwrap_or(Value::Null);
        if v.is_null() {
            continue;
        }
        let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
        if id.is_empty() {
            continue;
        }
        out.push(LoungeRoomIndexEntry {
            id: id.clone(),
            title: v.get("title").and_then(|x| x.as_str()).unwrap_or(&id).to_string(),
            topic: v.get("topic").and_then(|x| x.as_str()).map(|s| s.to_string()),
            participant_count: v
                .get("participants")
                .and_then(|x| x.as_array())
                .map(|a| a.len())
                .unwrap_or(0),
            updated_at: v.get("updatedAt").and_then(|x| x.as_i64()).unwrap_or(0),
            last_message_snippet: v
                .get("lastMessageSnippet")
                .and_then(|x| x.as_str())
                .map(|s| s.to_string()),
            avatar_url: v.get("avatarUrl").and_then(|x| x.as_str()).map(|s| s.to_string()),
        });
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(out)
}
#[tauri::command]
pub fn get_lounge_room(room_id: String) -> Result<Value, String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let p = room_path(&room_id);
        if !p.exists() {
            return Err("LOUNGE_ROOM_NOT_FOUND".to_string());
        }
        let data = std::fs::read_to_string(&p).map_err(|e| e.to_string())?;
        let v: Value = serde_json::from_str(&data).map_err(|_| "LOUNGE_ROOM_CORRUPT".to_string())?;
        Ok(v)
    })
}
#[tauri::command]
pub fn create_lounge_room(room: Value) -> Result<Value, String> {
    let id = room.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
    validate_room_id(&id)?;
    with_room_lock(&id, || {
        let p = room_path(&id);
        if p.exists() {
            return Err("LOUNGE_ROOM_EXISTS".to_string());
        }
        let mut v = room.clone();
        if v.get("schemaVersion").is_none() {
            v["schemaVersion"] = Value::from(1);
        }
        StorageService::atomic_write_json(&p, &v).map_err(|e: String| {
            crate::services::AppLogger::error("lounge", &format!("create room failed: {}", e));
            e
        })?;
        let hp = history_path(&id);
        if let Some(parent) = hp.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        Ok(v)
    })
}
#[tauri::command]
pub fn save_lounge_room(room: Value) -> Result<Value, String> {
    let id = room.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
    validate_room_id(&id)?;
    with_room_lock(&id, || {
        let p = room_path(&id);
        let mut v = room.clone();
        if v.get("schemaVersion").is_none() {
            v["schemaVersion"] = Value::from(1);
        }
        StorageService::atomic_write_json(&p, &v).map_err(|e: String| {
            crate::services::AppLogger::error("lounge", &format!("save room failed: {}", e));
            e
        })?;
        Ok(v)
    })
}
#[tauri::command]
pub fn delete_lounge_room(room_id: String) -> Result<(), String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let p = room_path(&room_id);
        if p.exists() {
            std::fs::remove_file(&p).map_err(|e| e.to_string())?;
        }
        let dir = rooms_dir().join(&room_id);
        if dir.exists() {
            std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
        }
        Ok(())
    })
}
#[tauri::command]
pub fn append_lounge_message(room_id: String, message: Value) -> Result<Value, String> {
    validate_room_id(&room_id)?;
    let mid = message.get("id").and_then(|x| x.as_str()).unwrap_or("");
    if mid.is_empty() || mid.len() > 80 || mid.contains('\n') {
        return Err("LOUNGE_BAD_MESSAGE_ID".to_string());
    }
    with_room_lock(&room_id, || {
        let hp = history_path(&room_id);
        if let Some(parent) = hp.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut line = serde_json::to_string(&message).map_err(|e| e.to_string())?;
        line.push('\n');
        let mut f = OpenOptions::new().create(true).append(true).open(&hp).map_err(|e| e.to_string())?;
        f.write_all(line.as_bytes()).map_err(|e| e.to_string())?;
        f.flush().map_err(|e| e.to_string())?;
        let _ = f.sync_all();
        sync_room_snippet(&room_id, Some(&message));
        Ok(message)
    })
}
#[tauri::command]
pub fn list_lounge_messages(room_id: String, limit: Option<usize>, offset: Option<usize>) -> Result<Vec<Value>, String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let hp = history_path(&room_id);
        if !hp.exists() {
            return Ok(Vec::new());
        }
        let f = std::fs::File::open(&hp).map_err(|e| e.to_string())?;
        let reader = BufReader::new(f);
        let mut lines: Vec<String> = Vec::new();
        for line in reader.lines() {
            let line = line.map_err(|e| e.to_string())?;
            if !line.trim().is_empty() {
                lines.push(line);
            }
        }
        let off = offset.unwrap_or(0).min(lines.len());
        let lim = limit.unwrap_or(200).min(2000).max(1);
        let end = lines.len();
        let start = if end > off + lim { end - off - lim } else { 0 };
        let real_end = end - off;
        if real_end <= start {
            return Ok(Vec::new());
        }
        let mut out: Vec<Value> = Vec::with_capacity(real_end - start);
        for raw in &lines[start..real_end] {
            if let Ok(v) = serde_json::from_str::<Value>(raw) {
                out.push(v);
            }
        }
        Ok(out)
    })
}
#[tauri::command]
pub fn save_lounge_summary(room_id: String, summary: Value) -> Result<Value, String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let p = summary_path(&room_id);
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        StorageService::atomic_write_json(&p, &summary).map_err(|e| e.to_string())?;
        Ok(summary)
    })
}
#[tauri::command]
pub fn get_lounge_summary(room_id: String) -> Result<Value, String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let p = summary_path(&room_id);
        if !p.exists() {
            return Ok(Value::Null);
        }
        let data = std::fs::read_to_string(&p).map_err(|e| e.to_string())?;
        let v: Value = serde_json::from_str(&data).map_err(|_| "LOUNGE_SUMMARY_CORRUPT".to_string())?;
        Ok(v)
    })
}
fn rewrite_history(room_id: &str, mut f: impl FnMut(&Value) -> Option<Value>) -> Result<Option<Value>, String> {
    let hp = history_path(room_id);
    let mut all: Vec<Value> = Vec::new();
    if hp.exists() {
        let file = std::fs::File::open(&hp).map_err(|e| e.to_string())?;
        let reader = BufReader::new(file);
        for line in reader.lines() {
            let line = line.map_err(|e| e.to_string())?;
            if line.trim().is_empty() {
                continue;
            }
            match serde_json::from_str::<Value>(&line) {
                Ok(v) => all.push(v),
                Err(_) => continue,
            }
        }
    }
    let mut out: Vec<Value> = Vec::new();
    for v in all {
        if let Some(nv) = f(&v) {
            out.push(nv);
        }
    }
    let mut buf = String::new();
    for v in &out {
        buf.push_str(&serde_json::to_string(v).map_err(|e| e.to_string())?);
        buf.push('\n');
    }
    if let Some(parent) = hp.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = hp.with_extension("jsonl.tmp");
    std::fs::write(&tmp, buf.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &hp).map_err(|e| e.to_string())?;
    Ok(out.last().cloned())
}
#[tauri::command]
pub fn edit_lounge_message(room_id: String, message_id: String, content: String) -> Result<Value, String> {
    validate_room_id(&room_id)?;
    if message_id.is_empty() || message_id.len() > 80 || message_id.contains('\n') {
        return Err("LOUNGE_BAD_MESSAGE_ID".to_string());
    }
    let content = content.trim().to_string();
    if content.is_empty() || content.len() > 20000 {
        return Err("LOUNGE_BAD_CONTENT".to_string());
    }
    with_room_lock(&room_id, || {
        let mut updated: Option<Value> = None;
        let last = rewrite_history(&room_id, |v| {
            if v.get("id").and_then(|x| x.as_str()) == Some(message_id.as_str()) {
                let mut nv = v.clone();
                nv["content"] = Value::from(content.clone());
                updated = Some(nv.clone());
                Some(nv)
            } else {
                Some(v.clone())
            }
        })?;
        if updated.is_some() {
            sync_room_snippet(&room_id, last.as_ref());
        }
        updated.ok_or_else(|| "LOUNGE_MESSAGE_NOT_FOUND".to_string())
    })
}
#[tauri::command]
pub fn delete_lounge_message(room_id: String, message_id: String) -> Result<(), String> {
    validate_room_id(&room_id)?;
    if message_id.is_empty() || message_id.len() > 80 || message_id.contains('\n') {
        return Err("LOUNGE_BAD_MESSAGE_ID".to_string());
    }
    with_room_lock(&room_id, || {
        let mut found = false;
        let last = rewrite_history(&room_id, |v| {
            if v.get("id").and_then(|x| x.as_str()) == Some(message_id.as_str()) {
                found = true;
                None
            } else {
                Some(v.clone())
            }
        })?;
        if !found {
            return Err("LOUNGE_MESSAGE_NOT_FOUND".to_string());
        }
        sync_room_snippet(&room_id, last.as_ref());
        Ok(())
    })
}

#[tauri::command]
pub fn clear_lounge_history(room_id: String) -> Result<(), String> {
    validate_room_id(&room_id)?;
    with_room_lock(&room_id, || {
        let hp = history_path(&room_id);
        if hp.exists() {
            std::fs::write(&hp, "").map_err(|e| e.to_string())?;
        }
        let sp = summary_path(&room_id);
        if sp.exists() {
            let _ = std::fs::remove_file(&sp);
        }
        sync_room_snippet(&room_id, None);
        Ok(())
    })
}
