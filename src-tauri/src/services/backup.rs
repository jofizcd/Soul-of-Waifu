mod legacy;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use serde::{Deserialize, Serialize};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};
use crate::models::{RestoreResult, SafetySnapshotItem, SowPackManifest};
use crate::services::path_resolver::PathResolver;
pub const SAFETY_ROTATION_KEEP: usize = 5;
const MAX_RESTORE_FILES: usize = 500_000;
const MAX_RESTORE_TOTAL_BYTES: u64 = 64 * 1024 * 1024 * 1024;
const MAX_RESTORE_FILE_BYTES: u64 = 8 * 1024 * 1024 * 1024;
const SETTINGS_REL: &str = "app/configuration/settings.json";
pub const STORED_EXTENSIONS: &[&str] = &[
    ".gguf", ".wav", ".mp3", ".ogg", ".flac", ".webp",
    ".png", ".jpg", ".jpeg", ".gif", ".zip", ".7z",
    ".rar", ".mp4", ".webm", ".ico",
];

fn rebase_stored_path(raw: &str) -> Option<String> {
    let value = raw.trim();
    if value.is_empty() || value.starts_with("{app}") {
        return None;
    }
    let slashed = value.replace('\\', "/");
    let lower = slashed.to_ascii_lowercase();
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("data:")
        || lower.starts_with("asset:")
        || lower.starts_with("blob:")
    {
        return None;
    }
    let idx = lower
        .rfind("/app/")
        .map(|i| i + 1)
        .or_else(|| lower.rfind("/assets/").map(|i| i + 1))?;
    let rest = slashed[idx..].trim_start_matches('/').to_string();
    if rest.is_empty() {
        return None;
    }
    Some(format!("{{app}}/{}", rest))
}

fn rebase_known_paths(value: &mut serde_json::Value) {    match value {
        serde_json::Value::Object(map) => {
            for (key, entry) in map.iter_mut() {
                let is_path_key = matches!(
                    key.as_str(),
                    "sowlive_model"
                        | "vrm_model_file"
                        | "expression_images_folder"
                        | "emotion_images_folder"
                        | "character_avatar"
                        | "chatWallpaper"
                        | "stageBackground"
                        | "wallpaper"
                );
                if is_path_key {
                    if let serde_json::Value::String(raw) = entry {
                        if let Some(next) = rebase_stored_path(raw) {
                            *raw = next;
                        }
                    }
                }
                rebase_known_paths(entry);
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                rebase_known_paths(item);
            }
        }
        _ => {}
    }
}

fn rebase_restored_asset_paths() {
    let characters_dir = PathResolver::resolve_write("app/configuration/characters");
    let mut files: Vec<PathBuf> = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&characters_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("json")).unwrap_or(false) {
                files.push(path);
            }
        }
    }
    for rel in [
        "app/configuration/characters.json",
        "app/data/soul_stage/scenes.json",
        "app/configuration/settings.json",
        "app/data/ui_kv.json",
    ] {
        let path = PathResolver::resolve_write(rel);
        if path.is_file() {
            files.push(path);
        }
    }
    for path in files {
        let Ok(raw) = std::fs::read_to_string(&path) else { continue };
        let Ok(mut json) = serde_json::from_str::<serde_json::Value>(&raw) else { continue };
        let before = json.clone();
        rebase_known_paths(&mut json);
        if json != before {
            if let Ok(text) = serde_json::to_vec_pretty(&json) {
                let _ = crate::services::storage::StorageService::atomic_write_bytes(&path, &text);
            }
        }
    }
}
pub struct BackupGroupConfig {
    pub key: &'static str,
    pub paths: &'static [&'static str],
    pub default_on: bool,
    pub locked: bool,
    pub always_in_safety: bool,
}
pub const BACKUP_GROUPS: &[BackupGroupConfig] = &[
    BackupGroupConfig {
        key: "characters",
        paths: &["app/configuration/characters.json", "app/configuration/characters"],
        default_on: true,
        locked: true,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "user_data",
        paths: &["app/configuration/settings.json", "app/data/ui_kv.json"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "api_keys",
        paths: &["app/configuration/api.json"],
        default_on: false,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "soul_memory",
        paths: &["app/data/soul_memory"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "soul_stage",
        paths: &["app/data/soul_stage"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "soul_lounge",
        paths: &["app/data/soul_lounge"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "avatars_cache",
        paths: &["app/cache"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "media_assets",
        paths: &["assets/backgrounds", "assets/ambient"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "chat_media",
        paths: &["app/data/generated_images", "app/data/attachments", "app/data/cache/message_images", "app/data/tts_audio"],
        default_on: true,
        locked: false,
        always_in_safety: false,
    },
    BackupGroupConfig {
        key: "character_assets",
        paths: &["assets/emotions"],
        default_on: true,
        locked: false,
        always_in_safety: false,
    },
    BackupGroupConfig {
        key: "sowlive_projects",
        paths: &["app/data/sowlive_projects"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "ai_studio",
        paths: &["app/data/ai_studio"],
        default_on: true,
        locked: false,
        always_in_safety: true,
    },
    BackupGroupConfig {
        key: "tts_voices",
        paths: &["app/voices", "app/models/tts"],
        default_on: false,
        locked: false,
        always_in_safety: false,
    },
    BackupGroupConfig {
        key: "stt_models",
        paths: &["app/models/stt"],
        default_on: false,
        locked: false,
        always_in_safety: false,
    },
];
pub const SAFETY_GROUPS: &[&str] = &[
    "characters",
    "user_data",
    "api_keys",
    "soul_memory",
    "soul_stage",
    "avatars_cache",
    "media_assets",
    "sowlive_projects",
    "ai_studio",
];
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackInspection {
    pub size_bytes: u64,
    pub manifest: SowPackManifest,
}
fn get_backups_dir() -> PathBuf {
    PathResolver::resolve_write("Backups/snapshots")
}
fn ensure_backups_dir() -> PathBuf {
    let dir = get_backups_dir();
    let _ = std::fs::create_dir_all(&dir);
    dir
}
pub struct BackupService;
impl BackupService {
    pub fn is_stored_extension(path: &Path) -> bool {
        if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
            let dotted = format!(".{}", ext.to_lowercase());
            STORED_EXTENSIONS.contains(&dotted.as_str())
        } else {
            false
        }
    }
    pub fn enforce_rotation(dir: &Path, max_keep: usize) -> Result<(), String> {
        if !dir.is_dir() {
            return Ok(());
        }
        let mut entries = Vec::new();
        if let Ok(read_dir) = std::fs::read_dir(dir) {
            for entry in read_dir.flatten() {
                let p = entry.path();
                if p.is_file() {
                    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
                    if ext == "sowpack" || ext == "zip" {
                        let mtime = entry.metadata()
                            .and_then(|m| m.modified())
                            .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                        entries.push((p, mtime));
                    }
                }
            }
        }
        entries.sort_by(|a, b| b.1.cmp(&a.1));
        if entries.len() > max_keep {
            for (old_path, _) in entries.iter().skip(max_keep) {
                let _ = std::fs::remove_file(old_path);
            }
        }
        Ok(())
    }
    pub fn create_backup(target_path: &str, groups: &[String]) -> Result<String, String> {
        let backups_dir = ensure_backups_dir();
        let target_buf = PathBuf::from(target_path);
        let final_dest = if target_buf.is_absolute() || target_buf.parent().map(|p| p != Path::new("")).unwrap_or(false) {
            PathResolver::resolve_write(target_path)
        } else {
            backups_dir.join(target_path)
        };
        PathResolver::ensure_parent_dir(&final_dest).map_err(|e| e.to_string())?;
        let mut group_set = std::collections::HashSet::new();
        for g in groups {
            group_set.insert(g.clone());
        }
        group_set.insert("characters".to_string());
        let mut contents_map = HashMap::new();
        for g in BACKUP_GROUPS {
            contents_map.insert(g.key.to_string(), group_set.contains(g.key));
        }
        let mut counts_map = HashMap::new();
        let characters_dir = PathResolver::resolve_write("app/configuration/characters");
        let char_count = if characters_dir.is_dir() {
            std::fs::read_dir(&characters_dir)
                .map(|entries| entries.flatten().filter(|e| e.path().extension().map(|x| x == "json").unwrap_or(false)).count())
                .unwrap_or(1)
        } else {
            1
        };
        counts_map.insert("characters".to_string(), char_count);
        let sowlive_projects_dir = PathResolver::resolve_write("app/data/sowlive_projects");
        let sowlive_count = if sowlive_projects_dir.is_dir() {
            std::fs::read_dir(&sowlive_projects_dir)
                .map(|entries| {
                    entries
                        .flatten()
                        .filter(|e| e.path().extension().map(|x| x == "zip").unwrap_or(false))
                        .count()
                })
                .unwrap_or(0)
        } else {
            0
        };
        counts_map.insert("sowlive_projects".to_string(), sowlive_count);
        let manifest = SowPackManifest {
            schema_version: crate::services::migration::SOWPACK_SCHEMA_VERSION,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            format: "sowpack".to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
            contents: contents_map,
            counts: counts_map,
        };
        let temp_dest = final_dest.with_extension("tmp_write");
        let file = File::create(&temp_dest).map_err(|e| e.to_string())?;
        let mut zip = ZipWriter::new(file);
        let manifest_bytes = serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?;
        let deflated_opt = SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        zip.start_file("manifest.json", deflated_opt).map_err(|e| e.to_string())?;
        zip.write_all(&manifest_bytes).map_err(|e| e.to_string())?;
        for group in BACKUP_GROUPS {
            if !group_set.contains(group.key) {
                continue;
            }
            for rel in group.paths {
                let resolved = PathResolver::resolve_write(rel);
                if !resolved.exists() {
                    continue;
                }
                if resolved.is_file() {
                    Self::add_file_to_zip(&mut zip, &resolved, rel)?;
                } else if resolved.is_dir() {
                    Self::add_dir_to_zip(&mut zip, &resolved, rel)?;
                }
            }
        }
        {
            let out = zip.finish().map_err(|e| e.to_string())?;
            out.sync_all().map_err(|e| e.to_string())?;
        }
        const RENAME_ATTEMPTS: u32 = 8;
        let mut last_err = String::new();
        let mut swapped = false;
        for attempt in 0..RENAME_ATTEMPTS {
            match std::fs::rename(&temp_dest, &final_dest) {
                Ok(_) => {
                    swapped = true;
                    break;
                }
                Err(e) => {
                    last_err = e.to_string();
                    if attempt + 1 < RENAME_ATTEMPTS {
                        std::thread::sleep(std::time::Duration::from_millis(25 * (attempt as u64 + 1)));
                    }
                }
            }
        }
        if !swapped {
            return Err(format!(
                "Backup written to {} but could not replace {} after {} attempts: {}. The previous backup is intact.",
                temp_dest.display(),
                final_dest.display(),
                RENAME_ATTEMPTS,
                last_err
            ));
        }
        let _ = Self::enforce_rotation(&backups_dir, SAFETY_ROTATION_KEEP);
        Ok(target_path.to_string())
    }
    fn add_file_to_zip<W: Write + std::io::Seek>(
        zip: &mut ZipWriter<W>,
        disk_path: &Path,
        zip_rel_path: &str,
    ) -> Result<(), String> {
        let is_stored = Self::is_stored_extension(disk_path);
        let options = if is_stored {
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored)
        } else {
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)
        };
        let clean_name = zip_rel_path.replace('\\', "/");
        let name_in_zip = format!("files/{}", clean_name.trim_start_matches('/'));
        zip.start_file(name_in_zip, options).map_err(|e| e.to_string())?;
        let mut f = File::open(disk_path).map_err(|e| e.to_string())?;
        let mut buffer = Vec::new();
        f.read_to_end(&mut buffer).map_err(|e| e.to_string())?;
        zip.write_all(&buffer).map_err(|e| e.to_string())?;
        Ok(())
    }
    fn add_dir_to_zip<W: Write + std::io::Seek>(
        zip: &mut ZipWriter<W>,
        disk_dir: &Path,
        base_rel: &str,
    ) -> Result<(), String> {
        if let Ok(entries) = std::fs::read_dir(disk_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                let fname = p.file_name().unwrap_or_default().to_string_lossy().to_string();
                if fname.starts_with('.') || (base_rel.starts_with("app/data/soul_memory/") && fname == "backups") {
                    continue;
                }
                let next_rel = format!("{}/{}", base_rel.trim_end_matches('/'), fname);
                if p.is_file() {
                    Self::add_file_to_zip(zip, &p, &next_rel)?;
                } else if p.is_dir() {
                    Self::add_dir_to_zip(zip, &p, &next_rel)?;
                }
            }
        }
        Ok(())
    }
    fn read_archive_text(
        archive: &mut ZipArchive<File>,
        name: &str,
    ) -> Option<Result<String, String>> {
        let mut f = match archive.by_name(name) {
            Ok(f) => f,
            Err(_) => return None,
        };
        let mut data = String::new();
        Some(
            f.read_to_string(&mut data)
                .map(|_| data)
                .map_err(|e| e.to_string()),
        )
    }
    pub fn restore_backup(archive_path: &str) -> Result<RestoreResult, String> {
        let resolved_path = if Path::new(archive_path).is_absolute() {
            PathBuf::from(archive_path)
        } else {
            let p1 = PathResolver::resolve(archive_path);
            if p1.exists() {
                p1
            } else {
                let p2 = get_backups_dir().join(archive_path);
                if p2.exists() {
                    p2
                } else {
                    return Err(format!("Backup archive \"{}\" not found.", archive_path));
                }
            }
        };
        if !resolved_path.exists() {
            return Err(format!("Backup archive \"{}\" not found.", archive_path));
        }
        let file = File::open(&resolved_path).map_err(|e| e.to_string())?;
        let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;
        if archive.len() > MAX_RESTORE_FILES {
            return Err(format!(
                "Refusing to restore: archive lists {} entries (limit {}).",
                archive.len(),
                MAX_RESTORE_FILES
            ));
        }
        enum PackKind {
            Manifest(SowPackManifest),
            LegacySnapshot { tag: String },
        }
        let kind: PackKind = match Self::read_archive_text(&mut archive, "manifest.json") {
            Some(Ok(manifest_data)) => {
                let manifest: SowPackManifest = serde_json::from_str(&manifest_data)
                    .map_err(|e| format!("Invalid manifest JSON: {}", e))?;
                if manifest.format != "sowpack" {
                    return Err(format!(
                        "Unsupported backup format {:?}: expected \"sowpack\".",
                        manifest.format
                    ));
                }
                PackKind::Manifest(manifest)
            }
            Some(Err(e)) => {
                return Err(format!("Invalid manifest JSON: {}", e));
            }
            None => match Self::read_archive_text(&mut archive, "_snapshot_meta.json") {
                Some(Ok(raw)) => {
                    let tag = serde_json::from_str::<serde_json::Value>(&raw)
                        .ok()
                        .and_then(|v| {
                            v.get("tag")
                                .and_then(|t| t.as_str())
                                .map(str::to_string)
                        })
                        .unwrap_or_else(|| "pre_restore".to_string());
                    PackKind::LegacySnapshot { tag }
                }
                Some(Err(e)) => {
                    return Err(format!("Invalid _snapshot_meta.json: {}", e));
                }
                None => {
                    return Err(
                        "Invalid backup: missing manifest.json (and no 2.5.1 _snapshot_meta.json)."
                            .to_string(),
                    )
                }
            },
        };
        let bare_paths = matches!(kind, PackKind::LegacySnapshot { .. });
        let legacy_pack = bare_paths || matches!(&kind, PackKind::Manifest(m)
            if (m.schema_version==1 && m.app_version.trim().is_empty()) || matches!(m.app_version.trim_start_matches('v').split('.').next(), Some("2")));
        let timestamp = chrono::Utc::now().format("%Y%m%d_%H%M%S").to_string();
        let safety_filename = format!("pre_restore_{}.zip", timestamp);
        let safety_path = ensure_backups_dir().join(&safety_filename);
        let safety_groups: Vec<String> = SAFETY_GROUPS.iter().map(|s| s.to_string()).collect();
        Self::create_backup(&safety_path.to_string_lossy(), &safety_groups).map_err(|e| {
            format!(
                "Restore aborted: the pre-restore safety snapshot could not be created ({}). Nothing was changed.",
                e
            )
        })?;
        let mut applied_count = 0usize;
        let mut relocated_count = 0usize;
        let mut total_bytes = 0u64;
        let mut failures: Vec<String> = Vec::new();
        let mut restored_settings = None;
        let mut prepared = std::collections::BTreeMap::new();
        if legacy_pack {
            let mut size=0u64;
            for i in 0..archive.len(){
                let mut entry=archive.by_index(i).map_err(|e|e.to_string())?;
                if entry.is_dir(){continue}
                let name=entry.name().replace('\\',"/");
                let path=Self::sanitize_zip_rel(name.strip_prefix("files/").unwrap_or(&name))?;
                if !legacy::core(&path){continue}
                size=size.saturating_add(entry.size());
                if size>1024*1024*1024{return Err("Legacy JSON exceeds 1 GiB".into())}
                let mut bytes=Vec::new();
                entry.read_to_end(&mut bytes).map_err(|e|e.to_string())?;
                let data=serde_json::from_slice(bytes.strip_prefix(&[239,187,191]).unwrap_or(&bytes)).map_err(|e|format!("{path}: {e}"))?;
                if prepared.insert(path,data).is_some(){return Err("Duplicate legacy JSON entry".into())}
            }
            legacy::prepare(&mut prepared)?;
        }
        for i in 0..archive.len() {
            let mut zf = match archive.by_index(i) {
                Ok(zf) => zf,
                Err(e) => {
                    failures.push(format!("entry #{} unreadable: {}", i, e));
                    continue;
                }
            };
            let zname = zf.name().replace('\\',"/");
            if zname.ends_with('/') {
                continue;
            }
            if bare_paths {
                if zname == "_snapshot_meta.json" {
                    continue;
                }
            } else if zname == "manifest.json" {
                continue;
            }
            let rel0: &str = if bare_paths {
                &zname
            } else {
                match zname.strip_prefix("files/") {
                    Some(r) => r,
                    None => continue,
                }
            };
            if rel0.is_empty() {
                continue;
            }
            let rel = match Self::sanitize_zip_rel(rel0) {
                Ok(r) => r,
                Err(e) => {
                    failures.push(format!("{}: {}", rel0, e));
                    continue;
                }
            };
            let target_rel = match Self::relocate_legacy_path(&rel) {
                Some(t) => {
                    if t != rel {
                        relocated_count += 1;
                    }
                    t
                }
                None => continue,
            };
            if PathBuf::from(&target_rel).is_absolute() {
                failures.push(format!("{}: resolved outside the data root", rel0));
                continue;
            }
            if legacy_pack && (legacy::core(&target_rel) || target_rel=="app/data/ui_kv.json"){continue}
            let entry_size = zf.size();
            if entry_size > MAX_RESTORE_FILE_BYTES {
                failures.push(format!(
                    "{}: file too large ({} bytes, limit {})",
                    rel0, entry_size, MAX_RESTORE_FILE_BYTES
                ));
                continue;
            }
            total_bytes = total_bytes.saturating_add(entry_size);
            if total_bytes > MAX_RESTORE_TOTAL_BYTES {
                failures.push(format!(
                    "archive too large (over {} bytes total)",
                    MAX_RESTORE_TOTAL_BYTES
                ));
                break;
            }
            let dest = PathResolver::resolve_write(&target_rel);
            if let Err(e) = PathResolver::ensure_parent_dir(&dest) {
                failures.push(format!("{}: {}", target_rel, e));
                continue;
            }
            let mut buffer = Vec::new();
            if let Err(e) = zf.read_to_end(&mut buffer) {
                failures.push(format!("{}: {}", target_rel, e));
                continue;
            }
            match crate::services::storage::StorageService::atomic_write_bytes(&dest, &buffer) {
                Ok(()) => {
                    applied_count += 1;
                    if legacy_pack && target_rel.eq_ignore_ascii_case(SETTINGS_REL) {
                        restored_settings = Some(dest);
                    }
                }
                Err(e) => failures.push(format!("{}: {}", target_rel, e)),
            }
        }
        if !failures.is_empty() {
            return Err(format!(
                "Restore incomplete: {} of the selected files could not be written ({}). A safety snapshot was kept at {} and the files that did apply are on disk. First failures: {}",
                failures.len(),
                failures.len(),
                safety_path.display(),
                failures
                    .iter()
                    .take(5)
                    .cloned()
                    .collect::<Vec<_>>()
                    .join("; ")
            ));
        }
        let mut prepared:Vec<_>=prepared.into_iter().collect();
        prepared.sort_by_key(|(rel,_)|rel=="app/configuration/characters.json");
        for (rel,json) in prepared {
            let dest=PathResolver::resolve_write(&rel);
            PathResolver::ensure_parent_dir(&dest).map_err(|e|e.to_string())?;
            crate::services::storage::StorageService::atomic_write_bytes(&dest,&serde_json::to_vec_pretty(&json).map_err(|e|e.to_string())?)?;
            if rel==SETTINGS_REL {restored_settings=Some(dest);}
            applied_count+=1;
        }
        rebase_restored_asset_paths();
        let (migrated_steps, migration_notes) = if legacy_pack {
            crate::services::migration::MigrationRunner::migrate_restored_legacy(
                restored_settings.as_deref(),
            )
            .map_err(|error| {
                format!(
                    "Backup files were restored, but settings conversion failed: {}. A safety snapshot was kept at {}.",
                    error,
                    safety_path.display(),
                )
            })?
        } else {
            (Vec::new(), Vec::new())
        };
        let (schema_version, app_version) = match kind {
            PackKind::Manifest(m) => (m.schema_version, m.app_version),
            PackKind::LegacySnapshot { tag } => (1, format!("2.5.1 legacy snapshot ({})", tag)),
        };
        Ok(RestoreResult {
            applied: applied_count,
            relocated: relocated_count,
            safety_snapshot: safety_filename,
            schema_version,
            app_version,
            migrated_steps,
            migration_notes,
            restart_recommended: true,
        })
    }
    fn sanitize_zip_rel(raw: &str) -> Result<String, String> {
        let rel = raw.replace('\\', "/");
        let rel = rel.trim_start_matches('/');
        if rel.is_empty() {
            return Err("empty archive path".to_string());
        }
        if rel.contains(':') {
            return Err(format!("rejected absolute/stream path: {}", raw));
        }
        if rel == "~" || rel.starts_with("~/") {
            return Err(format!("rejected home-relative path: {}", raw));
        }
        let mut parts: Vec<&str> = Vec::new();
        for comp in rel.split('/') {
            if comp.is_empty() || comp == "." {
                continue;
            }
            if comp == ".." {
                return Err(format!("rejected parent-escape path: {}", raw));
            }
            parts.push(comp);
        }
        if parts.is_empty() {
            return Err("empty archive path".to_string());
        }
        Ok(parts.join("/"))
    }
    fn relocate_legacy_path(rel: &str) -> Option<String> {
        const SOUL_PREFIX: &str = ".soul/";
        const STAGE_PREFIX: &str = ".soul_stage/";
        if let Some(rest) = rel.strip_prefix(SOUL_PREFIX) {
            if rest.is_empty() {
                return None;
            }
            if rest == "configuration/discord_bot.json" {
                return Some("app/configuration/discord_bot.json".to_string());
            }
            return Some(format!("app/data/soul_memory/{}", rest));
        }
        if let Some(rest) = rel.strip_prefix(STAGE_PREFIX) {
            if rest == "scenes.json" {
                return Some("app/data/soul_stage/scenes.json".to_string());
            }
            if let Some(npc) = rest.strip_prefix("npc_memory/") {
                if npc.is_empty() {
                    return None;
                }
                return Some(format!("app/data/soul_stage/npc_memory/{}", npc));
            }
            return None;
        }
        Some(rel.to_string())
    }
    pub fn inspect_pack(archive_path: &str) -> Result<PackInspection, String> {
        let resolved = if Path::new(archive_path).is_absolute() {
            PathBuf::from(archive_path)
        } else {
            let p1 = PathResolver::resolve(archive_path);
            if p1.exists() {
                p1
            } else {
                let p2 = get_backups_dir().join(archive_path);
                if p2.exists() {
                    p2
                } else {
                    p1
                }
            }
        };
        let size_bytes = std::fs::metadata(&resolved).map(|m| m.len()).unwrap_or(0);
        let file = File::open(&resolved).map_err(|e| e.to_string())?;
        let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;
        match Self::read_archive_text(&mut archive, "manifest.json") {
            Some(Ok(manifest_data)) => {
                let manifest: SowPackManifest = serde_json::from_str(&manifest_data)
                    .map_err(|e| format!("Invalid manifest JSON: {}", e))?;
                Ok(PackInspection { size_bytes, manifest })
            }
            Some(Err(e)) => Err(format!("Invalid manifest JSON: {}", e)),
            None => match Self::read_archive_text(&mut archive, "_snapshot_meta.json") {
                Some(Ok(raw)) => {
                    let meta = serde_json::from_str::<serde_json::Value>(&raw).ok();
                    let tag = meta
                        .as_ref()
                        .and_then(|v| v.get("tag"))
                        .and_then(|t| t.as_str())
                        .unwrap_or("pre_restore");
                    let created = meta
                        .as_ref()
                        .and_then(|v| v.get("created_at"))
                        .and_then(|t| t.as_str())
                        .unwrap_or("")
                        .to_string();
                    Ok(PackInspection {
                        size_bytes,
                        manifest: SowPackManifest {
                            schema_version: 1,
                            app_version: format!("2.5.1 legacy snapshot ({})", tag),
                            format: "sowpack".to_string(),
                            created_at: created,
                            contents: HashMap::new(),
                            counts: HashMap::new(),
                        },
                    })
                }
                Some(Err(e)) => Err(format!("Invalid _snapshot_meta.json: {}", e)),
                None => Err(
                    "Invalid backup: missing manifest.json (and no 2.5.1 _snapshot_meta.json)."
                        .to_string(),
                ),
            },
        }
    }
    fn count_pack_files(path: &Path) -> usize {
        let file = match File::open(path) {
            Ok(f) => f,
            Err(_) => return 0,
        };
        let mut archive = match ZipArchive::new(file) {
            Ok(a) => a,
            Err(_) => return 0,
        };
        let mut files_prefixed = 0usize;
        let mut total = 0usize;
        for i in 0..archive.len() {
            let entry = match archive.by_index(i) {
                Ok(zf) => zf.name().to_string(),
                Err(_) => continue,
            };
            if entry.ends_with('/') || entry == "manifest.json" {
                continue;
            }
            total += 1;
            if entry.starts_with("files/") {
                files_prefixed += 1;
            }
        }
        if files_prefixed > 0 {
            files_prefixed
        } else {
            total
        }
    }
    pub fn list_snapshots() -> Vec<SafetySnapshotItem> {
        let dir = get_backups_dir();
        let mut list = Vec::new();
        let mut seen = std::collections::HashSet::new();
        let dirs_to_scan = vec![dir, PathResolver::resolve_write("Backups")];
        for d in dirs_to_scan {
            if let Ok(entries) = std::fs::read_dir(&d) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_file() {
                        let fname = p.file_name().unwrap_or_default().to_string_lossy().to_string();
                        let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
                        if ext == "sowpack" || ext == "zip" {
                            let canon = p.canonicalize().unwrap_or_else(|_| p.clone());
                            if seen.insert(canon) {
                                let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
                                let created_at = entry.metadata()
                                    .and_then(|m| m.created().or_else(|_| m.modified()))
                                    .map(|t| chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339())
                                    .unwrap_or_default();
                                list.push(SafetySnapshotItem {
                                    id: fname.clone(),
                                    filename: fname,
                                    path: p.to_string_lossy().replace('\\', "/"),
                                    created_at,
                                    size_bytes,
                                    files_count: Self::count_pack_files(&p),
                                });
                            }
                        }
                    }
                }
            }
        }
        list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        list
    }
    pub fn delete_snapshot(path_or_filename: &str) -> Result<(), String> {
        let p = std::path::PathBuf::from(path_or_filename);
        let candidates = if p.is_absolute() {
            vec![p]
        } else {
            vec![
                get_backups_dir().join(path_or_filename),
                PathResolver::resolve_write("Backups").join(path_or_filename),
                PathResolver::resolve_write(path_or_filename),
            ]
        };
        for cand in candidates {
            if cand.is_file() {
                std::fs::remove_file(&cand)
                    .map_err(|e| format!("Failed to delete snapshot: {}", e))?;
                return Ok(());
            }
        }
        Err(format!("Snapshot file \"{}\" not found on disk", path_or_filename))
    }
}
