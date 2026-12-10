use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use serde::{Deserialize, Serialize};
use crate::services::app_logger::AppLogger;
use crate::services::backup::BackupService;
use crate::services::path_resolver::PathResolver;
use crate::services::StorageService;
pub const SOWPACK_SCHEMA_VERSION: u32 = 2;
pub const CURRENT_DATA_FORMAT: u32 = 4;
pub const LEGACY_DATA_FORMAT: u32 = 1;
const MANIFEST_REL: &str = "app/configuration/data_version.json";
const LOG_TARGET: &str = "migration";
const SETTINGS_STEP: &str = "003-carry-over-2-5-1-settings";
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataVersionManifest {
    pub data_format_version: u32,
    pub app_version: String,
    #[serde(default)]
    pub migrated_at: Option<i64>,
    #[serde(default)]
    pub applied_steps: Vec<String>,
}
impl Default for DataVersionManifest {
    fn default() -> Self {
        Self {
            data_format_version: LEGACY_DATA_FORMAT,
            app_version: String::new(),
            migrated_at: None,
            applied_steps: Vec::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationStepRecord {
    pub id: String,
    pub from: u32,
    pub to: u32,
    pub description: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MigrationPlan {
    pub current_version: u32,
    pub target_version: u32,
    pub pending_steps: Vec<MigrationStepRecord>,
}
impl MigrationPlan {
    pub fn is_noop(&self) -> bool {
        self.pending_steps.is_empty()
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationOutcome {
    pub ok: bool,
    pub error: Option<String>,
    pub from_version: u32,
    pub to_version: u32,
    pub applied_steps: Vec<String>,
    pub safety_snapshot: Option<String>,
}
pub struct MigrationRunner;
fn manifest_path() -> PathBuf {
    PathResolver::resolve_write(MANIFEST_REL)
}
type StepFn = fn() -> Result<(), String>;
struct Step {
    id: &'static str,
    from: u32,
    to: u32,
    description: &'static str,
    run: StepFn,
}
fn registry() -> &'static [Step] {
    &[
        Step {
            id: "001-annotate-soul-memory",
            from: 1,
            to: 2,
            description: "Soul Memory states: allow files without a schema_version field",
            run: migrate_soul_memory_defaults,
        },
        Step {
            id: "002-stamp-character-shards",
            from: 2,
            to: 3,
            description: "Character shards: stamp shard_format_version",
            run: migrate_character_shards,
        },
        Step {
            id: SETTINGS_STEP,
            from: 3,
            to: 4,
            description: "settings.json: carry 2.5.1 theme, summary prompt, model directory and provider models over to their v3 homes",
            run: migrate_settings_v2,
        },
    ]
}
impl MigrationRunner {
    pub fn read_manifest() -> DataVersionManifest {
        let path = manifest_path();
        if !path.exists() {
            return DataVersionManifest::default();
        }
        match std::fs::read_to_string(&path) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
                AppLogger::error(LOG_TARGET, &format!("Manifest unreadable ({}), treating as v1.", e));
                DataVersionManifest::default()
            }),
            Err(_) => DataVersionManifest::default(),
        }
    }
    pub fn write_manifest(m: &DataVersionManifest) -> Result<(), String> {
        StorageService::atomic_write_json(&manifest_path(), m).map_err(|e| e.to_string())
    }
    pub fn plan() -> MigrationPlan {
        let m = Self::read_manifest();
        let from = m.data_format_version;
        let mut pending = Vec::new();
        let mut cursor = from;
        for step in registry() {
            if step.from < cursor {
                continue;
            }
            pending.push(MigrationStepRecord {
                id: step.id.to_string(),
                from: step.from,
                to: step.to,
                description: step.description.to_string(),
            });
            cursor = step.to;
        }
        MigrationPlan {
            current_version: from,
            target_version: CURRENT_DATA_FORMAT,
            pending_steps: pending,
        }
    }
    pub fn is_fresh_data_root() -> bool {
        if manifest_path().exists() {
            return false;
        }
        if PathResolver::resolve_write("app/configuration/consent.json").exists() {
            return false;
        }
        if Self::has_legacy_settings() {
            return false;
        }
        if Self::has_character_data() || Self::has_api_keys() || Self::has_bot_config() {
            return false;
        }
        const DIRS: &[&str] = &[
            "app/data/soul_memory",
            "app/data/soul_stage",
            "app/cache",
            "Backups",
        ];
        for rel in DIRS {
            let dir = PathResolver::resolve_write(rel);
            if Self::tree_has_files(&dir, 6) {
                return false;
            }
        }
        true
    }
    fn tree_has_files(dir: &PathBuf, depth: u8) -> bool {
        if depth == 0 || !dir.is_dir() {
            return false;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return false;
        };
        for entry in rd.flatten() {
            let path = entry.path();
            if path.is_file() {
                return true;
            }
            if path.is_dir() && Self::tree_has_files(&path, depth - 1) {
                return true;
            }
        }
        false
    }
    fn read_json(rel: &str) -> Option<serde_json::Value> {
        let text = std::fs::read_to_string(PathResolver::resolve_write(rel)).ok()?;
        serde_json::from_str(&text).ok()
    }
    fn has_character_data() -> bool {
        if let Some(index) = Self::read_json("app/configuration/characters.json") {
            if index
                .get("character_list")
                .and_then(|m| m.as_object())
                .map(|m| !m.is_empty())
                .unwrap_or(false)
            {
                return true;
            }
        }
        let dir = PathResolver::resolve_write("app/configuration/characters");
        if !dir.is_dir() {
            return false;
        }
        std::fs::read_dir(&dir)
            .map(|rd| {
                rd.flatten().any(|e| {
                    e.path()
                        .extension()
                        .and_then(|x| x.to_str())
                        .map(|x| x.eq_ignore_ascii_case("json"))
                        .unwrap_or(false)
                })
            })
            .unwrap_or(false)
    }
    fn has_non_empty_string(value: &serde_json::Value, depth: u8) -> bool {
        match value {
            serde_json::Value::String(s) => !s.trim().is_empty(),
            serde_json::Value::Array(items) if depth > 0 => {
                items.iter().any(|v| Self::has_non_empty_string(v, depth - 1))
            }
            serde_json::Value::Object(map) if depth > 0 => map
                .values()
                .any(|v| Self::has_non_empty_string(v, depth - 1)),
            _ => false,
        }
    }
    fn has_api_keys() -> bool {
        Self::read_json("app/configuration/api.json")
            .map(|v| Self::has_non_empty_string(&v, 3))
            .unwrap_or(false)
    }
    const LEGACY_SETTINGS_KEYS: &'static [&'static str] = &[
        "app_theme",
        "app_theme_name",
        "app_custom_colors",
        "gui_theme",
        "window_theme",
        "ui_appearance",
        "chat_appearance",
        "prompt_summary",
        "models_directory",
        "openai_model",
        "openrouter_model",
        "anthropic_model",
        "gemini_model",
        "mistral_model",
        "mistral_model_endpoint",
        "deepseek_model",
        "grok_model",
        "qwen_model",
        "zai_model",
    ];
    fn has_legacy_settings() -> bool {
        let Some(v) = Self::read_json("app/configuration/settings.json") else {
            return false;
        };
        let Some(ms) = v.get("main_settings").and_then(|m| m.as_object()) else {
            return false;
        };
        Self::LEGACY_SETTINGS_KEYS
            .iter()
            .any(|k| ms.contains_key(*k))
    }
    fn has_bot_config() -> bool {
        for rel in [
            "app/configuration/discord_bot.json",
            ".soul/configuration/discord_bot.json",
        ] {
            if let Some(cfg) = Self::read_json(rel) {
                let token = cfg
                    .get("token")
                    .and_then(|t| t.as_str())
                    .unwrap_or("")
                    .trim();
                if !token.is_empty() {
                    return true;
                }
            }
        }
        false
    }
    pub fn run_on_startup() -> MigrationOutcome {
        let plan = Self::plan();
        let from = plan.current_version;
        if plan.is_noop() {
            return MigrationOutcome {
                ok: true,
                error: None,
                from_version: from,
                to_version: from,
                applied_steps: Vec::new(),
                safety_snapshot: None,
            };
        }
        if !manifest_path().exists() && Self::is_fresh_data_root() {
            let manifest = DataVersionManifest {
                data_format_version: CURRENT_DATA_FORMAT,
                app_version: env!("CARGO_PKG_VERSION").to_string(),
                migrated_at: Some(chrono::Utc::now().timestamp()),
                applied_steps: registry().iter().map(|s| s.id.to_string()).collect(),
            };
            if let Err(e) = Self::write_manifest(&manifest) {
                AppLogger::error(LOG_TARGET, &format!("Could not write manifest: {}", e));
            } else {
                AppLogger::info(
                    LOG_TARGET,
                    "Fresh install: no prior data, manifest stamped without snapshot.",
                );
            }
            return MigrationOutcome {
                ok: true,
                error: None,
                from_version: CURRENT_DATA_FORMAT,
                to_version: CURRENT_DATA_FORMAT,
                applied_steps: Vec::new(),
                safety_snapshot: None,
            };
        }
        AppLogger::info(
            LOG_TARGET,
            &format!(
                "Data format v{} -> v{} ({} step(s)).",
                from,
                CURRENT_DATA_FORMAT,
                plan.pending_steps.len()
            ),
        );
        let snapshot = Self::safety_snapshot(&format!(
            "pre-migration-v{}-to-v{}",
            from, CURRENT_DATA_FORMAT
        ));
        let mut applied: Vec<String> = Vec::new();
        let mut manifest = Self::read_manifest();
        for step in registry() {
            if step.from < from {
                continue;
            }
            if manifest.applied_steps.iter().any(|s| s == step.id) {
                continue;
            }
            match (step.run)() {
                Ok(()) => {
                    AppLogger::info(LOG_TARGET, &format!("Applied {}.", step.id));
                    manifest.applied_steps.push(step.id.to_string());
                    applied.push(step.id.to_string());
                    manifest.data_format_version = step.to;
                }
                Err(e) => {
                    AppLogger::error(LOG_TARGET, &format!("{} failed: {}", step.id, e));
                    let outcome = MigrationOutcome {
                        ok: false,
                        error: Some(format!("{}: {}", step.id, e)),
                        from_version: from,
                        to_version: manifest.data_format_version,
                        applied_steps: applied,
                        safety_snapshot: snapshot.clone(),
                    };
                    let _ = Self::write_manifest(&manifest);
                    return outcome;
                }
            }
        }
        manifest.data_format_version = CURRENT_DATA_FORMAT;
        manifest.app_version = env!("CARGO_PKG_VERSION").to_string();
        manifest.migrated_at = Some(chrono::Utc::now().timestamp());
        if let Err(e) = Self::write_manifest(&manifest) {
            AppLogger::error(LOG_TARGET, &format!("Could not write manifest: {}", e));
        }
        MigrationOutcome {
            ok: true,
            error: None,
            from_version: from,
            to_version: CURRENT_DATA_FORMAT,
            applied_steps: applied,
            safety_snapshot: snapshot,
        }
    }
    pub fn migrate_restored_legacy(
        restored_settings: Option<&Path>,
    ) -> Result<(Vec<String>, Vec<String>), String> {
        let steps: [(&str, u32, u32, StepFn); 2] = [
            ("001-annotate-soul-memory", 1, 2, migrate_soul_memory_defaults),
            ("002-stamp-character-shards", 2, 3, migrate_character_shards),
        ];
        let mut manifest = Self::read_manifest();
        let mut applied: Vec<String> = Vec::new();
        let mut notes: Vec<String> = Vec::new();
        for (id, from, to, run) in steps {
            if manifest.applied_steps.iter().any(|s| s == id) {
                continue;
            }
            if manifest.data_format_version > from {
                match run() {
                    Ok(()) => {
                        AppLogger::info(
                            LOG_TARGET,
                            &format!("Post-restore: {} re-applied over newer manifest.", id),
                        );
                    }
                    Err(e) => {
                        notes.push(format!("{} skipped: {}", id, e));
                        AppLogger::error(
                            LOG_TARGET,
                            &format!("Post-restore {} failed: {}", id, e),
                        );
                    }
                }
                continue;
            }
            match run() {
                Ok(()) => {
                    AppLogger::info(LOG_TARGET, &format!("Post-restore: applied {}.", id));
                    manifest.applied_steps.push(id.to_string());
                    applied.push(id.to_string());
                    manifest.data_format_version = to;
                }
                Err(e) => {
                    notes.push(format!("{} failed, will retry on next startup: {}", id, e));
                    AppLogger::error(
                        LOG_TARGET,
                        &format!("Post-restore {} failed: {}", id, e),
                    );
                    break;
                }
            }
        }
        if let Some(path) = restored_settings {
            migrate_settings_file(path).map_err(|error| format!("{SETTINGS_STEP}: {error}"))?;
            applied.push(SETTINGS_STEP.to_string());
            if !manifest.applied_steps.iter().any(|id| id == SETTINGS_STEP) {
                manifest.applied_steps.push(SETTINGS_STEP.to_string());
            }
            if manifest.data_format_version == 3 {
                manifest.data_format_version = 4;
            }
        }
        if applied.is_empty() && notes.is_empty() {
            notes.push("data already at the current format, nothing to convert".to_string());
        }
        manifest.app_version = env!("CARGO_PKG_VERSION").to_string();
        manifest.migrated_at = Some(chrono::Utc::now().timestamp());
        if let Err(e) = Self::write_manifest(&manifest) {
            notes.push(format!("manifest stamp failed: {}", e));
        }
        Ok((applied, notes))
    }
    fn safety_snapshot(reason: &str) -> Option<String> {
        let groups: Vec<String> = crate::services::backup::BACKUP_GROUPS
            .iter()
            .filter(|g| g.always_in_safety)
            .map(|g| g.key.to_string())
            .collect();
        if groups.is_empty() {
            return None;
        }
        let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
        let filename = format!("auto-{}-{}.sowpack", reason, stamp);
        match BackupService::create_backup(&filename, &groups) {
            Ok(path) => {
                AppLogger::info(LOG_TARGET, &format!("Safety snapshot at {}.", path));
                let _ = BackupService::enforce_rotation(
                    &PathResolver::resolve_write("Backups/snapshots"),
                    crate::services::backup::SAFETY_ROTATION_KEEP,
                );
                Some(path)
            }
            Err(e) => {
                AppLogger::error(
                    LOG_TARGET,
                    &format!("Safety snapshot failed ({}); migrating anyway.", e),
                );
                None
            }
        }
    }
    pub fn automatic_snapshots() -> Vec<(String, String)> {
        let mut out: BTreeMap<String, String> = BTreeMap::new();
        for item in BackupService::list_snapshots() {
            if item.filename.starts_with("auto-pre-migration-") {
                out.insert(item.filename.clone(), item.created_at.clone());
            }
        }
        let mut v: Vec<(String, String)> = out.into_iter().collect();
        v.sort_by(|a, b| b.1.cmp(&a.1));
        v
    }
}
fn migrate_soul_memory_defaults() -> Result<(), String> {
    use crate::models::{SoulMemoryCharState, SoulMemoryUserState};
    let root = PathResolver::resolve_write("app/data/soul_memory");
    if !root.is_dir() {
        return Ok(());
    }
    let mut touched = 0usize;
    let mut failures: Vec<String> = Vec::new();
    for entry in walk(&root) {
        let name = entry.file_name().and_then(|n| n.to_str()).unwrap_or("");
        let text = match std::fs::read_to_string(&entry) {
            Ok(t) => t,
            Err(_) => continue,
        };
        if text.is_empty() {
            continue;
        }
        if name == "char_state.json" {
            match serde_json::from_str::<SoulMemoryCharState>(&text) {
                Ok(state) if state.schema_version < 2 => {
                    let mut state = state;
                    state.schema_version = 2;
                    write_json(&entry, &state)?;
                    touched += 1;
                }
                Ok(_) => {}
                Err(_) => failures.push(entry.display().to_string()),
            }
        } else if name == "user_state.json" {
            match serde_json::from_str::<SoulMemoryUserState>(&text) {
                Ok(state) if state.schema_version < 2 => {
                    let mut state = state;
                    state.schema_version = 2;
                    write_json(&entry, &state)?;
                    touched += 1;
                }
                Ok(_) => {}
                Err(_) => failures.push(entry.display().to_string()),
            }
        }
    }
    if !failures.is_empty() {
        AppLogger::warn(
            LOG_TARGET,
            &format!(
                "{} Soul Memory file(s) left untouched (unparseable): {}",
                failures.len(),
                failures.iter().take(3).cloned().collect::<Vec<_>>().join(", ")
            ),
        );
    }
    AppLogger::info(LOG_TARGET, &format!("Soul Memory: {} file(s) stamped v2.", touched));
    Ok(())
}
fn migrate_character_shards() -> Result<(), String> {
    use crate::models::character::{CharacterShard, SHARD_FORMAT_VERSION};
    let dir = PathResolver::resolve_write("app/configuration/characters");
    if !dir.is_dir() {
        return Ok(());
    }
    let mut touched = 0usize;
    for entry in walk(&dir) {
        if entry.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let text = match std::fs::read_to_string(&entry) {
            Ok(t) => t,
            Err(_) => continue,
        };
        if text.is_empty() {
            continue;
        }
        match serde_json::from_str::<CharacterShard>(&text) {
            Ok(shard) if shard.shard_format_version < SHARD_FORMAT_VERSION => {
                let mut shard = shard;
                shard.shard_format_version = SHARD_FORMAT_VERSION;
                write_json(&entry, &shard)?;
                touched += 1;
            }
            Ok(_) => {}
            Err(e) => {
                AppLogger::warn(
                    LOG_TARGET,
                    &format!("Shard {} left untouched: {}", entry.display(), e),
                );
            }
        }
    }
    AppLogger::info(
        LOG_TARGET,
        &format!("Character shards: {} stamped v{}.", touched, SHARD_FORMAT_VERSION),
    );
    Ok(())
}
fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    PathResolver::ensure_parent_dir(path).map_err(|e| e.to_string())?;
    StorageService::atomic_write_json(path, value).map_err(|e| e.to_string())
}
const V3_THEME_IDS: &[&str] = &[
    "obsidian",
    "nord",
    "tokyo_night",
    "oceanic",
    "rainy_night",
    "abyss",
    "synthwave",
    "cyberpunk",
    "sakura_storm",
    "dracula",
    "forest",
    "amber",
    "matrix",
    "fallout",
    "discord",
    "crimson",
    "ember",
    "starfield",
    "glados",
];
fn migrate_settings_v2() -> Result<(), String> {
    let path = PathResolver::resolve_write("app/configuration/settings.json");
    if path.exists() { migrate_settings_file(&path) } else { Ok(()) }
}
fn migrate_settings_file(path: &Path) -> Result<(), String> {
    let text = std::fs::read_to_string(path).map_err(|error| error.to_string())?;
    let mut doc: serde_json::Value = serde_json::from_str(&text)
        .map_err(|error| error.to_string())?;
    let root = doc.as_object_mut().ok_or("settings.json must contain a JSON object")?;
    let legacy = {
        let Some(ms) = root.get("main_settings").and_then(|v| v.as_object()) else {
            return Ok(());
        };
        let theme = ms
            .get("gui_theme")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                ms.get("window_theme")
                    .and_then(|v| v.get("theme_name"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
            })
            .filter(|t| V3_THEME_IDS.contains(&t.as_str()));
        let models_dir = ms
            .get("models_directory")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let mut provider_models: Vec<(String, String)> = Vec::new();
        for provider in [
            "openai",
            "mistral",
            "anthropic",
            "gemini",
            "deepseek",
            "grok",
            "qwen",
            "zai",
            "openrouter",
        ] {
            let legacy_key = format!("{}_model", provider);
            let model_at = |key: &str| ms.get(key).and_then(|v| v.as_str())
                .map(str::trim).filter(|s| !s.is_empty());
            let model = model_at(&legacy_key).or_else(|| {
                if provider == "mistral" { model_at("mistral_model_endpoint") } else { None }
            });
            if let Some(model) = model {
                provider_models.push((provider.to_string(), model.to_string()));
            }
        }
        let prompt_summary = ms
            .get("prompt_summary")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .filter(|s| !s.trim().is_empty());
        (theme, models_dir, provider_models, prompt_summary)
    };
    let (theme, models_dir, provider_models, prompt_summary) = legacy;
    if theme.is_none()
        && models_dir.is_none()
        && provider_models.is_empty()
        && prompt_summary.is_none()
    {
        return Ok(());
    }
    {
        let user_data = root
            .entry("user_data")
            .or_insert_with(|| serde_json::json!({}));
        if let Some(ud) = user_data.as_object_mut() {
            let already = ud
                .get("prompt_summary")
                .and_then(|v| v.as_str())
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            if let Some(summary) = prompt_summary.as_ref() {
                if !already {
                    ud.insert(
                        "prompt_summary".to_string(),
                        serde_json::Value::String(summary.clone()),
                    );
                }
            }
        }
        if !provider_models.is_empty() {
            let ms = root
                .entry("main_settings")
                .or_insert_with(|| serde_json::json!({}));
            if let Some(ms) = ms.as_object_mut() {
                let ext = ms
                    .entry("api_providers_ext")
                    .or_insert_with(|| serde_json::json!({}));
                if let Some(ext) = ext.as_object_mut() {
                    let models = ext.entry("models").or_insert_with(|| serde_json::json!({}));
                    if let Some(models) = models.as_object_mut() {
                        for (provider, model) in &provider_models {
                            let already = models
                                .get(provider)
                                .and_then(|v| v.as_str())
                                .map(|s| !s.trim().is_empty())
                                .unwrap_or(false);
                            if !already {
                                models.insert(
                                    provider.clone(),
                                    serde_json::Value::String(model.clone()),
                                );
                            }
                        }
                    }
                }
            }
        }
    }
    write_json(path, &doc)?;
    let mut patch: std::collections::HashMap<String, Option<String>> =
        std::collections::HashMap::new();
    if let Some(t) = theme.as_ref() {
        patch.insert("sow_window_theme".to_string(), Some(t.clone()));
    }
    if let Some(dir) = models_dir.as_ref() {
        patch.insert("sow_models_dir".to_string(), Some(dir.clone()));
    }
    if !patch.is_empty() {
        let kv_path = PathResolver::resolve_write("app/data/ui_kv.json");
        StorageService::patch_ui_kv(&kv_path, &patch)?;
    }
    AppLogger::info(
        LOG_TARGET,
        &format!(
            "Carried over from 2.5.1: theme={}, models_dir={}, provider_models={}, summary_prompt={}.",
            theme.as_deref().unwrap_or("-"),
            if models_dir.is_some() { "yes" } else { "no" },
            provider_models.len(),
            if prompt_summary.is_some() { "yes" } else { "no" },
        ),
    );
    Ok(())
}
fn walk(root: &PathBuf) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut stack = vec![root.clone()];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for entry in rd.flatten() {
            let path = entry.path();
            match entry.file_type() {
                Ok(ft) if ft.is_dir() => {
                    let skip = path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .map(|n| n == "cache" || n == "models")
                        .unwrap_or(false);
                    if !skip {
                        stack.push(path);
                    }
                }
                Ok(ft) if ft.is_file() => out.push(path),
                _ => {}
            }
        }
    }
    out
}
