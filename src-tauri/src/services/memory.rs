use chrono::{Local, Utc};
use regex::Regex;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use crate::models::{
    MemoryBatchProgress, MemoryBecomingItem, MemoryEpisodeMeta, MemoryFactItem, MemoryPromiseItem, MemorySaveResult, MemorySearchResult, MemoryTopicItem,
    PrepareMemoryUpdateResponse, SoulMemoryCharState, SoulMemoryDeltaMessage,
    SoulMemoryResponse, SoulMemoryUserState,
};
use crate::services::app_logger::AppLogger;
use crate::services::path_resolver::PathResolver;
use crate::services::StorageService;
const LOG_TARGET: &str = "memory";
pub const MIN_INDEX_CHARS: usize = 100;
pub const MIN_USER_CHARS: usize = 50;
pub const MAX_BACKUP_COUNT: usize = 5;
#[deprecated(note = "short-circuit removed — always score via E5 + floor/margin/top-k")]
pub const RAG_THRESHOLD: usize = 4;
pub const COSINE_SIMILARITY_THRESHOLD: f64 = 0.42;
pub const MEMORY_MD_BUDGET_CHARS: usize = 6000;
pub const USER_MD_BUDGET_CHARS: usize = 3000;
pub const TOPIC_HIT_BUDGET_CHARS: usize = 1200;
pub const DIARY_HIT_BUDGET_CHARS: usize = 1500;
pub const MEM_MSG_OVERLAP: usize = 2;
pub const MEM_MAX_DELTA_MSGS: usize = 14;
pub const MEM_MAX_MSG_CHARS: usize = 2000;
pub const MEM_SEED_TAIL_MSGS: usize = 20;
pub const MEM_SEED_BACKLOG_THRESHOLD: usize = 60;
const RETRIEVAL_W_RELEVANCE: f64 = 1.0;
const RETRIEVAL_W_RECENCY: f64 = 0.30;
const RETRIEVAL_W_IMPORTANCE: f64 = 0.30;
const DEFAULT_TOPIC_IMPORTANCE: f64 = 0.5;
const RETRIEVAL_RECENCY_HALFLIFE_DAYS: f64 = 7.0;
type TopicCandidate = (String, String, String, String, chrono::DateTime<Utc>, Option<f64>);
pub struct MemoryService;
impl MemoryService {
    pub fn sanitize_name(name: &str) -> String {
        PathResolver::sanitize_file_component(name)
    }
    pub fn sanitize_topic_filename(name: &str) -> String {
        let re = Regex::new(r"[^A-Za-z0-9 _-]").unwrap();
        let safe = re.replace_all(name, "_").trim().to_string();
        if safe.is_empty() {
            return String::new();
        }
        let stem = safe.trim_end_matches(".md").trim();
        if stem.is_empty() {
            return String::new();
        }
        if stem.chars().all(|c| c == '_' || c == '-' || c == '.' || c == ' ') {
            return String::new();
        }
        if safe.replace(['_', '-', ' ', '.'], "").is_empty() {
            return String::new();
        }
        safe
    }
    pub fn memory_dir_stem(char_name: &str) -> String {
        PathResolver::unique_stem(char_name)
    }
    pub fn resolve_char_core_memory_dir(char_name: &str) -> PathBuf {
        let safe_char = Self::memory_dir_stem(char_name);
        PathResolver::resolve_write(&format!("app/data/soul_memory/{}/memory", safe_char))
    }
    pub fn resolve_memory_dir(char_name: &str, chat_id: Option<&str>) -> PathBuf {
        let safe_char = Self::memory_dir_stem(char_name);
        let actual_chat_id = if let Some(cid) = chat_id {
            if !cid.is_empty() {
                cid.to_string()
            } else {
                Self::get_default_chat_id(char_name)
            }
        } else {
            Self::get_default_chat_id(char_name)
        };
        let safe_chat = Self::sanitize_name(&actual_chat_id);
        PathResolver::resolve_write(&format!("app/data/soul_memory/{}/chats/{}/memory", safe_char, safe_chat))
    }
    pub fn core_memory_dir(char_name: &str, chat_dir: &Path) -> PathBuf {
        let local = chat_dir.join("core");
        if local.is_dir() {
            local
        } else {
            Self::resolve_char_core_memory_dir(char_name)
        }
    }
    fn get_default_chat_id(char_name: &str) -> String {
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            if !shard.current_chat.trim().is_empty() {
                return shard.current_chat;
            }
        }
        let safe_char = Self::memory_dir_stem(char_name);
        let chats_dir = PathResolver::resolve_write(&format!("app/data/soul_memory/{}/chats", safe_char));
        if chats_dir.is_dir() {
            if chats_dir.join("default").is_dir() {
                return "default".to_string();
            }
            if let Ok(entries) = std::fs::read_dir(&chats_dir) {
                for entry in entries.flatten() {
                    if entry.path().is_dir() {
                        if let Some(name) = entry.file_name().to_str() {
                            return name.to_string();
                        }
                    }
                }
            }
        }
        "default".to_string()
    }
    pub fn resolve_user_name(char_name: &str) -> String {
        let settings = match StorageService::get_settings() {
            Ok(settings) => settings,
            Err(_) => return "User".to_string(),
        };
        let personas = &settings.user_data.personas;
        if personas.is_empty() {
            return "User".to_string();
        }
        let shard = StorageService::get_character_shard(char_name).ok();
        let mut candidates: Vec<&str> = Vec::new();
        if let Some(sel) = shard.as_ref().and_then(|s| s.selected_persona.as_deref()) {
            candidates.push(sel);
        }
        candidates.push(settings.user_data.default_persona.as_str());
        for raw in candidates {
            let key = raw.trim();
            if key.is_empty() || key.eq_ignore_ascii_case("none") || key.eq_ignore_ascii_case("default") {
                continue;
            }
            if let Some(persona) = personas.get(key) {
                let name = persona.display_name();
                if !name.is_empty() {
                    return name.to_string();
                }
            }
            if let Some((_, persona)) = personas
                .iter()
                .find(|(_, p)| p.display_name() == key || p.name == key)
            {
                let name = persona.display_name();
                if !name.is_empty() {
                    return name.to_string();
                }
            }
        }
        personas
            .values()
            .find_map(|p| {
                let name = p.display_name();
                if name.is_empty() { None } else { Some(name.to_string()) }
            })
            .unwrap_or_else(|| "User".to_string())
    }
    fn parse_json_state<T>(path: &Path, content: &str, fresh: impl FnOnce() -> T) -> T
    where
        T: serde::de::DeserializeOwned,
    {
        match serde_json::from_str(content) {
            Ok(v) => v,
            Err(_) => {
                let stamp = Local::now().format("%Y%m%d_%H%M%S").to_string();
                let quarantine = path.with_extension(format!("corrupt-{}", stamp));
                let _ = std::fs::rename(path, &quarantine);
                fresh()
            }
        }
    }
    pub fn ensure_memory_initialized(dir: &Path, char_name: &str, user_name: &str) -> Result<(), String> {
        let core_dir = Self::core_memory_dir(char_name, dir);
        PathResolver::ensure_parent_dir(&core_dir.join("MEMORY.json")).map_err(|e| e.to_string())?;
        let _ = std::fs::create_dir_all(&core_dir);
        let _ = std::fs::create_dir_all(core_dir.join("backups"));
        let topics_dir = dir.join("topics");
        let backups_dir = dir.join("backups");
        let _ = std::fs::create_dir_all(&topics_dir);
        let _ = std::fs::create_dir_all(&backups_dir);
        let global_mem_json = core_dir.join("MEMORY.json");
        let global_mem_md = core_dir.join("MEMORY.md");
        let global_user_json = core_dir.join("USER.json");
        let global_user_md = core_dir.join("USER.md");
        if !global_mem_json.exists() {
            let state = SoulMemoryCharState::new(char_name);
            StorageService::atomic_write_json(&global_mem_json, &state)?;
        }
        if !global_mem_md.exists() {
            let state: SoulMemoryCharState = if global_mem_json.exists() {
                let c = std::fs::read_to_string(&global_mem_json).map_err(|e| e.to_string())?;
                Self::parse_json_state(&global_mem_json, &c, || SoulMemoryCharState::new(char_name))
            } else {
                SoulMemoryCharState::new(char_name)
            };
            let md = Self::render_char_markdown(&state);
            let _ = std::fs::write(&global_mem_md, md);
        }
        if !global_user_json.exists() {
            let state = SoulMemoryUserState::new(user_name);
            StorageService::atomic_write_json(&global_user_json, &state)?;
        }
        if !global_user_md.exists() {
            let state: SoulMemoryUserState = if global_user_json.exists() {
                let c = std::fs::read_to_string(&global_user_json).map_err(|e| e.to_string())?;
                Self::parse_json_state(&global_user_json, &c, || SoulMemoryUserState::new(user_name))
            } else {
                SoulMemoryUserState::new(user_name)
            };
            let md = Self::render_user_markdown(&state);
            let _ = std::fs::write(&global_user_md, md);
        }
        Self::migrate_core_files_if_needed(&core_dir, char_name, user_name);
        Ok(())
    }
    fn backup_core_file(core_dir: &Path, target: &Path, prefix: &str) {
        let backups = core_dir.join("backups");
        let _ = std::fs::create_dir_all(&backups);
        let ts = Local::now().format("%Y%m%d_%H%M%S").to_string();
        let name = format!("RESHAPE_{}_{}.md", prefix, ts);
        let _ = std::fs::copy(target, backups.join(name));
    }
    fn has_heading(md: &str, heading: &str) -> bool {
        md.lines().any(|l| {
            let t = l.trim();
            t.starts_with("##") && !t.starts_with("###") && {
                let title = t.trim_start_matches('#').trim();
                title == heading || title.starts_with(&format!("{} ", heading)) || title.starts_with(&format!("{}(", heading))
            }
        })
    }
    fn migrate_core_files_if_needed(core_dir: &Path, char_name: &str, user_name: &str) {
        let mem_md = core_dir.join("MEMORY.md");
        let user_md = core_dir.join("USER.md");
        let mut migrated: Vec<&str> = Vec::new();
        if mem_md.exists() {
            let raw = std::fs::read_to_string(&mem_md).unwrap_or_default();
            if !Self::has_heading(&raw, "STATE") {
                let mut state = Self::parse_char_markdown(&raw, char_name);
                if state.internal_state.emotional_decay_counter > 0 {
                    state.mood.energy = (state.mood.energy
                        - 0.2 * state.internal_state.emotional_decay_counter as f32)
                        .clamp(-1.0, 1.0);
                    state.internal_state.emotional_decay_counter = 0;
                }
                state.schema_version = 3;
                Self::backup_core_file(core_dir, &mem_md, "pre-reshape_MEMORY");
                let _ = std::fs::write(&mem_md, Self::render_char_markdown(&state));
                let _ = StorageService::atomic_write_json(&core_dir.join("MEMORY.json"), &state);
                AppLogger::info(
                    LOG_TARGET,
                    "Soul Memory MEMORY.md reshaped to v3 (backup: pre-reshape_MEMORY).",
                );
                migrated.push("MEMORY.md");
            }
        }
        if user_md.exists() {
            let raw = std::fs::read_to_string(&user_md).unwrap_or_default();
            if !Self::has_heading(&raw, "ATTITUDE") {
                let mut state = Self::parse_user_markdown(&raw, user_name);
                state.schema_version = 3;
                Self::backup_core_file(core_dir, &user_md, "pre-reshape_USER");
                let _ = std::fs::write(&user_md, Self::render_user_markdown(&state));
                let _ = StorageService::atomic_write_json(&core_dir.join("USER.json"), &state);
                AppLogger::info(
                    LOG_TARGET,
                    "Soul Memory USER.md reshaped to v3 (backup: pre-reshape_USER).",
                );
                migrated.push("USER.md");
            }
        }
        let _ = migrated;
    }
    pub fn get_memory(char_name: &str, chat_id: Option<&str>) -> Result<SoulMemoryResponse, String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let core_dir = Self::core_memory_dir(char_name, &dir);
        let user_name = Self::resolve_user_name(char_name);
        Self::ensure_memory_initialized(&dir, char_name, &user_name)?;
        let mem_json_path = core_dir.join("MEMORY.json");
        let mem_md_path = core_dir.join("MEMORY.md");
        let user_json_path = core_dir.join("USER.json");
        let user_md_path = core_dir.join("USER.md");
        let logs_path = dir.join("agent_logs.txt");
        let prompt_path = dir.join("last_prompt.txt");
        let char_state: SoulMemoryCharState = if mem_json_path.exists() {
            let c = std::fs::read_to_string(&mem_json_path).map_err(|e| e.to_string())?;
            Self::parse_json_state(&mem_json_path, &c, || SoulMemoryCharState::new(char_name))
        } else {
            SoulMemoryCharState::new(char_name)
        };
        let user_state: SoulMemoryUserState = if user_json_path.exists() {
            let c = std::fs::read_to_string(&user_json_path).map_err(|e| e.to_string())?;
            Self::parse_json_state(&user_json_path, &c, || SoulMemoryUserState::new(&user_name))
        } else {
            SoulMemoryUserState::new(&user_name)
        };
        let memory_md = if mem_md_path.exists() {
            std::fs::read_to_string(&mem_md_path).unwrap_or_else(|_| Self::render_char_markdown(&char_state))
        } else {
            Self::render_char_markdown(&char_state)
        };
        let user_md = if user_md_path.exists() {
            std::fs::read_to_string(&user_md_path).unwrap_or_else(|_| Self::render_user_markdown(&user_state))
        } else {
            Self::render_user_markdown(&user_state)
        };
        let agent_logs = if logs_path.exists() {
            std::fs::read_to_string(&logs_path).unwrap_or_default()
        } else {
            String::new()
        };
        let last_prompt = if prompt_path.exists() {
            std::fs::read_to_string(&prompt_path).unwrap_or_default()
        } else {
            String::new()
        };
        let mut topics = Vec::new();
        let topics_dir = dir.join("topics");
        if topics_dir.is_dir() {
            if let Ok(entries) = std::fs::read_dir(&topics_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("md") {
                        let file_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                        let stem = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let raw_content = std::fs::read_to_string(&path).unwrap_or_default();
                        let (importance, content) = Self::split_topic_importance(&raw_content);
                        let modified_at = if let Ok(meta) = entry.metadata() {
                            if let Ok(mtime) = meta.modified() {
                                let dt: chrono::DateTime<Utc> = mtime.into();
                                dt.format("%Y-%m-%d %H:%M:%S").to_string()
                            } else {
                                String::new()
                            }
                        } else {
                            String::new()
                        };
                        let is_diary = file_name.to_lowercase().starts_with("diary_");
                        topics.push(MemoryTopicItem {
                            name: stem,
                            file_name,
                            content,
                            modified_at,
                            is_diary,
                            importance,
                        });
                    }
                }
            }
        }
        topics.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(SoulMemoryResponse {
            memory_md,
            user_md,
            char_state,
            user_state,
            topics,
            agent_logs,
            last_prompt,
        })
    }
    pub fn save_memory_file(
        char_name: &str,
        chat_id: Option<&str>,
        file_type: &str,
        content: &str,
    ) -> Result<MemorySaveResult, String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let core_dir = Self::core_memory_dir(char_name, &dir);
        let user_name = Self::resolve_user_name(char_name);
        Self::ensure_memory_initialized(&dir, char_name, &user_name)?;
        let (target_file, prefix, min_chars, is_core) = match file_type {
            "memory" => (core_dir.join("MEMORY.md"), "MEMORY", MIN_INDEX_CHARS, true),
            "user" => (core_dir.join("USER.md"), "USER", MIN_USER_CHARS, true),
            ft if ft.starts_with("topic:") => {
                let topic_name = ft.trim_start_matches("topic:").trim();
                if topic_name.is_empty() {
                    return Err("Invalid topic name".to_string());
                }
                let stem_check = topic_name.trim_end_matches(".md").trim();
                if stem_check.is_empty()
                    || stem_check
                        .chars()
                        .all(|c| c == '_' || c == '-' || c == '.' || c == ' ')
                {
                    return Err("Invalid topic name".to_string());
                }
                let safe_topic = Self::sanitize_topic_filename(topic_name);
                if safe_topic.is_empty()
                    || safe_topic.replace(['_', '-', ' ', '.'], "").is_empty()
                {
                    return Err("Invalid topic name".to_string());
                }
                (dir.join("topics").join(format!("{}.md", safe_topic)), "TOPIC", 1, false)
            }
            other => return Err(format!("Unknown memory file type: {}", other)),
        };
        let trimmed = content.trim();
        let source_chars = trimmed.chars().count();
        if source_chars < min_chars {
            return Err(format!(
                "Content too short for {} (minimum {} characters required, received {}).",
                file_type,
                min_chars,
                source_chars
            ));
        }
        let char_budget = match file_type {
            "memory" => Some(MEMORY_MD_BUDGET_CHARS),
            "user" => Some(USER_MD_BUDGET_CHARS),
            _ => None,
        };
        let (content_to_write, overflow) = match char_budget {
            Some(budget) => Self::fit_markdown_to_budget(content, budget, prefix),
            None => (content.to_string(), Vec::new()),
        };
        let content_to_write = if file_type.starts_with("topic:") {
            Self::preserve_topic_importance(&target_file, content_to_write)
        } else {
            content_to_write
        };
        if file_type.starts_with("topic:") {
            if let Some(file_name) = target_file.file_name().and_then(|n| n.to_str()) {
                let (importance, _) = Self::split_topic_importance(&content_to_write);
                Self::refresh_episode_meta(&dir, file_name, importance);
            }
        }
        if target_file.exists() {
            let backups_dir = if is_core {
                core_dir.join("backups")
            } else {
                dir.join("backups")
            };
            let _ = std::fs::create_dir_all(&backups_dir);
            let ts = Local::now().format("%Y%m%d_%H%M%S").to_string();
            let backup_file = backups_dir.join(format!("{}_{}.md", prefix, ts));
            let _ = std::fs::copy(&target_file, &backup_file);
            if let Ok(entries) = std::fs::read_dir(&backups_dir) {
                let mut backup_list = Vec::new();
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_file() {
                        if let Ok(meta) = p.metadata() {
                            if let Ok(mtime) = meta.modified() {
                                backup_list.push((mtime, p));
                            }
                        }
                    }
                }
                backup_list.sort_by(|a, b| a.0.cmp(&b.0));
                while backup_list.len() > MAX_BACKUP_COUNT {
                    let oldest = backup_list.remove(0);
                    let _ = std::fs::remove_file(oldest.1);
                }
            }
        }
        let pid = std::process::id();
        let ts = Utc::now().timestamp_nanos_opt().unwrap_or(0);
        let tmp_file = target_file.with_extension(format!("tmp{}_{}", pid, ts));
        std::fs::write(&tmp_file, content_to_write.as_bytes()).map_err(|e| e.to_string())?;
        if let Err(_) = std::fs::rename(&tmp_file, &target_file) {
            let _ = std::fs::remove_file(&target_file);
            std::fs::rename(&tmp_file, &target_file).map_err(|e| e.to_string())?;
        }
        if file_type == "memory" {
            let parsed_state = Self::parse_char_markdown(&content_to_write, char_name);
            let json_file = core_dir.join("MEMORY.json");
            StorageService::atomic_write_json(&json_file, &parsed_state)?;
        } else if file_type == "user" {
            let parsed_state = Self::parse_user_markdown(&content_to_write, &user_name);
            let json_file = core_dir.join("USER.json");
            StorageService::atomic_write_json(&json_file, &parsed_state)?;
        }
        let logs_file = dir.join("agent_logs.txt");
        let now_str = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        if !overflow.is_empty() {
            let archived = Self::archive_overflow(&dir, prefix, &overflow);
            let log_entry = format!(
                "[{}] Compacted {} to {} chars; archived {} overflow line(s){}\n",
                now_str,
                file_type,
                content_to_write.chars().count(),
                overflow.len(),
                archived.map(|n| format!(" ({} new)", n)).unwrap_or_default()
            );
            let _ = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(&logs_file)
                .and_then(|mut f| std::io::Write::write_all(&mut f, log_entry.as_bytes()));
        }
        let log_entry = format!(
            "[{}] Updated {} ({} bytes)\n",
            now_str,
            file_type,
            content_to_write.len()
        );
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(logs_file)
            .and_then(|mut f| std::io::Write::write_all(&mut f, log_entry.as_bytes()));
        let unparsed_sections = match file_type {
            "memory" => Self::collect_unknown_sections(
                &content_to_write,
                &[
                    "CORE",
                    "CORE IDENTITY",
                    "STATE",
                    "INTERNAL STATE",
                    "DRIVE",
                    "COGNITIVE DRIVE",
                    "TENSION",
                    "UNRESOLVED COGNITIVE DISSONANCE",
                    "BECOMING",
                    "RESOLVED CONTRADICTIONS",
                ],
            ),
            "user" => Self::collect_unknown_sections(
                &content_to_write,
                &[
                    "KNOWING",
                    "USER IDENTITY",
                    "ATTITUDE",
                    "RELATIONSHIP",
                    "PROMISES",
                    "HABITS",
                    "PREFERENCES",
                    "MILESTONES",
                    "SHARED MILESTONES",
                ],
            ),
            _ => Vec::new(),
        };
        Ok(MemorySaveResult {
            file_type: file_type.to_string(),
            path: target_file.to_string_lossy().to_string(),
            source_chars,
            written_chars: content_to_write.chars().count(),
            truncated: !overflow.is_empty(),
            overflow_lines: overflow.len(),
            overflow_file: if overflow.is_empty() {
                None
            } else {
                Some(format!("_{}_overflow.md", prefix.to_lowercase()))
            },
            unparsed_sections,
            content: content_to_write,
        })
    }
    fn collect_unknown_sections(md: &str, known_prefixes: &[&str]) -> Vec<String> {
        let mut unknown = Vec::new();
        for raw_line in md.lines() {
            let line = raw_line.trim();
            if !line.starts_with("##") {
                continue;
            }
            let title = line.trim_start_matches('#').trim().to_uppercase();
            if title.is_empty() {
                continue;
            }
            let known = known_prefixes.iter().any(|p| title.starts_with(p));
            if !known && !unknown.iter().any(|t: &String| t == &title) {
                unknown.push(title);
            }
        }
        unknown
    }
    pub fn copy_memory_to_chat(
        char_name: &str,
        from_chat_id: Option<&str>,
        to_chat_id: Option<&str>,
    ) -> Result<usize, String> {
        let src = Self::resolve_memory_dir(char_name, from_chat_id);
        let dst = Self::resolve_memory_dir(char_name, to_chat_id);
        if !src.is_dir() || src == dst {
            return Ok(0);
        }
        let user_name = Self::resolve_user_name(char_name);
        let source_core = src.join("core");
        if source_core.is_dir() {
            let target_core = dst.join("core");
            std::fs::create_dir_all(&target_core).map_err(|e| e.to_string())?;
            for name in ["MEMORY.json", "MEMORY.md", "USER.json", "USER.md"] {
                let source = source_core.join(name);
                if source.is_file() {
                    std::fs::copy(source, target_core.join(name)).map_err(|e| e.to_string())?;
                }
            }
        }
        Self::ensure_memory_initialized(&dst, char_name, &user_name)?;
        let mut copied = 0usize;
        let src_topics = src.join("topics");
        if src_topics.is_dir() {
            let dst_topics = dst.join("topics");
            let _ = std::fs::create_dir_all(&dst_topics);
            if let Ok(entries) = std::fs::read_dir(&src_topics) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if !p.is_file() {
                        continue;
                    }
                    if p.extension().and_then(|s| s.to_str()) != Some("md") {
                        continue;
                    }
                    if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                        if name.starts_with('.') {
                            continue;
                        }
                        std::fs::copy(&p, dst_topics.join(name)).map_err(|e| e.to_string())?;
                        copied += 1;
                    }
                }
            }
        }
        Ok(copied)
    }
    pub fn reset_memory_for_new_chat(
        char_name: &str,
        chat_id: Option<&str>,
    ) -> Result<(), String> {
        let reset_core = chat_id.map_or(true, |cid| cid.trim().is_empty());
        if reset_core {
            let user_name = Self::resolve_user_name(char_name);
            let core_dir = Self::resolve_char_core_memory_dir(char_name);
            PathResolver::ensure_parent_dir(&core_dir.join("MEMORY.json"))
                .map_err(|e| e.to_string())?;
            let _ = std::fs::create_dir_all(&core_dir);
            let _ = std::fs::create_dir_all(core_dir.join("backups"));
            let ts = Local::now().format("%Y%m%d_%H%M%S").to_string();
            for name in ["MEMORY.json", "MEMORY.md", "USER.json", "USER.md"] {
                let p = core_dir.join(name);
                if p.is_file() {
                    let _ = std::fs::copy(
                        &p,
                        core_dir.join("backups").join(format!("RESET_{}_{}", ts, name)),
                    );
                }
            }
            let char_state = SoulMemoryCharState::new(char_name);
            StorageService::atomic_write_json(&core_dir.join("MEMORY.json"), &char_state)?;
            let _ = std::fs::write(
                core_dir.join("MEMORY.md"),
                Self::render_char_markdown(&char_state),
            );
            let user_state = SoulMemoryUserState::new(&user_name);
            StorageService::atomic_write_json(&core_dir.join("USER.json"), &user_state)?;
            let _ = std::fs::write(
                core_dir.join("USER.md"),
                Self::render_user_markdown(&user_state),
            );
        }
        if let Some(cid) = chat_id {
            if !cid.trim().is_empty() {
                let dir = Self::resolve_memory_dir(char_name, Some(cid));
                if dir.is_dir() {
                    std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
                }
                std::fs::create_dir_all(dir.join("core")).map_err(|e| e.to_string())?;
                Self::ensure_memory_initialized(&dir, char_name, &Self::resolve_user_name(char_name))?;
            }
        }
        Ok(())
    }
    pub fn delete_memory_file(
        char_name: &str,
        chat_id: Option<&str>,
        file_name: &str,
    ) -> Result<(), String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let safe_name = Path::new(file_name)
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| "Invalid file name".to_string())?;
        let topics_dir = dir.join("topics");
        let mut target = topics_dir.join(safe_name);
        if !target.exists() || !target.is_file() {
            let lower_safe = safe_name.to_lowercase();
            let mut found = false;
            if let Ok(entries) = std::fs::read_dir(&topics_dir) {
                for entry in entries.flatten() {
                    if let Some(name_str) = entry.file_name().to_str() {
                        if name_str.to_lowercase() == lower_safe {
                            target = entry.path();
                            found = true;
                            break;
                        }
                    }
                }
            }
            if !found {
                let alt_target = dir.join(safe_name);
                if alt_target.exists() && alt_target.is_file() {
                    target = alt_target;
                } else if !safe_name.ends_with(".md") {
                    let with_md = topics_dir.join(format!("{}.md", safe_name));
                    if with_md.exists() && with_md.is_file() {
                        target = with_md;
                    } else {
                        return Err(format!("File not found: {}", safe_name));
                    }
                } else {
                    return Err(format!("File not found: {}", safe_name));
                }
            }
        }
        let backups_dir = dir.join("backups");
        let _ = std::fs::create_dir_all(&backups_dir);
        let ts = Local::now().format("%Y%m%d_%H%M%S").to_string();
        let actual_file_name = target.file_name().and_then(|s| s.to_str()).unwrap_or(safe_name);
        let backup_file = backups_dir.join(format!("DELETED_{}_{}", ts, actual_file_name));
        let _ = std::fs::copy(&target, &backup_file);
        std::fs::remove_file(&target).map_err(|e| e.to_string())?;
        let logs_file = dir.join("agent_logs.txt");
        let now_str = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let log_entry = format!("[{}] Deleted topic file: {}\n", now_str, actual_file_name);
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(logs_file)
            .and_then(|mut f| std::io::Write::write_all(&mut f, log_entry.as_bytes()));
        Ok(())
    }
    pub fn create_memory_topic(
        char_name: &str,
        chat_id: Option<&str>,
        title: &str,
        content: &str,
    ) -> Result<(), String> {
        let safe_title = Self::sanitize_topic_filename(title);
        Self::save_memory_file(char_name, chat_id, &format!("topic:{}", safe_title), content)
            .map(|_| ())
    }
    pub fn clear_memory_logs(
        char_name: &str,
        chat_id: Option<&str>,
    ) -> Result<(), String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let logs_file = dir.join("agent_logs.txt");
        if logs_file.exists() {
            let _ = std::fs::write(&logs_file, "");
        }
        Ok(())
    }
    pub fn rewind_tracker_after_delete(char_name: &str, chat_id: Option<&str>) {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let tracker_file = dir.join("last_mem_update.txt");
        let Ok(raw) = std::fs::read_to_string(&tracker_file) else {
            return;
        };
        let Ok(last) = raw.trim().parse::<u64>() else {
            return;
        };
        let mut msg_count = 0u64;
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            let active_chat_id = match chat_id {
                Some(cid) if !cid.is_empty() => cid.to_string(),
                _ => shard.current_chat.clone(),
            };
            if let Some(session) = shard.chats.get(&active_chat_id) {
                msg_count = session
                    .chat_content
                    .values()
                    .filter(|m| {
                        !m.variants
                            .iter()
                            .find(|v| v.variant_id == m.current_variant_id)
                            .map(|v| v.text.trim())
                            .unwrap_or("")
                            .is_empty()
                    })
                    .count() as u64;
            }
        }
        if last > msg_count {
            let _ = std::fs::write(&tracker_file, msg_count.to_string());
        }
    }
    pub fn save_last_prompt(
        char_name: &str,
        chat_id: Option<&str>,
        prompt_text: &str,
    ) -> Result<(), String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let _ = std::fs::create_dir_all(&dir);
        let prompt_path = dir.join("last_prompt.txt");
        std::fs::write(&prompt_path, prompt_text).map_err(|e| e.to_string())?;
        Ok(())
    }
    fn episode_index_path(dir: &Path) -> PathBuf {
        dir.join("topics").join("_episodes.json")
    }
    fn read_episode_index(dir: &Path) -> HashMap<String, MemoryEpisodeMeta> {
        let path = Self::episode_index_path(dir);
        if let Ok(text) = std::fs::read_to_string(&path) {
            if let Ok(map) = serde_json::from_str::<HashMap<String, MemoryEpisodeMeta>>(&text) {
                return map;
            }
        }
        HashMap::new()
    }
    fn write_episode_index(dir: &Path, index: &HashMap<String, MemoryEpisodeMeta>) {
        let path = Self::episode_index_path(dir);
        if path.parent().map(|p| p.is_dir()).unwrap_or(false) {
            if let Ok(text) = serde_json::to_string_pretty(index) {
                let _ = std::fs::write(path, text);
            }
        }
    }
    fn touch_episode_index(dir: &Path, file_name: &str) {
        let mut index = Self::read_episode_index(dir);
        let entry = index.entry(file_name.to_string()).or_insert(MemoryEpisodeMeta {
            importance: None,
            valence: String::new(),
            status: "active".to_string(),
            superseded_by: String::new(),
            last_access: 0,
            access_count: 0,
        });
        entry.last_access = Utc::now().timestamp();
        entry.access_count = entry.access_count.saturating_add(1);
        if entry.status.trim().is_empty() {
            entry.status = "active".to_string();
        }
        Self::write_episode_index(dir, &index);
    }
    fn refresh_episode_meta(dir: &Path, file_name: &str, importance: Option<f64>) {
        let mut index = Self::read_episode_index(dir);
        let entry = index.entry(file_name.to_string()).or_insert(MemoryEpisodeMeta {
            importance: None,
            valence: String::new(),
            status: "active".to_string(),
            superseded_by: String::new(),
            last_access: 0,
            access_count: 0,
        });
        if importance.is_some() {
            entry.importance = importance;
        }
        if entry.status.trim().is_empty() {
            entry.status = "active".to_string();
        }
        Self::write_episode_index(dir, &index);
    }
    pub fn search_episodes(
        char_name: &str,
        chat_id: Option<&str>,
        query: &str,
        limit: Option<usize>,
    ) -> Result<Vec<MemorySearchResult>, String> {
        Self::search_episodes_with_prompt_len(char_name, chat_id, query, limit, 300)
    }
    pub fn search_episodes_with_prompt_len(
        char_name: &str,
        chat_id: Option<&str>,
        query: &str,
        limit: Option<usize>,
        prompt_len_hint: usize,
    ) -> Result<Vec<MemorySearchResult>, String> {
        use crate::services::{EmbeddingService, RETRIEVAL_FLOOR, RETRIEVAL_MARGIN};
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let topics_dir = dir.join("topics");
        if !topics_dir.is_dir() {
            return Ok(Vec::new());
        }
        if query.trim().is_empty() {
            return Ok(Vec::new());
        }
        let mut all_topics: Vec<TopicCandidate> = Vec::new();
        let episode_index = Self::read_episode_index(&dir);
        if let Ok(entries) = std::fs::read_dir(&topics_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("md") {
                    let file_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                    if let Some(meta) = episode_index.get(&file_name) {
                        if meta.status.trim().eq_ignore_ascii_case("superseded") {
                            continue;
                        }
                    }
                    let title = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                    let raw_content = std::fs::read_to_string(&path).unwrap_or_default();
                    if raw_content.trim().is_empty() {
                        continue;
                    }
                    let (importance, content) = Self::split_topic_importance(&raw_content);
                    if content.trim().is_empty() {
                        continue;
                    }
                    let (date, mtime_dt) = if let Ok(meta) = path.metadata() {
                        if let Ok(mtime) = meta.modified() {
                            let dt: chrono::DateTime<Utc> = mtime.into();
                            (dt.format("%Y-%m-%d").to_string(), dt)
                        } else {
                            (Local::now().format("%Y-%m-%d").to_string(), Utc::now())
                        }
                    } else {
                        (Local::now().format("%Y-%m-%d").to_string(), Utc::now())
                    };
                    all_topics.push((file_name, title, content, date, mtime_dt, importance));
                }
            }
        }
        if all_topics.is_empty() {
            return Ok(Vec::new());
        }
        let max_results = limit.unwrap_or(crate::services::RETRIEVAL_TOP_K).clamp(1, 10);
        let targets: Vec<String> = all_topics.iter().map(|t| t.2.clone()).collect();
        let hits = EmbeddingService::retrieve_top_k(
            query,
            &targets,
            RETRIEVAL_FLOOR,
            RETRIEVAL_MARGIN,
            max_results,
            prompt_len_hint,
        );
        let degraded = EmbeddingService::is_degraded();
        let now_dt = Utc::now();
        let mut scored_results: Vec<MemorySearchResult> = hits
            .into_iter()
            .map(|(idx, score)| {
                let (id, title, content, date, mtime_dt, importance) = &all_topics[idx];
                let access_days = episode_index
                    .get(id)
                    .and_then(|m| {
                        if m.last_access > 0 {
                            Some(((now_dt.timestamp() - m.last_access).max(0) as f64) / 86400.0)
                        } else {
                            None
                        }
                    })
                    .unwrap_or_else(|| (now_dt - *mtime_dt).num_days().max(0) as f64);
                let recency = (-access_days / RETRIEVAL_RECENCY_HALFLIFE_DAYS).exp();
                let imp = episode_index
                    .get(id)
                    .and_then(|m| m.importance)
                    .or(*importance)
                    .unwrap_or(DEFAULT_TOPIC_IMPORTANCE);
                let weight_sum = RETRIEVAL_W_RELEVANCE + RETRIEVAL_W_RECENCY + RETRIEVAL_W_IMPORTANCE;
                let final_score = (RETRIEVAL_W_RELEVANCE * (score as f64)
                    + RETRIEVAL_W_RECENCY * recency
                    + RETRIEVAL_W_IMPORTANCE * imp)
                    / weight_sum;
                let is_diary = id.to_lowercase().starts_with("diary_");
                let hit_budget = if is_diary {
                    DIARY_HIT_BUDGET_CHARS
                } else {
                    TOPIC_HIT_BUDGET_CHARS
                };
                let (hit_content, _) = if is_diary {
                    Self::fit_markdown_to_tail_budget(content, hit_budget, "DIARY")
                } else {
                    Self::fit_markdown_to_budget(content, hit_budget, "TOPIC")
                };
                MemorySearchResult {
                    id: id.clone(),
                    title: title.clone(),
                    content: hit_content,
                    score: final_score,
                    date: date.clone(),
                    degraded,
                    importance: imp,
                }
            })
            .collect();
        scored_results.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal));
        scored_results.truncate(max_results);
        for hit in &scored_results {
            Self::touch_episode_index(&dir, &hit.id);
        }
        Ok(scored_results)
    }
    pub fn forget_fact(char_name: &str, chat_id: Option<&str>, fact_text: &str) -> Result<(), String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let core_dir = Self::core_memory_dir(char_name, &dir);
        let norm_fact = fact_text
            .trim()
            .trim_start_matches('-')
            .trim()
            .to_lowercase();
        if norm_fact.is_empty() {
            return Ok(());
        }
        let fact_words = Self::fact_signature_words(&norm_fact);
        let mem_md_path = core_dir.join("MEMORY.md");
        if mem_md_path.exists() {
            let content = std::fs::read_to_string(&mem_md_path).unwrap_or_default();
            let new_content = Self::filter_fact_lines(&content, &norm_fact, &fact_words);
            if new_content.len() >= MIN_INDEX_CHARS {
                let _ = Self::save_memory_file(char_name, chat_id, "memory", &new_content);
            }
        }
        let user_md_path = core_dir.join("USER.md");
        if user_md_path.exists() {
            let content = std::fs::read_to_string(&user_md_path).unwrap_or_default();
            let new_content = Self::filter_fact_lines(&content, &norm_fact, &fact_words);
            if new_content.len() >= MIN_USER_CHARS {
                let _ = Self::save_memory_file(char_name, chat_id, "user", &new_content);
            }
        }
        Ok(())
    }
    pub fn get_batch_progress(
        char_name: &str,
        chat_id: Option<&str>,
    ) -> Result<MemoryBatchProgress, String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let (_, batch) = Self::read_soul_memory_settings();
        let mut msg_count = 0usize;
        let mut summary_seq: u64 = 0;
        let mut seqs: Vec<u64> = Vec::new();
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            let active_chat_id = match chat_id {
                Some(cid) if !cid.is_empty() => cid.to_string(),
                _ => shard.current_chat.clone(),
            };
            if let Some(session) = shard.chats.get(&active_chat_id) {
                summary_seq = session.last_summarized_sequence;
                for m in session.chat_content.values() {
                    let text = m
                        .variants
                        .iter()
                        .find(|v| v.variant_id == m.current_variant_id)
                        .map(|v| v.text.as_str())
                        .unwrap_or("")
                        .trim();
                    if text.is_empty() {
                        continue;
                    }
                    seqs.push(m.sequence_number);
                }
                seqs.sort_unstable();
                msg_count = seqs.len();
            }
        }
        let tracker_file = dir.join("last_mem_update.txt");
        let mut last_count: u64 = std::fs::read_to_string(&tracker_file)
            .ok()
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(0);
        if last_count > msg_count as u64 {
            last_count = msg_count as u64;
        }
        let summary_idx = seqs.iter().filter(|s| **s <= summary_seq).count() as u64;
        let mut start = last_count.max(summary_idx.min(msg_count as u64));
        if start > msg_count as u64 {
            start = msg_count as u64;
        }
        let mut backlog = (msg_count as u64).saturating_sub(start) as usize;
        if backlog > MEM_SEED_BACKLOG_THRESHOLD {
            start = (msg_count as u64).saturating_sub(MEM_SEED_TAIL_MSGS as u64);
            backlog = (msg_count as u64).saturating_sub(start) as usize;
        }
        let accumulated = backlog;
        let ready = batch > 0 && accumulated >= batch;
        Ok(MemoryBatchProgress {
            accumulated,
            batch_size: batch,
            ready,
            msg_count,
            last_count: start,
        })
    }
    fn fact_signature_words(norm_fact: &str) -> Vec<String> {
        norm_fact
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| w.chars().count() >= 3)
            .map(|w| w.to_lowercase())
            .collect()
    }
    fn line_matches_fact_words(line_clean: &str, words: &[String]) -> bool {
        if words.is_empty() {
            return false;
        }
        let line_words: std::collections::HashSet<String> = line_clean
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .map(|w| w.to_lowercase())
            .collect();
        words.iter().all(|w| line_words.contains(w))
    }
    fn filter_fact_lines(content: &str, norm_fact: &str, fact_words: &[String]) -> String {
        let mut removed = false;
        let mut out: Vec<String> = Vec::new();
        for line in content.lines() {
            let l = line.trim();
            if !removed && l.starts_with('-') {
                let text_part = l.trim_start_matches('-').trim().to_lowercase();
                let clean = Regex::new(r"\s*\(since.*?\)\s*$")
                    .unwrap()
                    .replace_all(&text_part, "")
                    .to_string();
                let hit = if fact_words.is_empty() {
                    clean == norm_fact
                } else {
                    Self::line_matches_fact_words(&clean, fact_words)
                };
                if hit {
                    removed = true;
                    continue;
                }
            }
            out.push(line.to_string());
        }
        out.join("\n")
    }
    fn delta_window(
        total: usize,
        last_count: usize,
        window: usize,
        overlap: usize,
    ) -> (usize, usize, bool) {
        let unprocessed_start = last_count.min(total);
        let new_end = (unprocessed_start + window.max(1)).min(total);
        let include_start = unprocessed_start.saturating_sub(overlap);
        (include_start, new_end, new_end < total)
    }
    fn split_topic_importance(content: &str) -> (Option<f64>, String) {
        let re = Regex::new(r"^\s*<!--\s*sow-importance:\s*(\d+(?:\.\d+)?)\s*-->\s*\r?\n?").unwrap();
        if let Some(caps) = re.captures(content) {
            let norm = caps
                .get(1)
                .and_then(|m| m.as_str().parse::<f64>().ok())
                .map(|v| (v / 10.0).clamp(0.0, 1.0))
                .unwrap_or(DEFAULT_TOPIC_IMPORTANCE);
            (Some(norm), re.replace(content, "").to_string())
        } else {
            (None, content.to_string())
        }
    }
    fn preserve_topic_importance(target: &Path, content: String) -> String {
        let marker_re = Regex::new(r"^\s*<!--\s*sow-importance:\s*\d+(?:\.\d+)?\s*-->").unwrap();
        if marker_re.is_match(&content) {
            return content;
        }
        if let Ok(existing) = std::fs::read_to_string(target) {
            if let Some(m) = marker_re.find(&existing) {
                return format!("{}\n{}", m.as_str(), content);
            }
        }
        content
    }
    fn format_delta_msg_date(ts: i64) -> Option<String> {
        if ts <= 0 {
            return None;
        }
        let millis = if ts < 1_000_000_000_000 { ts * 1000 } else { ts };
        chrono::DateTime::from_timestamp_millis(millis)
            .map(|dt| dt.with_timezone(&Local).format("%Y-%m-%d %H:%M").to_string())
    }
    pub fn prepare_memory_update(
        char_name: &str,
        chat_id: Option<&str>,
        force: bool,
    ) -> Result<PrepareMemoryUpdateResponse, String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let init_user = Self::resolve_user_name(char_name);
        Self::ensure_memory_initialized(&dir, char_name, &init_user)?;
        let (mode, batch) = Self::read_soul_memory_settings();
        let active_chat_id: String;
        let mut sorted: Vec<(u64, bool, String, Option<i64>)> = Vec::new();
        let mut summary_seq: u64 = 0;
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            active_chat_id = match chat_id {
                Some(cid) if !cid.is_empty() => cid.to_string(),
                _ => shard.current_chat.clone(),
            };
            if let Some(session) = shard.chats.get(&active_chat_id) {
                summary_seq = session.last_summarized_sequence;
                let mut msgs: Vec<&crate::models::ShardChatMessage> =
                    session.chat_content.values().collect();
                msgs.sort_by(|a, b| {
                    a.sequence_number
                        .cmp(&b.sequence_number)
                        .then_with(|| a.timestamp.unwrap_or(0).cmp(&b.timestamp.unwrap_or(0)))
                        .then_with(|| a.message_id.cmp(&b.message_id))
                });
                for m in msgs {
                    let text = m
                        .variants
                        .iter()
                        .find(|v| v.variant_id == m.current_variant_id)
                        .map(|v| v.text.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string();
                    if text.is_empty() {
                        continue;
                    }
                    sorted.push((m.sequence_number, m.is_user, text, m.timestamp));
                }
            }
        } else {
            active_chat_id = match chat_id {
                Some(cid) if !cid.is_empty() => cid.to_string(),
                _ => Self::get_default_chat_id(char_name),
            };
        }
        let _ = active_chat_id;
        let msg_count = sorted.len() as u64;
        let tracker_file = dir.join("last_mem_update.txt");
        let mut last_count: u64 = std::fs::read_to_string(&tracker_file)
            .ok()
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(0);
        if last_count > msg_count {
            last_count = msg_count;
        }
        let summary_idx = sorted.iter().filter(|(seq, _, _, _)| *seq <= summary_seq).count() as u64;
        let mut eff_start = last_count.max(summary_idx.min(msg_count));
        if eff_start > msg_count {
            eff_start = msg_count;
        }
        let backlog_now = msg_count.saturating_sub(eff_start);
        if backlog_now as usize > MEM_SEED_BACKLOG_THRESHOLD {
            eff_start = msg_count.saturating_sub(MEM_SEED_TAIL_MSGS as u64);
        }
        last_count = eff_start;
        let diff = msg_count as i64 - last_count as i64;
        let batch_ready = force || (batch > 0 && diff >= batch as i64);
        let total = sorted.len();
        let (include_start, new_end, has_more) =
            Self::delta_window(total, last_count as usize, MEM_MAX_DELTA_MSGS, MEM_MSG_OVERLAP);
        let processed_until = new_end as u64;
        let delta_messages: Vec<SoulMemoryDeltaMessage> = sorted[include_start..new_end]
            .iter()
            .map(|(_, is_user, text, timestamp)| {
                let mut content: String = text.chars().take(MEM_MAX_MSG_CHARS).collect();
                if text.len() > content.len() {
                    content.push_str(" …[truncated]");
                }
                SoulMemoryDeltaMessage {
                    role: if *is_user { "user".to_string() } else { "assistant".to_string() },
                    content,
                    date: timestamp.and_then(Self::format_delta_msg_date),
                }
            })
            .collect();
        let mut last_turns: Vec<String> = Vec::new();
        for m in delta_messages.iter().rev() {
            if last_turns.len() >= 2 {
                break;
            }
            if !m.content.trim().is_empty() {
                last_turns.push(m.content.trim().to_string());
            }
        }
        last_turns.reverse();
        let rag_query = last_turns.join(" ");
        let core_dir = Self::core_memory_dir(char_name, &dir);
        let mem_path = core_dir.join("MEMORY.md");
        let user_path = core_dir.join("USER.md");
        let memory_index = Self::read_within_budget(&mem_path, MEMORY_MD_BUDGET_CHARS, "MEMORY");
        let user_profile = Self::read_within_budget(&user_path, USER_MD_BUDGET_CHARS, "USER PROFILE");
        let relevant_topics = if rag_query.trim().is_empty() {
            Vec::new()
        } else {
            Self::search_episodes(char_name, chat_id, &rag_query, Some(3)).unwrap_or_default()
        };
        Ok(PrepareMemoryUpdateResponse {
            delta_messages,
            memory_index,
            user_profile,
            relevant_topics,
            batch_ready,
            mode,
            batch_size: batch,
            last_count,
            msg_count: msg_count as usize,
            processed_until,
            has_more,
        })
    }
    pub fn commit_memory_update(
        char_name: &str,
        chat_id: Option<&str>,
        msg_count: usize,
    ) -> Result<(), String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let _ = std::fs::create_dir_all(&dir);
        let tracker_file = dir.join("last_mem_update.txt");
        std::fs::write(&tracker_file, msg_count.to_string()).map_err(|e| e.to_string())?;
        let logs_file = dir.join("agent_logs.txt");
        let now_str = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let log_entry = format!("[{}] BATCH_COMMIT | count={}\n", now_str, msg_count);
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(logs_file)
            .and_then(|mut f| std::io::Write::write_all(&mut f, log_entry.as_bytes()));
        Ok(())
    }
    fn read_soul_memory_settings() -> (i32, usize) {
        let mut mode: i32 = 0;
        let mut batch: usize = 5;
        if let Ok(settings) = StorageService::get_settings() {
            let ms = &settings.main_settings;
            if let Some(full) = ms.get("sow_modules") {
                if let Some(b) = full
                    .get("soulMemoryBatchSize")
                    .and_then(|v| v.as_u64().map(|n| n as usize).or_else(|| v.as_f64().map(|n| n as usize)))
                {
                    batch = b;
                }
                if let Some(m) = full.get("soulMemoryMode").and_then(|v| v.as_str()) {
                    mode = Self::parse_mode_str(m).unwrap_or(0);
                } else if let Some(m) = full.get("soulMemoryMode").and_then(|v| v.as_u64()) {
                    mode = (m as i32).clamp(0, 3);
                }
            }
        }
        (mode.clamp(0, 3), batch)
    }
    fn parse_mode_str(s: &str) -> Option<i32> {
        let low = s.to_lowercase();
        if let Some(pos) = low.find("mode") {
            for ch in low[pos + 4..].chars() {
                if ch.is_ascii_digit() {
                    return Some((ch as i32 - '0' as i32).clamp(0, 3));
                }
            }
        }
        s.trim().chars().next().and_then(|ch| {
            if ch.is_ascii_digit() {
                Some((ch as i32 - '0' as i32).clamp(0, 3))
            } else {
                None
            }
        })
    }
    fn fit_markdown_to_budget(content: &str, budget: usize, label: &str) -> (String, Vec<String>) {
        let total_chars = content.chars().count();
        if total_chars <= budget {
            return (content.to_string(), Vec::new());
        }
        let marker = format!(
            "\n\n[{} TRUNCATED: kept {} of {} chars]",
            label, budget, total_chars
        );
        let marker_chars = marker.chars().count();
        if budget <= marker_chars {
            let kept: String = content.chars().take(budget).collect();
            let dropped: Vec<String> = vec![content.chars().skip(budget).collect()];
            return (kept, dropped);
        }
        let available = budget - marker_chars;
        let mut kept = String::new();
        let mut kept_chars = 0usize;
        let mut dropped: Vec<String> = Vec::new();
        let mut dropping = false;
        for (i, line) in content.split_inclusive('\n').enumerate() {
            if dropping {
                dropped.push(line.to_string());
                continue;
            }
            let line_chars = line.chars().count();
            if i == 0 && line_chars > available {
                let head: String = line.chars().take(available).collect();
                let tail: String = line.chars().skip(available).collect();
                kept_chars += head.chars().count();
                kept.push_str(&head);
                dropped.push(tail);
                dropping = true;
            } else if kept_chars + line_chars <= available {
                kept.push_str(line);
                kept_chars += line_chars;
            } else {
                dropped.push(line.to_string());
                dropping = true;
            }
        }
        while kept.ends_with('\n') || kept.ends_with('\r') || kept.ends_with(' ') {
            kept.pop();
        }
        kept.push_str(&marker);
        (kept, dropped)
    }
    fn read_within_budget(path: &Path, budget: usize, label: &str) -> String {
        match std::fs::read_to_string(path) {
            Ok(content) => Self::fit_markdown_to_budget(&content, budget, label).0,
            Err(_) => String::new(),
        }
    }
    fn fit_markdown_to_tail_budget(content: &str, budget: usize, label: &str) -> (String, Vec<String>) {
        let total_chars = content.chars().count();
        if total_chars <= budget {
            return (content.to_string(), Vec::new());
        }
        let marker = format!("\n\n[{} TRUNCATED (head cut): kept last {} of {} chars]", label, budget, total_chars);
        let marker_chars = marker.chars().count();
        if budget <= marker_chars {
            let kept: String = content.chars().rev().take(budget).collect::<String>().chars().rev().collect();
            let dropped: Vec<String> = vec![content.chars().take(total_chars.saturating_sub(budget)).collect()];
            return (kept, dropped);
        }
        let available = budget - marker_chars;
        let lines: Vec<&str> = content.split_inclusive('\n').collect();
        let mut kept = String::new();
        let mut kept_chars = 0usize;
        let mut head_dropped: Vec<String> = Vec::new();
        for line in lines.iter().rev() {
            let line_chars = line.chars().count();
            if kept_chars + line_chars <= available {
                kept.insert_str(0, line);
                kept_chars += line_chars;
            } else {
                head_dropped.push(line.to_string());
            }
        }
        head_dropped.reverse();
        let mut out = marker;
        out.push_str(&kept);
        (out, head_dropped)
    }
    fn archive_overflow(dir: &Path, prefix: &str, dropped: &[String]) -> Option<usize> {
        if dropped.is_empty() {
            return None;
        }
        let topics_dir = dir.join("topics");
        if std::fs::create_dir_all(&topics_dir).is_err() {
            return None;
        }
        let file = topics_dir.join(format!("_{}_overflow.md", prefix.to_lowercase()));
        let existing = std::fs::read_to_string(&file).unwrap_or_default();
        let seen: std::collections::HashSet<&str> = existing
            .lines()
            .map(|l| l.trim_end())
            .filter(|l| !l.is_empty())
            .collect();
        let stamp = Local::now().format("%Y-%m-%d %H:%M:%S");
        let mut block = String::new();
        let mut appended = 0usize;
        for raw in dropped {
            let line = raw.trim_end_matches(['\r', '\n']);
            if line.trim().is_empty() || seen.contains(line.trim_end()) {
                continue;
            }
            if block.is_empty() {
                block.push_str(&format!(
                    "\n\n<!-- {} overflow archived {} -->\n",
                    prefix, stamp
                ));
            }
            block.push_str(line);
            block.push('\n');
            appended += 1;
        }
        if appended == 0 {
            return None;
        }
        let ok = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&file)
            .and_then(|mut f| std::io::Write::write_all(&mut f, block.as_bytes()))
            .is_ok();
        if ok {
            Some(appended)
        } else {
            None
        }
    }
    fn looks_cyrillic(s: &str) -> bool {
        let latin = s.chars().filter(|c| c.is_ascii_alphabetic()).count();
        let cyrillic = s
            .chars()
            .filter(|c| matches!(c, 'А'..='я' | 'Ё' | 'ё'))
            .count();
        cyrillic > 0 && cyrillic >= latin
    }
    fn normalize_diary_text(s: &str) -> String {
        let no_headers = Regex::new(r"\*\*\[[^\]]*\]\*\*")
            .map(|re| re.replace_all(s, " ").into_owned())
            .unwrap_or_else(|_| s.to_string());
        no_headers
            .to_lowercase()
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    }
    fn diary_word_set(s: &str) -> HashSet<String> {
        Self::normalize_diary_text(s)
            .split_whitespace()
            .map(|w| {
                w.trim_matches(|c: char| !c.is_alphanumeric())
                    .to_string()
            })
            .filter(|w| w.len() > 1)
            .collect()
    }
    fn diary_entry_present(existing: &str, formatted: &str) -> bool {
        let norm_new = Self::normalize_diary_text(formatted);
        if norm_new.len() < 20 {
            return false;
        }
        let tail: String = existing.chars().rev().take(8000).collect::<String>().chars().rev().collect();
        let norm_tail = Self::normalize_diary_text(&tail);
        if norm_tail.contains(&norm_new) || norm_new.contains(&norm_tail) && norm_tail.len() > 20 {
            return true;
        }
        let set_new = Self::diary_word_set(&norm_new);
        let set_tail = Self::diary_word_set(&norm_tail);
        if set_new.len() < 10 || set_tail.len() < 10 {
            return false;
        }
        let inter = set_new.intersection(&set_tail).count() as f64;
        let union = set_new.union(&set_tail).count() as f64;
        union > 0.0 && inter / union >= 0.8
    }
    pub fn generate_diary(
        char_name: &str,
        chat_id: Option<&str>,
        entry_text: Option<&str>,
    ) -> Result<String, String> {
        let dir = Self::resolve_memory_dir(char_name, chat_id);
        let mem = Self::get_memory(char_name, chat_id)?;
        let today = Local::now().format("%Y-%m-%d").to_string();
        let time_header = Local::now().format("%H:%M").to_string();
        let llm_entry = entry_text
            .map(|t| {
                let mut s = t.trim().to_string();
                if s.starts_with("```") {
                    s = Regex::new(r"^```(json|markdown|text)?\s*|```$")
                        .unwrap()
                        .replace_all(&s, "")
                        .trim()
                        .to_string();
                }
                s
            })
            .filter(|s| s.len() > 20);
        let entry = match llm_entry {
            Some(text) => text,
            None => {
                let emotion = &mem.char_state.internal_state.primary_emotion;
                let agenda = &mem.char_state.cognitive_drive.active_agenda;
                let trust = &mem.user_state.trust_level;
                let dynamic = &mem.user_state.dynamic_description;
                if Self::looks_cyrillic(&format!("{} {}", dynamic, agenda)) {
                    format!(
                        "Сегодняшний день прошёл в спокойном взаимном наблюдении и тихом понимании. \
                         Моё настроение сегодня — {}. \
                         Я остаюсь предана {}, стараясь улавливать тонкие оттенки каждого общего момента. \
                         Наша связь сейчас отмечена {} доверием, отражающим ровную надёжность нашего общения. \
                         Динамика между нами остаётся такой: {}. \
                         Жду нашей следующей встречи с тёплым предвкушением.",
                        emotion.to_lowercase().trim_end_matches('.'),
                        agenda.to_lowercase().trim_end_matches('.'),
                        trust,
                        dynamic.trim_end_matches('.')
                    )
                } else {
                    format!(
                        "Today has been a quiet journey of mutual observation and subtle understanding. \
                         My spirit feels naturally anchored in a {} disposition as our conversations unfold. \
                         I remain devoted to {}, striving to perceive the subtle nuances in every shared moment. \
                         Our bond is currently marked by {} trust, reflecting the steady consistency of our interactions. \
                         The dynamic between us remains: {}. \
                         I look forward to our next encounter with gentle anticipation.",
                        emotion.to_lowercase(),
                        agenda.to_lowercase().trim_end_matches('.'),
                        trust,
                        dynamic.trim_end_matches('.')
                    )
                }
            }
        };
        let formatted = format!("**[{}]**\n{}\n\n", time_header, entry);
        let diary_file = dir.join("topics").join(format!("Diary_{}.md", today));
        PathResolver::ensure_parent_dir(&diary_file).map_err(|e| e.to_string())?;
        let already = std::fs::read_to_string(&diary_file)
            .map(|existing| Self::diary_entry_present(&existing, &formatted))
            .unwrap_or(false);
        if !already {
            let _ = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(&diary_file)
                .and_then(|mut f| std::io::Write::write_all(&mut f, formatted.as_bytes()));
        }
        let logs_file = dir.join("agent_logs.txt");
        let now_str = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let log_entry = format!("[{}] Generated daily diary for {}\n", now_str, today);
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(logs_file)
            .and_then(|mut f| std::io::Write::write_all(&mut f, log_entry.as_bytes()));
        Ok(entry)
    }
    #[allow(dead_code)]
    fn tokenize_and_vectorize(text: &str) -> HashMap<String, f64> {
        let mut vec = HashMap::new();
        let re = Regex::new(r"[\p{L}\p{N}]+").unwrap();
        for mat in re.find_iter(&text.to_lowercase()) {
            let token = mat.as_str().to_string();
            if token.len() >= 2 {
                *vec.entry(token).or_insert(0.0) += 1.0;
            }
        }
        vec
    }
    #[allow(dead_code)]
    fn calculate_cosine(v1: &HashMap<String, f64>, v2: &HashMap<String, f64>) -> f64 {
        let mut dot = 0.0;
        let mut norm1 = 0.0;
        let mut norm2 = 0.0;
        for (k, val1) in v1 {
            norm1 += val1 * val1;
            if let Some(val2) = v2.get(k) {
                dot += val1 * val2;
            }
        }
        for (_, val2) in v2 {
            norm2 += val2 * val2;
        }
        if norm1 == 0.0 || norm2 == 0.0 {
            return 0.0;
        }
        dot / ((norm1.sqrt() * norm2.sqrt()) + 1e-9)
    }
    pub fn render_char_markdown(state: &SoulMemoryCharState) -> String {
        let mut lines = Vec::new();
        lines.push(format!("# SOUL: {}", state.character.to_uppercase()));
        lines.push(String::new());
        lines.push("## CORE (unerasable self)".to_string());
        for fact in &state.core_identity {
            if !fact.text.is_empty() {
                if !fact.date.is_empty() {
                    lines.push(format!("- {} (since {})", fact.text, fact.date));
                } else {
                    lines.push(format!("- {}", fact.text));
                }
            }
        }
        lines.push(String::new());
        lines.push("## STATE".to_string());
        lines.push(format!(
            "- **Mood**: Warm {:.1} · Energy {:.1}",
            state.mood.warmth.clamp(-1.0, 1.0),
            state.mood.energy.clamp(-1.0, 1.0)
        ));
        lines.push(format!(
            "- **Primary Emotion**: {} (Intensity: {}/5)",
            if state.internal_state.primary_emotion.is_empty() {
                "Calm".to_string()
            } else {
                state.internal_state.primary_emotion.clone()
            },
            state.internal_state.intensity.clamp(1, 5)
        ));
        if !state.want.trim().is_empty() {
            lines.push(format!("- **Want**: {}", state.want.trim()));
        }
        if !state.fear.trim().is_empty() {
            lines.push(format!("- **Fear**: {}", state.fear.trim()));
        }
        if !state.habit_forming.trim().is_empty() {
            lines.push(format!("- **Habit Forming**: {}", state.habit_forming.trim()));
        }
        if !state.latest_realization.trim().is_empty() {
            lines.push(format!(
                "- **Latest Realization**: {}",
                state.latest_realization.trim()
            ));
        }
        lines.push(format!(
            "- **Psychological Tension**: {}",
            if state.internal_state.psychological_tension.is_empty() {
                "None.".to_string()
            } else {
                state.internal_state.psychological_tension.clone()
            }
        ));
        lines.push(String::new());
        lines.push("## DRIVE".to_string());
        lines.push(format!(
            "- **Active Agenda**: {}",
            state.cognitive_drive.active_agenda
        ));
        lines.push(format!(
            "- **Immediate Focus**: {}",
            state.cognitive_drive.immediate_focus
        ));
        lines.push(String::new());
        lines.push("## TENSION".to_string());
        lines.push(format!(
            "- **Dissonance**: {}",
            if state.cognitive_dissonance.trim().is_empty() {
                "None.".to_string()
            } else {
                state.cognitive_dissonance.trim().to_string()
            }
        ));
        for debt in &state.debts {
            if !debt.text.is_empty() {
                if !debt.date.is_empty() {
                    lines.push(format!("- **Debt**: {} (since {})", debt.text, debt.date));
                } else {
                    lines.push(format!("- **Debt**: {}", debt.text));
                }
            }
        }
        lines.push(String::new());
        lines.push("## BECOMING (how I changed)".to_string());
        for b in &state.becoming {
            let mut entry = format!("- [{}] ", if b.date.is_empty() { "undated" } else { &b.date });
            if !b.before.trim().is_empty() {
                entry.push_str(&format!("{} → {} ", b.before.trim(), b.after.trim()));
            } else {
                entry.push_str(b.after.trim());
                entry.push(' ');
            }
            if !b.episode.trim().is_empty() {
                entry.push_str(&format!("(episode: {})", b.episode.trim()));
            }
            lines.push(entry.trim_end().to_string());
        }
        lines.join("\n")
    }
    pub fn parse_char_markdown(md: &str, character_name: &str) -> SoulMemoryCharState {
        let mut state = SoulMemoryCharState::new(character_name);
        let sec_re = Regex::new(r"^#{1,2}\s+(.+?)\s*$").unwrap();
        let date_re = Regex::new(r"\s*\(since\s+(\d{4}-\d{2}-\d{2})\)\s*$").unwrap();
        let emotion_re = Regex::new(r"-\s*\*\*Primary Emotion\*\*:\s*(.*?)(?:\s*\(Intensity:\s*(\d)(?:\s*/\s*5)?\))?\s*$").unwrap();
        let tension_re = Regex::new(r"-\s*\*\*Psychological Tension\*\*:\s*(.*)$").unwrap();
        let mood_re = Regex::new(r"-\s*\*\*Mood\*\*:\s*Warm\s*(-?\d+(?:\.\d+)?)\s*[·•]\s*Energy\s*(-?\d+(?:\.\d+)?)").unwrap();
        let want_re = Regex::new(r"-\s*\*\*Want\*\*:\s*(.*)$").unwrap();
        let fear_re = Regex::new(r"-\s*\*\*Fear\*\*:\s*(.*)$").unwrap();
        let habit_re = Regex::new(r"-\s*\*\*Habit Forming\*\*:\s*(.*)$").unwrap();
        let realization_re = Regex::new(r"-\s*\*\*Latest Realization\*\*:\s*(.*)$").unwrap();
        let agenda_re = Regex::new(r"-\s*\*\*Active Agenda\*\*:\s*(.*)$").unwrap();
        let focus_re = Regex::new(r"-\s*\*\*Immediate Focus\*\*:\s*(.*)$").unwrap();
        let dissonance_re = Regex::new(r"-\s*\*\*Dissonance\*\*:\s*(.*)$").unwrap();
        let debt_re = Regex::new(r"-\s*\*\*Debt\*\*:\s*(.*)$").unwrap();
        let becoming_re = Regex::new(r"-\s*\[([^\]]*)\]\s*(.*?)(?:\s*\(episode:\s*([^)]*)\))?\s*$").unwrap();
        let healing_re = Regex::new(r"-\s*\[(\d{4}-\d{2}-\d{2})[^\]]*\]\s*(.*)$").unwrap();
        let mut current_section = "";
        for raw_line in md.lines() {
            let line = raw_line.trim();
            if let Some(caps) = sec_re.captures(line) {
                let title = caps.get(1).map_or("", |m| m.as_str()).to_uppercase();
                if title.starts_with("CORE IDENTITY") || title == "CORE" || title.starts_with("CORE ") || title.starts_with("CORE(") {
                    current_section = "identity";
                } else if title.starts_with("INTERNAL STATE") || title == "STATE" {
                    current_section = "state";
                } else if title.starts_with("COGNITIVE DRIVE") || title == "DRIVE" {
                    current_section = "drive";
                } else if title.starts_with("UNRESOLVED COGNITIVE DISSONANCE") || title == "TENSION" {
                    current_section = "tension";
                } else if title.starts_with("RESOLVED CONTRADICTIONS") || title.starts_with("BECOMING") {
                    current_section = "becoming";
                }
                continue;
            }
            match current_section {
                "identity" => {
                    if line.starts_with('-') {
                        let raw_text = line.trim_start_matches('-').trim();
                        let date = date_re
                            .captures(raw_text)
                            .and_then(|c| c.get(1))
                            .map_or("", |m| m.as_str())
                            .to_string();
                        let text = date_re.replace(raw_text, "").trim().to_string();
                        if !text.is_empty() {
                            state.core_identity.push(MemoryFactItem { text, date });
                        }
                    }
                }
                "state" => {
                    if let Some(c) = mood_re.captures(line) {
                        if let (Some(w), Some(e)) = (c.get(1), c.get(2)) {
                            if let Ok(v) = w.as_str().parse::<f32>() {
                                state.mood.warmth = v.clamp(-1.0, 1.0);
                            }
                            if let Ok(v) = e.as_str().parse::<f32>() {
                                state.mood.energy = v.clamp(-1.0, 1.0);
                            }
                        }
                    } else if let Some(c) = emotion_re.captures(line) {
                        if let Some(emo) = c.get(1) {
                            state.internal_state.primary_emotion = emo.as_str().trim().to_string();
                        }
                        if let Some(int_m) = c.get(2) {
                            if let Ok(v) = int_m.as_str().parse::<i32>() {
                                state.internal_state.intensity = v.clamp(1, 5);
                            }
                        }
                    } else if let Some(c) = want_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.want = v.as_str().trim().to_string();
                        }
                    } else if let Some(c) = fear_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.fear = v.as_str().trim().to_string();
                        }
                    } else if let Some(c) = habit_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.habit_forming = v.as_str().trim().to_string();
                        }
                    } else if let Some(c) = realization_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.latest_realization = v.as_str().trim().to_string();
                        }
                    } else if let Some(c) = tension_re.captures(line) {
                        if let Some(t) = c.get(1) {
                            state.internal_state.psychological_tension = t.as_str().trim().to_string();
                        }
                    }
                }
                "drive" => {
                    if let Some(c) = agenda_re.captures(line) {
                        if let Some(a) = c.get(1) {
                            state.cognitive_drive.active_agenda = a.as_str().trim().to_string();
                        }
                    } else if let Some(c) = focus_re.captures(line) {
                        if let Some(f) = c.get(1) {
                            state.cognitive_drive.immediate_focus = f.as_str().trim().to_string();
                        }
                    }
                }
                "tension" => {
                    if let Some(c) = dissonance_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.cognitive_dissonance = v.as_str().trim().to_string();
                        }
                    } else if let Some(c) = debt_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            let raw_text = v.as_str().trim();
                            let date = date_re
                                .captures(raw_text)
                                .and_then(|d| d.get(1))
                                .map_or("", |m| m.as_str())
                                .to_string();
                            let text = date_re.replace(raw_text, "").trim().to_string();
                            if !text.is_empty() {
                                state.debts.push(MemoryFactItem { text, date });
                            }
                        }
                    } else if !line.is_empty() && !line.starts_with('#') && !line.starts_with('-') {
                        state.cognitive_dissonance = line.to_string();
                    }
                }
                "becoming" => {
                    if line.starts_with('-') {
                        if let Some(c) = becoming_re.captures(line) {
                            let date = c.get(1).map_or("", |m| m.as_str()).trim().to_string();
                            let body = c.get(2).map_or("", |m| m.as_str()).trim().to_string();
                            let episode = c.get(3).map_or("", |m| m.as_str()).trim().to_string();
                            let (before, after) = match body.split_once('→') {
                                Some((b, a)) => (b.trim().to_string(), a.trim().to_string()),
                                None => (String::new(), body),
                            };
                            if !after.is_empty() {
                                state.becoming.push(MemoryBecomingItem { date, before, after, episode });
                            }
                        } else if let Some(c) = healing_re.captures(line) {
                            let date = c.get(1).map_or("", |m| m.as_str()).to_string();
                            let text = c.get(2).map_or("", |m| m.as_str()).trim().to_string();
                            if !text.is_empty() {
                                state.becoming.push(MemoryBecomingItem {
                                    date,
                                    before: String::new(),
                                    after: text,
                                    episode: String::new(),
                                });
                            }
                        } else {
                            let text = line.trim_start_matches('-').trim().to_string();
                            if !text.is_empty() {
                                state.becoming.push(MemoryBecomingItem {
                                    date: String::new(),
                                    before: String::new(),
                                    after: text,
                                    episode: String::new(),
                                });
                            }
                        }
                    }
                }
                _ => {}
            }
        }
        state
    }
    pub fn render_user_markdown(state: &SoulMemoryUserState) -> String {
        let mut lines = Vec::new();
        lines.push(format!("# BOND: {}", state.user.to_uppercase()));
        lines.push(String::new());
        lines.push("## KNOWING".to_string());
        lines.push(format!("- **Role in Story**: {}", state.role_in_story));
        lines.push(format!("- **Known Attributes**: {}", state.known_attributes));
        lines.push(format!("- **Days Known**: {}", state.days_known.max(0)));
        if !state.last_seen.trim().is_empty() {
            lines.push(format!("- **Last Seen**: {}", state.last_seen.trim()));
        }
        lines.push(String::new());
        lines.push("## ATTITUDE".to_string());
        lines.push(format!(
            "- **Trust**: {}/10 ({})",
            state.trust_score.clamp(0, 10),
            if state.trust_level.trim().is_empty() {
                "Neutral".to_string()
            } else {
                state.trust_level.trim().to_string()
            }
        ));
        lines.push(format!(
            "- **Intimacy**: {}/10",
            state.intimacy_score.clamp(0, 10)
        ));
        lines.push(format!("- **Current Dynamic**: {}", state.dynamic_description));
        lines.push(format!("- **Unspoken Tension**: {}", state.unspoken_tension));
        lines.push(String::new());
        lines.push("## PROMISES".to_string());
        for promise in &state.promises {
            if !promise.text.is_empty() {
                let status = match promise.status.as_str() {
                    "kept" | "broken" => promise.status.as_str(),
                    _ => "open",
                };
                if !promise.date.is_empty() {
                    lines.push(format!("- [{}] {} (since {})", status, promise.text, promise.date));
                } else {
                    lines.push(format!("- [{}] {}", status, promise.text));
                }
            }
        }
        lines.push(String::new());
        lines.push("## HABITS".to_string());
        for habit in &state.preferences_habits {
            if !habit.text.is_empty() {
                if !habit.date.is_empty() {
                    lines.push(format!("- {} (since {})", habit.text, habit.date));
                } else {
                    lines.push(format!("- {}", habit.text));
                }
            }
        }
        lines.push(String::new());
        lines.push("## MILESTONES".to_string());
        for milestone in &state.shared_milestones_promises {
            if !milestone.text.is_empty() {
                if !milestone.date.is_empty() {
                    lines.push(format!("- {} (since {})", milestone.text, milestone.date));
                } else {
                    lines.push(format!("- {}", milestone.text));
                }
            }
        }
        lines.join("\n")
    }
    fn trust_label_to_score(label: &str) -> i32 {
        match label {
            "Distrustful" => 1,
            "Wary" => 3,
            "Neutral" => 5,
            "Developing Trust" => 7,
            "Deeply Bound" => 9,
            _ => 4,
        }
    }
    fn trust_score_to_label(score: i32) -> &'static str {
        match score {
            9..=10 => "Deeply Bound",
            7..=8 => "Developing Trust",
            5..=6 => "Neutral",
            3..=4 => "Wary",
            _ => "Distrustful",
        }
    }
    fn normalize_trust_level(raw: &str) -> Option<String> {
        const LEVELS: [&str; 6] = [
            "Distrustful",
            "Wary",
            "Neutral",
            "Developing Trust",
            "Deeply Bound",
            "Unstable",
        ];
        let s = raw.trim();
        if s.is_empty() {
            return None;
        }
        let lower = s.to_lowercase();
        for lvl in LEVELS {
            if lvl.to_lowercase() == lower {
                return Some(lvl.to_string());
            }
        }
        let mut best: Option<(usize, &str)> = None;
        for lvl in LEVELS {
            if let Some(pos) = lower.find(&lvl.to_lowercase()) {
                if best.map_or(true, |(bp, _)| pos < bp) {
                    best = Some((pos, lvl));
                }
            }
        }
        best.map(|(_, lvl)| lvl.to_string())
    }
    pub fn parse_user_markdown(md: &str, user_name: &str) -> SoulMemoryUserState {
        let mut state = SoulMemoryUserState::new(user_name);
        let sec_re = Regex::new(r"^#{1,2}\s+(.+?)\s*$").unwrap();
        let date_re = Regex::new(r"\s*\(since\s+(\d{4}-\d{2}-\d{2})\)\s*$").unwrap();
        let role_re = Regex::new(r"-\s*\*\*Role in Story\*\*:\s*(.*)$").unwrap();
        let attr_re = Regex::new(r"-\s*\*\*Known Attributes\*\*:\s*(.*)$").unwrap();
        let days_re = Regex::new(r"-\s*\*\*Days Known\*\*:\s*(\d+)").unwrap();
        let seen_re = Regex::new(r"-\s*\*\*Last Seen\*\*:\s*(.*)$").unwrap();
        let trust_old_re = Regex::new(r"-\s*\*\*Trust Level\*\*:\s*(.*)$").unwrap();
        let trust_new_re = Regex::new(r"-\s*\*\*Trust\*\*:\s*(\d+)\s*/\s*10\s*(?:\(([^)]*)\))?").unwrap();
        let intimacy_re = Regex::new(r"-\s*\*\*Intimacy\*\*:\s*(\d+)\s*/\s*10").unwrap();
        let dynamic_re = Regex::new(r"-\s*\*\*Current Dynamic\*\*:\s*(.*)$").unwrap();
        let tension_re = Regex::new(r"-\s*\*\*Unspoken Tension\*\*:\s*(.*)$").unwrap();
        let promise_re = Regex::new(r"-\s*\[(open|kept|broken)\]\s*(.*?)\s*$").unwrap();
        let mut current_section = "";
        for raw_line in md.lines() {
            let line = raw_line.trim();
            if let Some(caps) = sec_re.captures(line) {
                let title = caps.get(1).map_or("", |m| m.as_str()).to_uppercase();
                if title.starts_with("KNOWING") || title.starts_with("USER IDENTITY") {
                    current_section = "identity";
                } else if title.starts_with("ATTITUDE") || title.starts_with("RELATIONSHIP") {
                    current_section = "relationship";
                } else if title.starts_with("PROMISES") {
                    current_section = "promises";
                } else if title.starts_with("HABITS") || title.starts_with("PREFERENCES") {
                    current_section = "habits";
                } else if title.starts_with("MILESTONES") || title.starts_with("SHARED MILESTONES") {
                    current_section = "milestones";
                }
                continue;
            }
            match current_section {
                "identity" => {
                    if let Some(c) = role_re.captures(line) {
                        if let Some(r) = c.get(1) {
                            state.role_in_story = r.as_str().trim().to_string();
                        }
                    } else if let Some(c) = attr_re.captures(line) {
                        if let Some(a) = c.get(1) {
                            state.known_attributes = a.as_str().trim().to_string();
                        }
                    } else if let Some(c) = days_re.captures(line) {
                        if let Some(d) = c.get(1) {
                            if let Ok(v) = d.as_str().parse::<i32>() {
                                state.days_known = v.max(0);
                            }
                        }
                    } else if let Some(c) = seen_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            state.last_seen = v.as_str().trim().to_string();
                        }
                    }
                }
                "relationship" => {
                    if let Some(c) = trust_new_re.captures(line) {
                        if let Some(s) = c.get(1) {
                            if let Ok(v) = s.as_str().parse::<i32>() {
                                state.trust_score = v.clamp(0, 10);
                            }
                        }
                        if let Some(l) = c.get(2) {
                            let raw = l.as_str().trim();
                            if let Some(norm) = Self::normalize_trust_level(raw) {
                                state.trust_level = norm;
                            }
                        }
                    } else if let Some(c) = trust_old_re.captures(line) {
                        if let Some(t) = c.get(1) {
                            let raw = t.as_str().trim();
                            let norm = Self::normalize_trust_level(raw).unwrap_or_else(|| raw.to_string());
                            state.trust_level = norm.clone();
                            state.trust_score = Self::trust_label_to_score(&norm);
                        }
                    } else if let Some(c) = intimacy_re.captures(line) {
                        if let Some(v) = c.get(1) {
                            if let Ok(n) = v.as_str().parse::<i32>() {
                                state.intimacy_score = n.clamp(0, 10);
                            }
                        }
                    } else if let Some(c) = dynamic_re.captures(line) {
                        if let Some(d) = c.get(1) {
                            state.dynamic_description = d.as_str().trim().to_string();
                        }
                    } else if let Some(c) = tension_re.captures(line) {
                        if let Some(u) = c.get(1) {
                            state.unspoken_tension = u.as_str().trim().to_string();
                        }
                    }
                }
                "promises" => {
                    if line.starts_with('-') {
                        if let Some(c) = promise_re.captures(line) {
                            let status = c.get(1).map_or("open", |m| m.as_str()).to_string();
                            let rest = c.get(2).map_or("", |m| m.as_str()).trim();
                            let date = date_re
                                .captures(rest)
                                .and_then(|d| d.get(1))
                                .map_or("", |m| m.as_str())
                                .to_string();
                            let text = date_re.replace(rest, "").trim().to_string();
                            if !text.is_empty() {
                                state.promises.push(MemoryPromiseItem { text, date, status });
                            }
                        }
                    }
                }
                "habits" => {
                    if line.starts_with('-') {
                        let raw_text = line.trim_start_matches('-').trim();
                        let date = date_re
                            .captures(raw_text)
                            .and_then(|c| c.get(1))
                            .map_or("", |m| m.as_str())
                            .to_string();
                        let text = date_re.replace(raw_text, "").trim().to_string();
                        if !text.is_empty() {
                            state.preferences_habits.push(MemoryFactItem { text, date });
                        }
                    }
                }
                "milestones" => {
                    if line.starts_with('-') {
                        let raw_text = line.trim_start_matches('-').trim();
                        let date = date_re
                            .captures(raw_text)
                            .and_then(|c| c.get(1))
                            .map_or("", |m| m.as_str())
                            .to_string();
                        let text = date_re.replace(raw_text, "").trim().to_string();
                        if !text.is_empty() {
                            state
                                .shared_milestones_promises
                                .push(MemoryFactItem { text, date });
                        }
                    }
                }
                _ => {}
            }
        }
        if Self::normalize_trust_level(&state.trust_level).is_none() {
            state.trust_level = Self::trust_score_to_label(state.trust_score).to_string();
        }
        state
    }
}
