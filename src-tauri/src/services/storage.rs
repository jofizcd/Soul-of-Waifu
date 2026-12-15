use base64::Engine;
use md5::{Digest, Md5};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use crate::models::{
    CharacterIndexEntry, CharacterShard, CharactersIndex, ChatAuthorNote, ChatHistoryTurn,
    MessageVariant, SettingsData, ShardChatMessage, ShardChatSession, SowVariableSchema,
    SHARD_FORMAT_VERSION,
};
use crate::services::path_resolver::PathResolver;
pub struct StorageService;
pub fn canonical_api_key(key: &str) -> String {
    if key.ends_with("_api") {
        key.to_string()
    } else {
        format!("{}_api", key)
    }
}
pub fn alias_api_key(canonical: &str) -> Option<String> {
    canonical.strip_suffix("_api").map(|s| s.to_string())
}
static SHARD_LOCKS: OnceLock<Mutex<HashMap<String, Arc<RwLock<()>>>>> = OnceLock::new();
impl StorageService {
    fn cmp_messages(a: &ShardChatMessage, b: &ShardChatMessage) -> std::cmp::Ordering {
        a.sequence_number
            .cmp(&b.sequence_number)
            .then_with(|| a.timestamp.unwrap_or(0).cmp(&b.timestamp.unwrap_or(0)))
            .then_with(|| a.message_id.cmp(&b.message_id))
    }
    fn shard_lock(name: &str) -> Arc<RwLock<()>> {
        let map = SHARD_LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
        let mut guard = map.lock().unwrap_or_else(|e| e.into_inner());
        guard
            .entry(name.to_string())
            .or_insert_with(|| Arc::new(RwLock::new(())))
            .clone()
    }
    fn index_lock() -> Arc<Mutex<()>> {
        static INDEX_LOCK: OnceLock<Arc<Mutex<()>>> = OnceLock::new();
        INDEX_LOCK
            .get_or_init(|| Arc::new(Mutex::new(())))
            .clone()
    }
    fn temp_path_for(path: &Path, counter: u64) -> PathBuf {
        let pid = std::process::id();
        let ts = chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0);
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("data");
        path.with_file_name(format!("{}.tmp{}_{}_{}", name, pid, ts, counter))
    }
    pub fn sweep_temp_files(path: &Path) -> usize {
        let Some(dir) = path.parent() else { return 0 };
        let Some(target) = path.file_name().and_then(|n| n.to_str()) else { return 0 };
        let stem = target.split('.').next().unwrap_or(target);
        let prefixes = [
            format!("{}.tmp", target),
            format!("{}.tmp", stem),
            format!("{}.restore", stem),
        ];
        let Ok(entries) = std::fs::read_dir(dir) else { return 0 };
        let mut removed = 0;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if prefixes.iter().any(|p| name.starts_with(p.as_str())) && entry.path().is_file() {
                if std::fs::remove_file(entry.path()).is_ok() {
                    removed += 1;
                }
            }
        }
        removed
    }
    pub fn atomic_write_json<T: Serialize>(path: &Path, data: &T) -> Result<(), String> {
        static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);
        PathResolver::ensure_parent_dir(path).map_err(|e| e.to_string())?;
        let uniq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let tmp_path = Self::temp_path_for(path, uniq);
        let json_bytes = serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?;
        {
            use std::io::Write;
            let mut f = std::fs::File::create(&tmp_path).map_err(|e| e.to_string())?;
            f.write_all(&json_bytes).map_err(|e| e.to_string())?;
            f.flush().map_err(|e| e.to_string())?;
            f.sync_all().map_err(|e| e.to_string())?;
        }
        const RENAME_ATTEMPTS: u32 = 8;
        let mut last_err = String::new();
        for attempt in 0..RENAME_ATTEMPTS {
            match std::fs::rename(&tmp_path, path) {
                Ok(_) => return Ok(()),
                Err(e) => {
                    last_err = e.to_string();
                    if attempt + 1 < RENAME_ATTEMPTS {
                        std::thread::sleep(std::time::Duration::from_millis(
                            25 * (attempt as u64 + 1),
                        ));
                    }
                }
            }
        }
        Err(format!(
            "atomic_write_json: cannot replace {} after {} attempts: {}. The previous file is intact and the new data is preserved at {}",
            path.display(),
            RENAME_ATTEMPTS,
            last_err,
            tmp_path.display()
        ))
    }
    pub fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
        use std::io::Write;
        static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);
        PathResolver::ensure_parent_dir(path).map_err(|e| e.to_string())?;
        let uniq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let tmp_path = Self::temp_path_for(path, uniq);
        {
            let mut f = std::fs::File::create(&tmp_path).map_err(|e| e.to_string())?;
            f.write_all(bytes).map_err(|e| e.to_string())?;
            f.flush().map_err(|e| e.to_string())?;
            f.sync_all().map_err(|e| e.to_string())?;
        }
        const RENAME_ATTEMPTS: u32 = 8;
        let mut last_err = String::new();
        for attempt in 0..RENAME_ATTEMPTS {
            match std::fs::rename(&tmp_path, path) {
                Ok(_) => return Ok(()),
                Err(e) => {
                    last_err = e.to_string();
                    if attempt + 1 < RENAME_ATTEMPTS {
                        std::thread::sleep(std::time::Duration::from_millis(25 * (attempt as u64 + 1)));
                    }
                }
            }
        }
        Err(format!(
            "atomic_write_bytes: cannot replace {} after {} attempts: {}. New data preserved at {}",
            path.display(),
            RENAME_ATTEMPTS,
            last_err,
            tmp_path.display()
        ))
    }
    fn ui_kv_lock() -> Arc<Mutex<()>> {
        static UI_KV_LOCK: OnceLock<Arc<Mutex<()>>> = OnceLock::new();
        UI_KV_LOCK
            .get_or_init(|| Arc::new(Mutex::new(())))
            .clone()
    }
    fn settings_lock() -> Arc<Mutex<()>> {
        static SETTINGS_LOCK: OnceLock<Arc<Mutex<()>>> = OnceLock::new();
        SETTINGS_LOCK
            .get_or_init(|| Arc::new(Mutex::new(())))
            .clone()
    }
    pub fn patch_ui_kv(
        path: &Path,
        patch: &HashMap<String, Option<String>>,
    ) -> Result<(), String> {
        if patch.is_empty() {
            return Ok(());
        }
        let lock = Self::ui_kv_lock();
        let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
        let mut map: serde_json::Map<String, serde_json::Value> = match std::fs::read_to_string(path) {
            Ok(text) if !text.trim().is_empty() => {
                match serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(&text) {
                    Ok(map) => map,
                    Err(e) => {
                        let stamp = chrono::Utc::now()
                            .timestamp_nanos_opt()
                            .unwrap_or_default();
                        let quarantine = path.with_file_name(format!(
                            "{}.corrupt-{}",
                            path.file_name()
                                .and_then(|n| n.to_str())
                                .unwrap_or("ui_kv.json"),
                            stamp
                        ));
                        let _ = std::fs::rename(path, &quarantine);
                        crate::services::AppLogger::error(
                            "storage",
                            &format!(
                                "ui_kv.json was unreadable ({}); moved to {} and started a fresh one.",
                                e,
                                quarantine.display()
                            ),
                        );
                        serde_json::Map::new()
                    }
                }
            }
            _ => serde_json::Map::new(),
        };
        for (key, value) in patch {
            match value {
                Some(v) => {
                    map.insert(key.clone(), serde_json::Value::String(v.clone()));
                }
                None => {
                    map.remove(key);
                }
            }
        }
        let bytes = serde_json::to_vec(&serde_json::Value::Object(map)).map_err(|e| e.to_string())?;
        Self::atomic_write_bytes(path, &bytes)
    }
    pub fn calculate_shard_rel_path(name: &str) -> String {
        let safe_name = PathResolver::sanitize_file_component(name);
        let mut hasher = Md5::new();
        hasher.update(name.as_bytes());
        let digest = format!("{:x}", hasher.finalize());
        format!("characters/{}_{}.json", safe_name, &digest[..8])
    }
    pub fn get_settings_path() -> PathBuf {
        PathResolver::resolve_write("app/configuration/settings.json")
    }
    pub fn get_api_path() -> PathBuf {
        PathResolver::resolve_write("app/configuration/api.json")
    }
    pub fn get_characters_index_path() -> PathBuf {
        PathResolver::resolve_write("app/configuration/characters.json")
    }
    pub fn get_settings() -> Result<SettingsData, String> {
        let path = Self::get_settings_path();
        if !path.exists() {
            return Ok(SettingsData::default());
        }
        let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse settings.json: {}", e))
    }
    pub fn save_settings(settings: &SettingsData) -> Result<(), String> {
        let path = Self::get_settings_path();
        let incoming = serde_json::to_value(settings).map_err(|e| e.to_string())?;
        let lock = Self::settings_lock();
        let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
        let existing = match std::fs::read_to_string(&path) {
            Ok(text) if !text.trim().is_empty() => serde_json::from_str::<serde_json::Value>(&text).ok(),
            _ => None,
        };
        let merged = Self::merge_settings(existing.as_ref(), incoming);
        let bytes = serde_json::to_vec_pretty(&merged).map_err(|e| e.to_string())?;
        Self::atomic_write_bytes(&path, &bytes)
    }
    pub fn merge_settings(
        existing: Option<&serde_json::Value>,
        incoming: serde_json::Value,
    ) -> serde_json::Value {
        let mut out = match existing {
            Some(v) if v.is_object() => v.clone(),
            _ => serde_json::json!({}),
        };
        let Some(obj) = out.as_object_mut() else {
            return incoming;
        };
        for section in ["main_settings", "user_data"] {
            let Some(incoming_section) = incoming.get(section).and_then(|v| v.as_object()) else {
                continue;
            };
            let mut merged_section = obj
                .get(section)
                .and_then(|v| v.as_object())
                .cloned()
                .unwrap_or_default();
            for (key, value) in incoming_section {
                merged_section.insert(key.clone(), value.clone());
            }
            obj.insert(section.to_string(), serde_json::Value::Object(merged_section));
        }
        out
    }
    pub fn get_api_keys() -> Result<HashMap<String, serde_json::Value>, String> {
        let path = Self::get_api_path();
        if !path.exists() {
            return Ok(HashMap::new());
        }
        let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse api.json: {}", e))
    }
    pub fn save_api_keys(keys: &HashMap<String, serde_json::Value>) -> Result<(), String> {
        let path = Self::get_api_path();
        if path.exists() {
            let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
            if !text.trim().is_empty() {
                serde_json::from_str::<HashMap<String, serde_json::Value>>(&text).map_err(|e| {
                    format!(
                        "save_api_keys: refusing to write — api.json is unreadable ({}); not overwriting it",
                        e
                    )
                })?;
            }
        }
        Self::atomic_write_json(&path, keys)
    }
    pub fn save_api_token(key: &str, value: &str) -> Result<(), String> {
        let mut keys = match Self::get_api_keys() {
            Ok(k) => k,
            Err(e) => {
                if Self::get_api_path().exists() {
                    return Err(format!(
                        "save_api_token: refusing to write — api.json is unreadable ({}); not overwriting it with a single key",
                        e
                    ));
                }
                HashMap::new()
            }
        };
        let canonical = canonical_api_key(key);
        if let Some(alias) = alias_api_key(&canonical) {
            keys.remove(&alias);
        }
        keys.insert(canonical, serde_json::Value::String(value.to_string()));
        Self::save_api_keys(&keys)
    }
    pub fn get_api_token(keys: &HashMap<String, serde_json::Value>, key: &str) -> Option<String> {
        let canonical = canonical_api_key(key);
        keys.get(&canonical)
            .or_else(|| keys.get(key))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .filter(|s| !s.trim().is_empty())
    }
    pub fn get_characters_index() -> Result<CharactersIndex, String> {
        let path = Self::get_characters_index_path();
        if !path.exists() {
            return Ok(CharactersIndex::default());
        }
        let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse characters.json: {}", e))
    }
    pub fn save_characters_index(index: &CharactersIndex) -> Result<(), String> {
        let path = Self::get_characters_index_path();
        Self::atomic_write_json(&path, index)
    }
    fn read_index_for_update() -> Result<CharactersIndex, String> {
        match Self::get_characters_index() {
            Ok(idx) => Ok(idx),
            Err(e) => Err(format!(
                "refusing to modify characters.json: index unreadable ({}). The existing file is left untouched.",
                e
            )),
        }
    }
    fn load_character_shard(name: &str) -> Result<CharacterShard, String> {
        let index = Self::get_characters_index()?;
        let shard_rel = if let Some(entry) = index.character_list.get(name) {
            entry.__shard__.clone()
        } else {
            Self::calculate_shard_rel_path(name)
        };
        let full_path = PathResolver::resolve_write(&format!("app/configuration/{}", shard_rel));
        if !full_path.exists() {
            return Err(format!("Character shard file not found: {:?}", full_path));
        }
        let content = std::fs::read_to_string(&full_path).map_err(|e| e.to_string())?;
        let mut shard: CharacterShard = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse character shard {:?}: {}", full_path, e))?;
        if shard.character_name.is_none() {
            shard.character_name = Some(name.to_string());
        }
        Ok(shard)
    }
    fn index_entry_rel(name: &str) -> Option<String> {
        Self::get_characters_index()
            .ok()
            .and_then(|index| index.character_list.get(name).map(|e| e.__shard__.clone()))
    }
    fn ensure_session_defaults(shard: &mut CharacterShard) {
        if shard.current_chat.trim().is_empty() {
            shard.current_chat = "default".to_string();
        }
        let current = shard.current_chat.clone();
        shard.chats.entry(current.clone()).or_insert_with(|| {
            let mut session = ShardChatSession::default();
            session.name = current;
            session
        });
    }
    pub fn get_character_shard(name: &str) -> Result<CharacterShard, String> {
        let lock = Self::shard_lock(name);
        let load_err = {
            let _guard = lock.read().unwrap_or_else(|e| e.into_inner());
            match Self::load_character_shard(name) {
                Ok(mut shard) => {
                    Self::ensure_session_defaults(&mut shard);
                    return Ok(shard);
                }
                Err(e) => e,
            }
        };
        let _wguard = lock.write().unwrap_or_else(|e| e.into_inner());
        if let Some(rel) = Self::index_entry_rel(name) {
            let full = PathResolver::resolve_write(&format!("app/configuration/{}", rel));
            if !full.exists() {
                if let Ok(mut index) = Self::get_characters_index() {
                    if index.character_list.remove(name).is_some() {
                        let _ = Self::save_characters_index(&index);
                    }
                }
            }
        }
        Err(load_err)
    }
    pub fn character_exists(name: &str) -> bool {
        if let Ok(index) = Self::get_characters_index() {
            if index.character_list.contains_key(name) {
                return true;
            }
        }
        let shard_rel = Self::calculate_shard_rel_path(name);
        let full_path = PathResolver::resolve_write(&format!("app/configuration/{}", shard_rel));
        full_path.exists()
    }
    pub fn save_character_shard(name: &str, mut shard: CharacterShard) -> Result<(), String> {
        let lock = Self::shard_lock(name);
        let _guard = lock.write().unwrap_or_else(|e| e.into_inner());
        shard.shard_format_version = SHARD_FORMAT_VERSION;
        Self::save_character_shard_inner(name, shard)
    }
    fn save_character_shard_inner(name: &str, mut shard: CharacterShard) -> Result<(), String> {
        if shard.character_name.is_none() {
            shard.character_name = Some(name.to_string());
        }
        let avatar_stem = PathResolver::unique_stem(name);
        if let Some(ref av) = shard.character_avatar {
            let av_trimmed = av.trim();
            if av_trimmed.starts_with("data:image/") {
                if let Some(comma_pos) = av_trimmed.find(',') {
                    let header = &av_trimmed[..comma_pos];
                    let b64_data = &av_trimmed[comma_pos + 1..];
                    let ext = if header.contains("image/jpeg") || header.contains("image/jpg") {
                        "jpg"
                    } else if header.contains("image/webp") {
                        "webp"
                    } else if header.contains("image/gif") {
                        "gif"
                    } else {
                        "png"
                    };
                    if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64_data.trim()) {
                        let rel_avatar = format!("app/cache/avatars/{}_avatar.{}", avatar_stem, ext);
                        let disk_avatar = PathResolver::resolve_write(&rel_avatar);
                        if let Ok(()) = PathResolver::ensure_parent_dir(&disk_avatar) {
                            if std::fs::write(&disk_avatar, &bytes).is_ok() {
                                shard.character_avatar = Some(rel_avatar);
                            }
                        }
                    }
                }
            } else if !av_trimmed.is_empty()
                && !av_trimmed.starts_with("http://")
                && !av_trimmed.starts_with("https://")
                && !av_trimmed.starts_with("asset://")
            {
                let disk_path = PathResolver::resolve(av_trimmed);
                if disk_path.exists() && disk_path.is_file() {
                    let ext = disk_path
                        .extension()
                        .and_then(|e| e.to_str())
                        .unwrap_or("png");
                    let rel_avatar = format!("app/cache/avatars/{}_avatar.{}", avatar_stem, ext);
                    let dest_avatar = PathResolver::resolve_write(&rel_avatar);
                    if disk_path != dest_avatar {
                        if let Ok(()) = PathResolver::ensure_parent_dir(&dest_avatar) {
                            let _ = std::fs::copy(&disk_path, &dest_avatar);
                            shard.character_avatar = Some(rel_avatar);
                        }
                    }
                } else {
                    let check_png = format!("app/cache/avatars/{}_avatar.png", avatar_stem);
                    let check_webp = format!("app/cache/avatars/{}_avatar.webp", avatar_stem);
                    let check_jpg = format!("app/cache/avatars/{}_avatar.jpg", avatar_stem);
                    if PathResolver::resolve_write(&check_png).exists() {
                        shard.character_avatar = Some(check_png);
                    } else if PathResolver::resolve_write(&check_webp).exists() {
                        shard.character_avatar = Some(check_webp);
                    } else if PathResolver::resolve_write(&check_jpg).exists() {
                        shard.character_avatar = Some(check_jpg);
                    }
                }
            }
        } else {
            let check_png = format!("app/cache/avatars/{}_avatar.png", avatar_stem);
            let check_webp = format!("app/cache/avatars/{}_avatar.webp", avatar_stem);
            if PathResolver::resolve_write(&check_png).exists() {
                shard.character_avatar = Some(check_png);
            } else if PathResolver::resolve_write(&check_webp).exists() {
                shard.character_avatar = Some(check_webp);
            }
        }
        let index_lock = Self::index_lock();
        let _index_guard = index_lock.lock().unwrap_or_else(|e| e.into_inner());
        let mut index = Self::read_index_for_update()?;
        let shard_rel = if let Some(entry) = index.character_list.get(name) {
            entry.__shard__.clone()
        } else {
            Self::calculate_shard_rel_path(name)
        };
        let shard_full_path = PathResolver::resolve_write(&format!("app/configuration/{}", shard_rel));
        Self::atomic_write_json(&shard_full_path, &shard)?;
        index.character_list.insert(
            name.to_string(),
            CharacterIndexEntry {
                __shard__: shard_rel,
                character_avatar: shard.character_avatar.clone(),
            },
        );
        Self::save_characters_index(&index)?;
        Ok(())
    }
    pub fn read_avatar_data_url(path: &str) -> Result<String, String> {
        let trimmed = path.trim();
        if trimmed.starts_with("data:image/") {
            return Ok(trimmed.to_string());
        }
        let p = PathResolver::resolve(trimmed);
        let (target_path, mime) = if p.exists() && p.is_file() {
            let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("png").to_lowercase();
            let mime = match ext.as_str() {
                "webp" => "image/webp",
                "jpg" | "jpeg" | "jfif" => "image/jpeg",
                "gif" => "image/gif",
                "svg" => "image/svg+xml",
                "bmp" => "image/bmp",
                "avif" => "image/avif",
                "png" => "image/png",
                _ => return Err("Unsupported image extension.".to_string()),
            };
            (p, mime)
        } else {
            return Err(format!("File not found: {:?}", p));
        };
        let bytes = std::fs::read(&target_path).map_err(|e| e.to_string())?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        Ok(format!("data:{};base64,{}", mime, b64))
    }
    pub fn get_app_root_dir() -> Result<String, String> {
        Ok(PathResolver::get_app_root().to_string_lossy().to_string())
    }
    pub fn rename_character(old_name: &str, new_name: &str) -> Result<(), String> {
        let old_clean = old_name.trim();
        let new_clean = new_name.trim();
        if old_clean.is_empty() || new_clean.is_empty() {
            return Err("Character rename requires both old and new names.".to_string());
        }
        if old_clean == new_clean {
            return Ok(());
        }

        let old_lock = Self::shard_lock(old_clean);
        let _old_guard = old_lock.write().unwrap_or_else(|e| e.into_inner());
        let new_lock = Self::shard_lock(new_clean);
        let _new_guard = new_lock.write().unwrap_or_else(|e| e.into_inner());
        let index_lock = Self::index_lock();
        let _index_guard = index_lock.lock().unwrap_or_else(|e| e.into_inner());

        let mut index = Self::get_characters_index()?;
        let old_entry = match index.character_list.remove(old_clean) {
            Some(entry) => entry,
            None => return Err(format!("Character '{}' not found in index", old_clean)),
        };

        let old_shard_path = PathResolver::resolve_write(&format!("app/configuration/{}", old_entry.__shard__));
        let new_shard_rel = Self::calculate_shard_rel_path(new_clean);
        let new_shard_path = PathResolver::resolve_write(&format!("app/configuration/{}", new_shard_rel));

        let mut shard = if old_shard_path.exists() {
            let content = std::fs::read_to_string(&old_shard_path).map_err(|e| e.to_string())?;
            let mut s: CharacterShard = serde_json::from_str(&content).map_err(|e| e.to_string())?;
            s.character_name = Some(new_clean.to_string());
            s
        } else {
            return Err(format!("Shard file for '{}' not found", old_clean));
        };

        Self::migrate_character_sidecars(old_clean, new_clean, &mut shard);

        PathResolver::ensure_parent_dir(&new_shard_path).map_err(|e| e.to_string())?;
        let new_json = serde_json::to_string_pretty(&shard).map_err(|e| e.to_string())?;
        Self::atomic_write_bytes(&new_shard_path, new_json.as_bytes())?;

        if old_shard_path.exists() && old_shard_path != new_shard_path {
            let _ = std::fs::remove_file(&old_shard_path);
        }

        let mut new_entry = old_entry;
        new_entry.__shard__ = new_shard_rel;
        new_entry.character_avatar = shard.character_avatar.clone();
        index.character_list.insert(new_clean.to_string(), new_entry);
        Self::save_characters_index(&index)?;

        Ok(())
    }

    fn migrate_character_sidecars(old_name: &str, new_name: &str, shard: &mut CharacterShard) {
        let old_unique = PathResolver::unique_stem(old_name);
        let new_unique = PathResolver::unique_stem(new_name);
        if old_unique == new_unique {
            return;
        }

        let dirs = ["soul_memory", "generated_images", "attachments", "tts_audio"];
        for dir in &dirs {
            let old_dir = PathResolver::resolve_write(&format!("app/data/{}/{}", dir, old_unique));
            let new_dir = PathResolver::resolve_write(&format!("app/data/{}/{}", dir, new_unique));
            if old_dir.is_dir() {
                if !new_dir.exists() {
                    let _ = std::fs::rename(&old_dir, &new_dir);
                } else if let Ok(entries) = std::fs::read_dir(&old_dir) {
                    for entry in entries.flatten() {
                        let src = entry.path();
                        if let Some(file_name) = src.file_name() {
                            let dst = new_dir.join(file_name);
                            let _ = std::fs::rename(&src, &dst);
                        }
                    }
                    let _ = std::fs::remove_dir_all(&old_dir);
                }
            }
        }

        let avatar_dir = PathResolver::resolve_write("app/cache/avatars");
        if avatar_dir.is_dir() {
            let old_prefix = format!("{}_avatar.", old_unique);
            let new_prefix = format!("{}_avatar.", new_unique);
            if let Ok(entries) = std::fs::read_dir(&avatar_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_file() {
                        if let Some(file_name) = path.file_name().and_then(|n| n.to_str()) {
                            if file_name.starts_with(&old_prefix) {
                                let ext = &file_name[old_prefix.len()..];
                                let new_path = avatar_dir.join(format!("{}{}", new_prefix, ext));
                                let _ = std::fs::rename(&path, &new_path);
                                if let Some(ref av) = shard.character_avatar {
                                    if av.contains(&format!("{}_avatar.", old_unique)) {
                                        shard.character_avatar = Some(av.replace(&format!("{}_avatar.", old_unique), &format!("{}_avatar.", new_unique)));
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    pub fn delete_character(name: &str) -> Result<(), String> {
        let char_lock = Self::shard_lock(name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let index_lock = Self::index_lock();
        let _index_guard = index_lock.lock().unwrap_or_else(|e| e.into_inner());
        let mut index = Self::get_characters_index()?;
        if let Some(entry) = index.character_list.remove(name) {
            let shard_path = PathResolver::resolve_write(&format!("app/configuration/{}", entry.__shard__));
            if shard_path.exists() {
                let _ = std::fs::remove_file(shard_path);
            }
            Self::remove_character_sidecars(name);
            Self::save_characters_index(&index)?;
        } else {
            let orphan_rel = Self::calculate_shard_rel_path(name);
            let orphan = PathResolver::resolve_write(&format!("app/configuration/{}", orphan_rel));
            if orphan.is_file() {
                let _ = std::fs::remove_file(orphan);
            }
        }
        Ok(())
    }
    fn remove_character_sidecars(name: &str) {
        let unique = PathResolver::unique_stem(name);
        let mem_dir = PathResolver::resolve_write(&format!("app/data/soul_memory/{}", unique));
        if mem_dir.is_dir() {
            let _ = std::fs::remove_dir_all(mem_dir);
        }
        let img_dir = PathResolver::resolve_write(&format!("app/data/generated_images/{}", unique));
        if img_dir.is_dir() {
            let _ = std::fs::remove_dir_all(img_dir);
        }
        let att_dir = PathResolver::resolve_write(&format!("app/data/attachments/{}", unique));
        if att_dir.is_dir() {
            let _ = std::fs::remove_dir_all(att_dir);
        }
        let tts_dir = PathResolver::resolve_write(&format!("app/data/tts_audio/{}", unique));
        if tts_dir.is_dir() {
            let _ = std::fs::remove_dir_all(tts_dir);
        }
        let avatar_dir = PathResolver::resolve_write("app/cache/avatars");
        if avatar_dir.is_dir() {
            let prefix = format!("{}_avatar.", unique);
            if let Ok(entries) = std::fs::read_dir(&avatar_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    let hit = path
                        .is_file()
                        && path
                            .file_name()
                            .and_then(|n| n.to_str())
                            .map(|n| n.starts_with(&prefix))
                            .unwrap_or(false);
                    if hit {
                        let _ = std::fs::remove_file(path);
                    }
                }
            }
        }
    }
    pub fn branch_chat(
        char_name: &str,
        source_chat_id: &str,
        fork_msg_id: Option<&str>,
        new_name: Option<&str>,
    ) -> Result<String, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let source_chat = shard
            .chats
            .get(source_chat_id)
            .ok_or_else(|| format!("Source chat '{}' not found", source_chat_id))?;
        let new_chat_id = uuid::Uuid::new_v4().to_string();
        let branch_name = match new_name {
            Some(n) if !n.trim().is_empty() => n.trim().to_string(),
            _ => format!("{}_branch_{}", source_chat.name, &new_chat_id[..6]),
        };
        let mut branched_content: HashMap<String, ShardChatMessage> = HashMap::new();
        let anchor = fork_msg_id.filter(|id| !id.trim().is_empty())
            .map(|id| source_chat.chat_content.get(id)
                .ok_or_else(|| format!("Fork message '{}' not found in source chat", id)))
            .transpose()?;
        let mut next_message: Option<&ShardChatMessage> = None;
        for (msg_id, msg) in &source_chat.chat_content {
            if anchor.is_some_and(|fork| Self::cmp_messages(msg, fork).is_gt()) {
                if next_message.is_none_or(|next| Self::cmp_messages(msg, next).is_lt()) {
                    next_message = Some(msg);
                }
            } else {
                branched_content.insert(msg_id.clone(), msg.clone());
            }
        }
        let mut sorted_messages: Vec<&ShardChatMessage> = branched_content.values().collect();
        sorted_messages.sort_by(|a, b| Self::cmp_messages(a, b));
        let snapshot = |m: &ShardChatMessage| m.extra.get("variables_state_snapshot")
            .and_then(|v| serde_json::from_value::<HashMap<String, serde_json::Value>>(v.clone()).ok());
        let branch_variables = match next_message {
            None => source_chat.variables_state.clone(),
            Some(next) => anchor.and_then(snapshot)
                .or_else(|| next.variables_state_before.clone())
                .or_else(|| sorted_messages.iter().rev().find_map(|m| snapshot(m).or_else(|| m.variables_state_before.clone())))
                .unwrap_or_default(),
        };
        let covered = source_chat.last_summarized_sequence;
        let crosses_fork = next_message.is_some_and(|m| covered == 0 || covered >= m.sequence_number)
            || anchor.is_some_and(|m| covered > m.sequence_number);
        let (summary_text, last_summarized_sequence) = if crosses_fork || source_chat.summary_text.trim().is_empty() {
            (String::new(), 0)
        } else {
            (source_chat.summary_text.clone(), source_chat.last_summarized_sequence)
        };

        let mut branch_extra = source_chat.extra.clone();
        if next_message.is_some() {
            branch_extra.remove("variable_history");
        }
        let mut branched_history = Vec::new();
        let mut current_turn_user = String::new();
        for msg in &sorted_messages {
            let active_text = msg
                .variants
                .iter()
                .find(|v| v.variant_id == msg.current_variant_id)
                .map(|v| v.text.as_str())
                .unwrap_or("");
            if msg.is_user {
                if !current_turn_user.is_empty() {
                    current_turn_user.push_str("\n\n");
                }
                current_turn_user.push_str(active_text);
            } else {
                branched_history.push(crate::models::ChatHistoryTurn {
                    user: std::mem::take(&mut current_turn_user),
                    character: active_text.to_string(),
                });
            }
        }
        if !current_turn_user.is_empty() {
            branched_history.push(crate::models::ChatHistoryTurn {
                user: current_turn_user,
                character: String::new(),
            });
        }
        let new_session = ShardChatSession {
            name: branch_name,
            created_at: chrono::Utc::now().to_rfc3339(),
            current_emotion: sorted_messages.iter().rev()
                .find_map(|msg| msg.emotion.clone())
                .unwrap_or_else(|| "neutral".to_string()),
            summary_text,
            last_summarized_sequence,
            chat_history: branched_history,
            chat_content: branched_content,
            variables_state: branch_variables,
            author_notes: source_chat.author_notes.clone(),
            is_branch: Some(true),
            parent_chat_id: Some(source_chat_id.to_string()),
            fork_message_id: fork_msg_id.map(|s| s.to_string()),
            extra: branch_extra,
        };
        shard.chats.insert(new_chat_id.clone(), new_session);
        shard.current_chat = new_chat_id.clone();
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(new_chat_id)
    }
    pub fn mutate_variables(
        char_name: &str,
        chat_id: &str,
        updates: &serde_json::Value,
        operation: Option<&str>,
    ) -> Result<serde_json::Value, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = if chat_id.is_empty() {
            shard.current_chat.clone()
        } else {
            chat_id.to_string()
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let mut schema_map: HashMap<String, &SowVariableSchema> = HashMap::new();
        for v in &shard.sow_variables {
            schema_map.insert(v.id.clone(), v);
            schema_map.insert(v.name.clone(), v);
        }
        let op = operation.unwrap_or("add");
        if let Some(obj) = updates.as_object() {
            for (key, val) in obj {
                let schema = schema_map.get(key);
                let Some(schema) = schema else { continue };
                let state_key = schema.id.clone();
                if state_key != *key && session.variables_state.contains_key(key) && !session.variables_state.contains_key(&state_key) {
                    if let Some(old_val) = session.variables_state.remove(key) {
                        session.variables_state.insert(state_key.clone(), old_val);
                    }
                }
                let current_val = session
                    .variables_state
                    .entry(state_key)
                    .or_insert_with(|| {
                        schema.default.clone()
                    });
                fn parse_i64_value(v: &serde_json::Value) -> Option<i64> {
                    match v {
                        serde_json::Value::Number(n) => n.as_i64().or_else(|| n.as_f64().map(|f| f.trunc() as i64)),
                        serde_json::Value::String(s) => {
                            let t = s.trim().trim_start_matches('+');
                            t.parse::<i64>().ok().or_else(|| t.parse::<f64>().ok().map(|f| f.trunc() as i64))
                        }
                        serde_json::Value::Bool(b) => Some(if *b { 1 } else { 0 }),
                        _ => None,
                    }
                }
                match schema.r#type.as_str() {
                    "int" => {
                        let cur_num = current_val.as_i64().unwrap_or(0);
                        let mut next_num = match op {
                            "set" => parse_i64_value(val).unwrap_or(cur_num),
                            _ => {
                                let delta = parse_i64_value(val).unwrap_or(0);
                                cur_num + delta
                            }
                        };
                        if let Some(min_v) = schema.min {
                            next_num = next_num.max(min_v);
                        }
                        if let Some(max_v) = schema.max {
                            next_num = next_num.min(max_v);
                        }
                        *current_val = serde_json::json!(next_num);
                    }
                    "counter" => {
                        let cur_num = current_val.as_i64().unwrap_or(0);
                        let mut next_num = match op {
                            "set" => parse_i64_value(val).unwrap_or(cur_num),
                            _ => {
                                let delta = parse_i64_value(val).unwrap_or(0);
                                cur_num + delta
                            }
                        };
                        let floor = schema.min.unwrap_or(0);
                        next_num = next_num.max(floor);
                        if let Some(max_v) = schema.max {
                            next_num = next_num.min(max_v);
                        }
                        *current_val = serde_json::json!(next_num);
                    }
                    "float" => {
                        let cur_num = current_val.as_f64().unwrap_or(0.0);
                        let next_parsed = match val {
                            serde_json::Value::Number(n) => n.as_f64(),
                            serde_json::Value::String(s) => {
                                s.trim().trim_start_matches('+').replace(',', ".").parse::<f64>().ok()
                            }
                            serde_json::Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
                            _ => None,
                        };
                        let mut next_num = match op {
                            "set" => next_parsed.unwrap_or(cur_num),
                            _ => cur_num + next_parsed.unwrap_or(0.0),
                        };
                        next_num = (next_num * 10.0).round() / 10.0;
                        if let Some(min_v) = schema.min {
                            next_num = next_num.max(min_v as f64);
                        }
                        if let Some(max_v) = schema.max {
                            next_num = next_num.min(max_v as f64);
                        }
                        *current_val = serde_json::json!(next_num);
                    }
                    "enum" => {
                        if let Some(s) = val.as_str() {
                            let candidate = s.trim().to_string();
                            let allowed = schema.extra.get("options").and_then(|o| o.as_array());
                            let ok = match allowed {
                                Some(arr) if !arr.is_empty() => arr.iter().any(|o| o.as_str() == Some(candidate.as_str())),
                                _ => !candidate.is_empty(),
                            };
                            if ok {
                                *current_val = serde_json::json!(candidate);
                            }
                        }
                    }
                    "date" => {
                        if let Some(s) = val.as_str() {
                            let t = s.trim();
                            let valid = t.len() == 10
                                && t.as_bytes().get(4) == Some(&b'-')
                                && t.as_bytes().get(7) == Some(&b'-')
                                && t[..4].parse::<u32>().is_ok()
                                && t[5..7].parse::<u32>().is_ok()
                                && t[8..10].parse::<u32>().is_ok();
                            if valid {
                                *current_val = serde_json::json!(t);
                            }
                        }
                    }
                    "bool" => {
                        let current_b = current_val.as_bool().unwrap_or(false);
                        let next_b = match val {
                            serde_json::Value::Bool(b) => *b,
                            serde_json::Value::String(s) => {
                                let lower = s.trim().to_lowercase();
                                if matches!(
                                    lower.as_str(),
                                    "true" | "1" | "yes" | "y" | "on" | "да" | "ага" | "есть" | "вкл" | "はい" | "うん"
                                ) {
                                    true
                                } else if matches!(
                                    lower.as_str(),
                                    "false" | "0" | "no" | "n" | "off" | "нет" | "выкл" | "いいえ" | "いや"
                                ) {
                                    false
                                } else {
                                    current_b
                                }
                            }
                            serde_json::Value::Number(n) => n.as_i64().unwrap_or(0) != 0,
                            _ => current_b,
                        };
                        *current_val = serde_json::json!(next_b);
                    }
                    "list" => {
                        let mut list: Vec<serde_json::Value> = match current_val {
                            serde_json::Value::Array(a) => a.clone(),
                            _ => Vec::new(),
                        };
                        if let Some(item_str) = val.as_str() {
                            if item_str.starts_with('+') {
                                let add_item = serde_json::json!(&item_str[1..]);
                                if !list.contains(&add_item) {
                                    list.push(add_item);
                                }
                            } else if item_str.starts_with('-') {
                                let remove_item = serde_json::json!(&item_str[1..]);
                                list.retain(|x| x != &remove_item);
                            } else {
                                let add_item = serde_json::json!(item_str);
                                if !list.contains(&add_item) {
                                    list.push(add_item);
                                }
                            }
                        } else if let Some(items) = val.as_array() {
                            if op == "set" {
                                list = items.clone();
                            } else {
                                for it in items {
                                    if !list.contains(it) {
                                        list.push(it.clone());
                                    }
                                }
                            }
                        }
                        *current_val = serde_json::Value::Array(list);
                    }
                    _ => {
                        if let Some(s) = val.as_str() {
                            let cap = schema.extra.get("maxLen").and_then(|v| v.as_u64()).unwrap_or(280) as usize;
                            let t = s.trim();
                            let out: String = t.chars().take(cap).collect();
                            *current_val = serde_json::json!(out);
                        } else {
                            *current_val = val.clone();
                        }
                    }
                }
            }
        }
        let result = serde_json::to_value(&session.variables_state)
            .map_err(|e| e.to_string())?;
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(result)
    }
    #[allow(clippy::too_many_arguments)]
    pub fn append_chat_message(
        char_name: &str,
        chat_id: Option<&str>,
        author_name: String,
        is_user: bool,
        text: String,
        message_id: Option<&str>,
        thought: Option<&str>,
        emotion: Option<&str>,
        timestamp: Option<i64>,
        variables_state_before: Option<HashMap<String, serde_json::Value>>,
        extra: Option<HashMap<String, serde_json::Value>>,
    ) -> Result<ShardChatMessage, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        if !shard.chats.contains_key(&active_chat_id) {
            if shard.chats.is_empty() {
                shard
                    .chats
                    .insert(active_chat_id.clone(), ShardChatSession::default());
            } else {
                return Err(format!("Chat '{}' not found", active_chat_id));
            }
        }
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let trimmed_id = message_id.map(|s| s.trim()).filter(|s| !s.is_empty());
        let final_id = trimmed_id.map(|s| s.to_string()).unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        let next_seq = if let Some(existing) = session.chat_content.get(&final_id) {
            existing.sequence_number
        } else {
            session
                .chat_content
                .values()
                .map(|m| m.sequence_number)
                .max()
                .unwrap_or(0)
                + 1
        };
        let existing = session.chat_content.get(&final_id).cloned();
        let clean_thought = thought.map(|s| s.trim()).filter(|s| !s.is_empty()).map(|s| s.to_string());
        let clean_emotion = emotion.map(|s| s.trim()).filter(|s| !s.is_empty()).map(|s| s.to_string());
        let clean_author = {
            let t = author_name.trim();
            if t.is_empty() {
                if is_user { "User".to_string() } else { char_name.to_string() }
            } else {
                t.to_string()
            }
        };
        let snap = match variables_state_before {
            Some(map) if !map.is_empty() => Some(map),
            Some(_) => None,
            None => existing
                .as_ref()
                .and_then(|e| e.variables_state_before.clone())
                .filter(|m| !m.is_empty()),
        };
        let mut merged_extra = existing
            .as_ref()
            .map(|e| e.extra.clone())
            .unwrap_or_default();
        if let Some(new_extra) = extra {
            for (k, v) in new_extra {
                merged_extra.insert(k, v);
            }
        }
        let ts = timestamp.unwrap_or_else(|| chrono::Utc::now().timestamp_millis());
        let preserved_variant_id = existing
            .as_ref()
            .map(|e| e.current_variant_id.clone())
            .filter(|s| !s.is_empty());
        let preserved_thought = existing.as_ref().and_then(|e| e.thought.clone());
        let new_msg = ShardChatMessage {
            message_id: final_id.clone(),
            sequence_number: next_seq,
            author_name: clean_author,
            is_user,
            current_variant_id: preserved_variant_id.unwrap_or_else(|| "default".to_string()),
            variants: vec![MessageVariant {
                variant_id: "default".to_string(),
                text,
                thought: clean_thought.clone().or_else(|| preserved_thought.clone()),
                created_at: Some(chrono::Utc::now().to_rfc3339()),
            }],
            thought: clean_thought.or(preserved_thought),
            emotion: clean_emotion,
            timestamp: Some(ts),
            variables_state_before: snap,
            extra: merged_extra,
        };
        let mut merged_msg = new_msg;
        if let Some(old) = session.chat_content.get(&final_id) {
            if old.variants.len() > 1 {
                let mut kept: Vec<MessageVariant> = old
                    .variants
                    .iter()
                    .filter(|v| v.variant_id != "default")
                    .cloned()
                    .collect();
                let mut default_variant = merged_msg.variants.remove(0);
                if let Some(orig_default) = old.variants.iter().find(|v| v.variant_id == "default") {
                    if default_variant.created_at.is_none() {
                        default_variant.created_at = orig_default.created_at.clone();
                    }
                    if default_variant.thought.is_none() {
                        default_variant.thought = orig_default.thought.clone().or_else(|| old.thought.clone());
                    }
                }
                let mut all = vec![default_variant];
                all.append(&mut kept);
                merged_msg.variants = all;
                if old.current_variant_id != "default"
                    && merged_msg
                        .variants
                        .iter()
                        .any(|v| v.variant_id == old.current_variant_id)
                {
                    merged_msg.current_variant_id = old.current_variant_id.clone();
                }
            }
            if merged_msg.emotion.is_none() {
                merged_msg.emotion = old.emotion.clone();
            }
        }
        session.chat_content.insert(final_id.clone(), merged_msg.clone());
        let mut sorted_messages: Vec<&ShardChatMessage> = session.chat_content.values().collect();
        sorted_messages.sort_by(|a, b| Self::cmp_messages(a, b));
        let mut rebuilt: Vec<ChatHistoryTurn> = Vec::new();
        let mut current_turn_user = String::new();
        for msg in sorted_messages {
            let active_text = msg
                .variants
                .iter()
                .find(|v| v.variant_id == msg.current_variant_id)
                .map(|v| v.text.as_str())
                .unwrap_or("");
            if msg.is_user {
                current_turn_user = active_text.to_string();
            } else {
                rebuilt.push(ChatHistoryTurn {
                    user: std::mem::take(&mut current_turn_user),
                    character: active_text.to_string(),
                });
            }
        }
        if !current_turn_user.is_empty() {
            rebuilt.push(ChatHistoryTurn {
                user: current_turn_user,
                character: String::new(),
            });
        }
        session.chat_history = rebuilt;
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(merged_msg)
    }
    fn rebuild_history(session: &mut ShardChatSession) {
        let mut sorted: Vec<&ShardChatMessage> = session.chat_content.values().collect();
        sorted.sort_by(|a, b| Self::cmp_messages(a, b));
        let mut rebuilt: Vec<ChatHistoryTurn> = Vec::new();
        let mut cur = String::new();
        for msg in sorted {
            let t = msg
                .variants
                .iter()
                .find(|v| v.variant_id == msg.current_variant_id)
                .map(|v| v.text.as_str())
                .unwrap_or("");
            if msg.is_user {
                cur = t.to_string();
            } else {
                rebuilt.push(ChatHistoryTurn {
                    user: std::mem::take(&mut cur),
                    character: t.to_string(),
                });
            }
        }
        if !cur.is_empty() {
            rebuilt.push(ChatHistoryTurn { user: cur, character: String::new() });
        }
        session.chat_history = rebuilt;
    }
    pub fn edit_chat_message(
        char_name: &str,
        chat_id: Option<&str>,
        message_id: &str,
        new_text: &str,
    ) -> Result<bool, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let target = session
            .chat_content
            .get_mut(message_id)
            .ok_or_else(|| format!("Message '{}' not found", message_id))?;
        let changed_sequence = target.sequence_number;
        if target.variants.is_empty() {
            target
                .extra
                .insert("text".to_string(), serde_json::Value::String(new_text.to_string()));
        } else {
            let cur = target
                .variants
                .iter()
                .position(|v| v.variant_id == target.current_variant_id)
                .unwrap_or(0);
            target.variants[cur].text = new_text.to_string();
        }
        Self::invalidate_summary_for_message(session, changed_sequence);
        Self::rebuild_history(session);
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(true)
    }
    fn invalidate_summary_for_message(session: &mut ShardChatSession, sequence: u64) {
        if session.last_summarized_sequence > 0 && sequence <= session.last_summarized_sequence {
            session.summary_text.clear();
            session.last_summarized_sequence = 0;
        }
    }
    fn rewind_summary_coverage(session: &mut ShardChatSession) {
        let max_seq = session
            .chat_content
            .values()
            .map(|m| m.sequence_number)
            .max()
            .unwrap_or(0);
        if session.last_summarized_sequence > max_seq {
            session.last_summarized_sequence = max_seq;
        }
        if session.chat_content.is_empty() {
            session.summary_text.clear();
            session.last_summarized_sequence = 0;
        }
    }
    pub fn delete_chat_message(
        char_name: &str,
        chat_id: Option<&str>,
        message_id: &str,
    ) -> Result<bool, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let mut rolled_back = false;
        if let Some(removed) = session.chat_content.remove(message_id) {
            Self::invalidate_summary_for_message(session, removed.sequence_number);
            let is_tail = !session
                .chat_content
                .values()
                .any(|m| m.sequence_number > removed.sequence_number);
            if is_tail {
                if let Some(snap) = removed.variables_state_before {
                    if !snap.is_empty() {
                        session.variables_state = snap;
                        rolled_back = true;
                    }
                }
            }
        }
        Self::rebuild_history(session);
        Self::rewind_summary_coverage(session);
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(rolled_back)
    }
    pub fn delete_chat_messages(
        char_name: &str,
        chat_id: Option<&str>,
        message_ids: &[String],
    ) -> Result<bool, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let ids_set: std::collections::HashSet<&str> = message_ids.iter().map(|s| s.as_str()).collect();
        let mut candidates: Vec<&ShardChatMessage> = session
            .chat_content
            .values()
            .filter(|m| {
                ids_set.contains(m.message_id.as_str())
                    && m.variables_state_before.as_ref().map_or(false, |s| !s.is_empty())
            })
            .collect();
        let mut rolled_back = false;
        if !candidates.is_empty() {
            candidates.sort_by(|a, b| Self::cmp_messages(a, b));
            let max_deleted_seq = candidates.iter().map(|m| m.sequence_number).max().unwrap_or(0);
            let has_subsequent_remaining = session.chat_content.values().any(|m| {
                !ids_set.contains(m.message_id.as_str()) && m.sequence_number > max_deleted_seq
            });
            if !has_subsequent_remaining {
                if let Some(earliest) = candidates.first() {
                    if let Some(snap) = &earliest.variables_state_before {
                        session.variables_state = snap.clone();
                        rolled_back = true;
                    }
                }
            }
        }
        for id in message_ids {
            if let Some(removed) = session.chat_content.remove(id) {
                Self::invalidate_summary_for_message(session, removed.sequence_number);
            }
        }
        Self::rebuild_history(session);
        Self::rewind_summary_coverage(session);
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(rolled_back)
    }
    pub fn summarize_chat(
        char_name: &str,
        chat_id: Option<&str>,
        overwrite: Option<String>,
        covered_until: Option<u64>,
    ) -> Result<String, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let max_seq = session
            .chat_content
            .values()
            .map(|m| m.sequence_number)
            .max()
            .unwrap_or(0);
        match overwrite {
            Some(text) => {
                let trimmed = text.trim().to_string();
                if trimmed.is_empty() {
                    session.summary_text = String::new();
                    session.last_summarized_sequence = 0;
                    Self::save_character_shard_inner(char_name, shard)?;
                    return Ok(String::new());
                }
                let covered = covered_until.unwrap_or(max_seq).min(max_seq);
                session.summary_text = trimmed.clone();
                session.last_summarized_sequence = covered;
                Self::save_character_shard_inner(char_name, shard)?;
                Ok(trimmed)
            }
            None => Ok(session.summary_text.clone()),
        }
    }
    pub fn set_message_extra(
        char_name: &str,
        chat_id: Option<&str>,
        message_id: &str,
        key: &str,
        value: serde_json::Value,
    ) -> Result<(), String> {
        let trimmed_key = key.trim();
        if trimmed_key.is_empty() {
            return Err("Extra key must not be empty".to_string());
        }
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let msg = match session.chat_content.get_mut(message_id) {
            Some(msg) => msg,
            None if trimmed_key == "tts_audio" => return Ok(()),
            None => return Err(format!("Message '{}' not found", message_id)),
        };
        if value.is_null() {
            msg.extra.remove(trimmed_key);
        } else {
            msg.extra.insert(trimmed_key.to_string(), value);
            }
            Self::save_character_shard_inner(char_name, shard)?;
        Ok(())
    }
    pub fn backfill_message_timestamps(
        char_name: &str,
        chat_id: Option<&str>,
    ) -> Result<usize, String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let mut ids: Vec<String> = session.chat_content.keys().cloned().collect();
        ids.sort_by(|a, b| {
            let ma = session.chat_content.get(a);
            let mb = session.chat_content.get(b);
            match (ma, mb) {
                (Some(x), Some(y)) => Self::cmp_messages(x, y),
                (Some(_), None) => std::cmp::Ordering::Less,
                (None, Some(_)) => std::cmp::Ordering::Greater,
                (None, None) => a.cmp(b),
            }
        });
        let known: Vec<Option<i64>> = ids
            .iter()
            .map(|id| session.chat_content.get(id).and_then(|m| m.timestamp))
            .collect();
        if !known.iter().any(|t| t.is_none()) {
            return Ok(0);
        }
        let now = chrono::Utc::now().timestamp_millis();
        let mut fixed = 0usize;
        for (i, id) in ids.iter().enumerate() {
            if known[i].is_some() {
                continue;
            }
            let mut ts: Option<i64> = known.iter().skip(i + 1).flatten().next().copied();
            if ts.is_none() {
                ts = known[..i].iter().rev().flatten().next().copied();
            }
            if let Some(m) = session.chat_content.get_mut(id) {
                m.timestamp = Some(ts.unwrap_or(now));
                fixed += 1;
            }
        }
        if fixed > 0 {
            Self::save_character_shard_inner(char_name, shard)?;
        }
        Ok(fixed)
    }
    pub fn set_chat_author_notes(
        char_name: &str,
        chat_id: Option<&str>,
        content: &str,
        depth: u32,
    ) -> Result<(), String> {
        let char_lock = Self::shard_lock(char_name);
        let _guard = char_lock.write().unwrap_or_else(|e| e.into_inner());
        let mut shard = Self::load_character_shard(char_name)?;
        let active_chat_id = match chat_id {
            Some(cid) if !cid.is_empty() => cid.to_string(),
            _ => shard.current_chat.clone(),
        };
        let session = shard
            .chats
            .get_mut(&active_chat_id)
            .ok_or_else(|| format!("Chat '{}' not found", active_chat_id))?;
        let trimmed = content.trim();
        if trimmed.is_empty() {
            session.author_notes = None;
        } else {
            session.author_notes = Some(ChatAuthorNote {
                content: trimmed.chars().take(4000).collect(),
                depth: depth.min(20),
            });
        }
        Self::save_character_shard_inner(char_name, shard)?;
        Ok(())
    }
    fn get_bpe() -> Result<&'static tiktoken_rs::CoreBPE, String> {
        use std::sync::OnceLock;
        static BPE: OnceLock<Result<tiktoken_rs::CoreBPE, String>> = OnceLock::new();
        BPE.get_or_init(|| {
            tiktoken_rs::o200k_base().map_err(|e| e.to_string())
        })
        .as_ref()
        .map_err(|e| e.clone())
    }
    pub fn count_tokens(text: &str) -> Result<usize, String> {
        let bpe = Self::get_bpe()?;
        Ok(bpe.encode_ordinary(text).len())
    }
    pub fn count_tokens_batch(texts: &[String]) -> Result<Vec<usize>, String> {
        let bpe = Self::get_bpe()?;
        Ok(texts
            .iter()
            .map(|t| bpe.encode_ordinary(t).len())
            .collect())
    }
}
