use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::{MemoryService, StorageService, MEM_MAX_DELTA_MSGS, MEM_MAX_MSG_CHARS, MEM_MSG_OVERLAP};
use crate::models::{SoulMemoryBatchChange, SoulMemoryDeltaMessage};

type Snapshot = BTreeMap<String, String>;
type Message = (String, SoulMemoryDeltaMessage);

static HISTORY_LOCK: Mutex<()> = Mutex::new(());
const HISTORY_FILE: &str = "batch_history.json";
const CORE_FILES: [&str; 2] = ["MEMORY.md", "USER.md"];

#[derive(Default, Deserialize, Serialize)]
struct History {
    epoch: String,
    #[serde(default)]
    base: Option<usize>,
    #[serde(default)]
    batches: Vec<Batch>,
    #[serde(default)]
    pending: Option<Snapshot>,
    #[serde(default)]
    replay_until: usize,
}

#[derive(Clone, Deserialize, Serialize)]
struct Batch {
    start: usize,
    end: usize,
    include_start: usize,
    messages: Vec<String>,
    files: BTreeMap<String, FileChange>,
}

#[derive(Clone, Deserialize, Serialize)]
struct FileChange {
    before: Option<String>,
    after: Option<String>,
}

pub(super) struct Progress {
    pub start: usize,
    pub end: usize,
    pub include_start: usize,
    pub stamp: Option<String>,
}

pub(super) fn messages(character: &str, chat: Option<&str>) -> Result<(String, Vec<Message>), String> {
    let shard = StorageService::get_character_shard(character)?;
    let chat = chat.filter(|id| !id.is_empty()).unwrap_or(&shard.current_chat).to_string();
    let Some(session) = shard.chats.get(&chat) else { return Ok((chat, Vec::new())); };
    let mut messages: Vec<_> = session.chat_content.values().collect();
    messages.sort_by(|a, b| {
        (a.sequence_number, a.timestamp.unwrap_or(0), &a.message_id)
            .cmp(&(b.sequence_number, b.timestamp.unwrap_or(0), &b.message_id))
    });
    let rows = messages.into_iter().filter_map(|m| {
        let text = m.variants.iter().find(|v| v.variant_id == m.current_variant_id)?.text.trim();
        if text.is_empty() { return None; }
        let source = if m.extra.get("source").and_then(|v| v.as_str()) != Some("companion") {
            None
        } else {
            let origin = m.extra.get("memory_origin").and_then(|v| v.as_str());
            Some(match (m.is_user, origin) {
                (true, Some("user_correction")) => "user_correction",
                (true, _) => "user_report",
                (false, Some("companion_dialogue")) => "companion_dialogue",
                (false, _) => "companion_output",
            })
        };
        let digest = hash(&(m.message_id.as_str(), m.current_variant_id.as_str(), text, m.is_user, m.timestamp, source));
        let mut content = if source == Some("companion_output") {
            String::new()
        } else {
            text.chars().take(MEM_MAX_MSG_CHARS).collect::<String>()
        };
        if !content.is_empty() && content.len() < text.len() { content.push_str(" …[truncated]"); }
        Some((digest, SoulMemoryDeltaMessage {
            role: if m.is_user { "user" } else { "assistant" }.into(),
            content,
            date: m.timestamp.and_then(MemoryService::format_delta_msg_date),
            source: source.map(str::to_string),
            message_ref: (!m.message_id.is_empty()).then(|| format!("{}#{}", chat, m.message_id)),
        }))
    }).collect();
    Ok((chat, rows))
}

fn hash(value: &impl Serialize) -> String {
    format!("{:x}", Sha256::digest(serde_json::to_vec(value).expect("serializable memory fingerprint")))
}

fn read_history(dir: &Path) -> Result<Option<History>, String> {
    match fs::read(dir.join(HISTORY_FILE)) {
        Ok(bytes) => serde_json::from_slice(&bytes).map(Some).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn write_history(dir: &Path, history: &History) -> Result<(), String> {
    StorageService::atomic_write_json(&dir.join(HISTORY_FILE), history)
}

fn read_file(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(contents) => Ok(Some(contents)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn snapshot(character: &str, dir: &Path) -> Result<Snapshot, String> {
    let mut files = Snapshot::new();
    let core = MemoryService::core_memory_dir(character, dir);
    for name in CORE_FILES {
        if let Some(content) = read_file(&core.join(name))? { files.insert(name.into(), content); }
    }
    let topics = dir.join("topics");
    if topics.is_dir() {
        for entry in fs::read_dir(topics).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            if entry.path().extension().is_some_and(|ext| ext == "md")
                && entry.file_type().map_err(|e| e.to_string())?.is_file()
            {
                let name = entry.file_name().to_string_lossy().into_owned();
                if let Some(content) = read_file(&entry.path())? { files.insert(format!("topics/{name}"), content); }
            }
        }
    }
    Ok(files)
}

fn difference(before: &Snapshot, after: &Snapshot) -> BTreeMap<String, FileChange> {
    before.keys().chain(after.keys()).collect::<BTreeSet<_>>().into_iter()
        .filter_map(|name| (before.get(name) != after.get(name)).then(|| (
            name.clone(), FileChange { before: before.get(name).cloned(), after: after.get(name).cloned() }
        )))
        .collect()
}

fn write_file(character: &str, dir: &Path, name: &str, content: Option<&str>) -> Result<(), String> {
    if CORE_FILES.contains(&name) {
        let core = dir.join("core");
        let default_text = match name {
            "MEMORY.md" => MemoryService::render_char_markdown(&crate::models::SoulMemoryCharState::new(character)),
            _ => MemoryService::render_user_markdown(&crate::models::SoulMemoryUserState::new(
                &MemoryService::resolve_user_name(character),
            )),
        };
        let text = content.unwrap_or(&default_text);
        StorageService::atomic_write_bytes(&core.join(name), text.as_bytes())?;
        if name == "MEMORY.md" {
            let state = MemoryService::parse_char_markdown(text, character);
            return StorageService::atomic_write_json(&core.join("MEMORY.json"), &state);
        }
        let state = MemoryService::parse_user_markdown(text, &MemoryService::resolve_user_name(character));
        return StorageService::atomic_write_json(&core.join("USER.json"), &state);
    }
    let name = name.strip_prefix("topics/").filter(|name| {
        !name.contains(['/', '\\']) && name.ends_with(".md")
    }).ok_or("Invalid memory topic path")?;
    let path = dir.join("topics").join(name);
    if let Some(text) = content {
        StorageService::atomic_write_bytes(&path, text.as_bytes())?;
        let (importance, _) = MemoryService::split_topic_importance(text);
        MemoryService::refresh_episode_meta(dir, name, importance);
    } else {
        match fs::remove_file(path) {
            Ok(()) => (),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

fn undo_edit(current: &str, before: &str, after: &str) -> String {
    let before_lines: Vec<_> = before.split('\n').collect();
    let after_lines: Vec<_> = after.split('\n').collect();
    let mut current_lines: Vec<_> = current.split('\n').collect();
    for line in after_lines.iter().filter(|line| !line.trim().is_empty() && !before_lines.contains(line)) {
        current_lines.retain(|entry| entry != line);
    }
    for (index, line) in before_lines.iter().enumerate() {
        if line.trim().is_empty() || after_lines.contains(line) || current_lines.contains(line) { continue; }
        if let Some((field, _)) = line.split_once("**:") {
            let prefix = format!("{field}**:");
            if current_lines.iter().any(|entry| entry.starts_with(&prefix)) { continue; }
        }
        let anchor = before_lines[..index].iter().rev().filter(|line| !line.trim().is_empty())
            .find_map(|line| current_lines.iter().rposition(|entry| entry == line));
        current_lines.insert(anchor.map_or(0, |index| index + 1), line);
    }
    current_lines.join("\n")
}

fn restore_snapshot(character: &str, dir: &Path, before: &Snapshot) -> Result<(), String> {
    let current = snapshot(character, dir)?;
    for (name, change) in difference(before, &current) {
        write_file(character, dir, &name, change.before.as_deref())?;
    }
    Ok(())
}

fn first_invalid_batch(batches: &[Batch], messages: &[Message]) -> usize {
    batches.iter().position(|batch| {
        messages.get(batch.include_start..batch.end).is_none_or(|rows| {
            !rows.iter().map(|(digest, _)| digest).eq(batch.messages.iter())
        })
    }).unwrap_or(batches.len())
}

fn undo_batches(files: &mut Snapshot, batches: &[Batch]) {
    for batch in batches.iter().rev() {
        for (name, change) in &batch.files {
            if files.get(name) == change.after.as_ref() {
                if let Some(content) = &change.before { files.insert(name.clone(), content.clone()); }
                else { files.remove(name); }
            } else if let (Some(current), Some(after)) = (files.get(name), &change.after) {
                let corrected = undo_edit(current, change.before.as_deref().unwrap_or(""), after);
                files.insert(name.clone(), corrected);
            }
        }
    }
}

fn reconcile_history(character: &str, dir: &Path, history: &mut History, messages: &[Message]) -> Result<(), String> {
    if let Some(pending) = history.pending.take() {
        restore_snapshot(character, dir, &pending)?;
        write_history(dir, history)?;
    }
    let index = first_invalid_batch(&history.batches, messages);
    if index < history.batches.len() {
        let replay_until = history.batches.last().map_or(0, |batch| batch.end).min(messages.len());
        let start = history.batches[index].start.min(messages.len());
        if index == 0 { history.base = Some(start); }
        history.batches.truncate(index);
        history.replay_until = replay_until;
        history.epoch = uuid::Uuid::new_v4().to_string();
        history.pending = None;
        write_history(dir, history)?;
    }
    Ok(())
}

pub(super) fn reconcile(character: &str, chat: Option<&str>, dir: &Path) -> Result<(), String> {
    with_current(character, chat, dir, || Ok(()))
}

pub(super) fn with_current<T>(character: &str, chat: Option<&str>, dir: &Path, read: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    let _lock = HISTORY_LOCK.lock().map_err(|e| e.to_string())?;
    if let Some(mut history) = read_history(dir)? {
        let (_, rows) = messages(character, chat)?;
        reconcile_history(character, dir, &mut history, &rows)?;
    }
    read()
}

fn cursor(dir: &Path, history: Option<&History>, total: usize) -> Result<usize, String> {
    if let Some(batch) = history.and_then(|history| history.batches.last()) {
        return Ok(batch.end.min(total));
    }
    if let Some(base) = history.and_then(|history| history.base) { return Ok(base.min(total)); }
    Ok(read_file(&dir.join("last_mem_update.txt"))?
        .and_then(|raw| raw.trim().parse::<usize>().ok()).unwrap_or(0).min(total))
}

pub(super) fn progress(dir: &Path, total: usize) -> Result<(usize, bool), String> {
    let history = read_history(dir)?;
    let start = cursor(dir, history.as_ref(), total)?;
    Ok((start, history.is_some_and(|history| start < history.replay_until)))
}

pub(super) fn localize_core(character: &str, dir: &Path) -> Result<(), String> {
    let core = dir.join("core");
    if core.is_dir() { return Ok(()); }
    let source = MemoryService::resolve_char_core_memory_dir(character);
    fs::create_dir_all(&core).map_err(|e| e.to_string())?;
    for name in CORE_FILES {
        if let Some(content) = read_file(&source.join(name))? { write_file(character, dir, name, Some(&content))?; }
    }
    Ok(())
}

fn stamp(history: &History, files: &Snapshot, messages: &[Message], start: usize, end: usize) -> String {
    let revisions: Vec<_> = messages[..end].iter().map(|(digest, _)| digest).collect();
    hash(&(&history.epoch, files, revisions, start, end))
}

pub(super) fn prepare(character: &str, dir: &Path, messages: &[Message], batch: usize, force: bool, max_delta_chars: Option<usize>) -> Result<Progress, String> {
    let _lock = HISTORY_LOCK.lock().map_err(|e| e.to_string())?;
    let mut history = read_history(dir)?;
    if let Some(history) = &mut history { reconcile_history(character, dir, history, messages)?; }
    let start = cursor(dir, history.as_ref(), messages.len())?;
    let replaying = history.as_ref().is_some_and(|history| start < history.replay_until);
    if start == messages.len() || (!force && !replaying && (batch == 0 || messages.len() - start < batch)) {
        return Ok(Progress { start, end: start, include_start: start, stamp: None });
    }
    let history = match history {
        Some(history) => history,
        None => {
            let history = History { epoch: uuid::Uuid::new_v4().to_string(), base: Some(start), ..History::default() };
            write_history(dir, &history)?;
            history
        }
    };
    save_point(character, dir)?;
    let (include_start, limit, _) = MemoryService::delta_window(messages.len(), start, MEM_MAX_DELTA_MSGS, MEM_MSG_OVERLAP);
    let max_chars = max_delta_chars.unwrap_or(7000).clamp(MEM_MAX_MSG_CHARS + 128, 24_000);
    let mut budget = max_chars.min(max_chars.saturating_sub(messages[include_start..start].iter()
        .map(|(_, message)| message.content.chars().count() + 96).sum()));
    let mut end = start;
    for (_, message) in &messages[start..limit] {
        let cost = message.content.chars().count() + 96;
        if end > start && cost > budget { break; }
        budget = budget.saturating_sub(cost);
        end += 1;
    }
    let stamp = stamp(&history, &snapshot(character, dir)?, messages, start, end);
    Ok(Progress { start, end, include_start, stamp: Some(stamp) })
}

pub(super) fn apply(character: &str, chat: Option<&str>, end: usize, expected: &str, changes: Vec<SoulMemoryBatchChange>) -> Result<(), String> {
    let _lock = HISTORY_LOCK.lock().map_err(|e| e.to_string())?;
    let (chat_id, messages) = messages(character, chat)?;
    let dir = MemoryService::resolve_memory_dir(character, Some(&chat_id));
    let mut history = read_history(&dir)?.ok_or("Soul Memory was reset; retry the update")?;
    reconcile_history(character, &dir, &mut history, &messages)?;
    let start = cursor(&dir, Some(&history), messages.len())?;
    let before = snapshot(character, &dir)?;
    if end <= start || end > messages.len() || stamp(&history, &before, &messages, start, end) != expected {
        return Err("Chat or Soul Memory changed during analysis; retry the update".into());
    }
    if !changes.is_empty() { localize_core(character, &dir)?; }
    history.pending = Some(before.clone());
    write_history(&dir, &history)?;
    let result = (|| {
        for change in changes {
            match change {
                SoulMemoryBatchChange::Save { file_type, content } => {
                    MemoryService::save_memory_file_in_scope(character, Some(&chat_id), &file_type, &content)?;
                }
                SoulMemoryBatchChange::Delete { file_name } => {
                    MemoryService::delete_memory_file(character, Some(&chat_id), &file_name)?;
                }
                SoulMemoryBatchChange::Diary { content } => {
                    MemoryService::generate_diary_in_dir(character, &dir, Some(&content))?;
                }
            }
        }
        let include_start = start.saturating_sub(MEM_MSG_OVERLAP);
        history.batches.push(Batch {
            start,
            end,
            include_start,
            messages: messages[include_start..end].iter().map(|(digest, _)| digest.clone()).collect(),
            files: difference(&before, &snapshot(character, &dir)?),
        });
        history.pending = None;
        if end >= history.replay_until { history.replay_until = 0; }
        write_history(&dir, &history)
    })();
    if let Err(error) = result {
        restore_snapshot(character, &dir, &before)?;
        let mut saved = read_history(&dir)?.ok_or("Missing Soul Memory history")?;
        saved.pending = None;
        write_history(&dir, &saved)?;
        return Err(error);
    }
    Ok(())
}

pub(super) fn copy(character: &str, from: Option<&str>, to: &str) -> Result<usize, String> {
    let _lock = HISTORY_LOCK.lock().map_err(|e| e.to_string())?;
    let (source_id, source_messages) = messages(character, from)?;
    let source = MemoryService::resolve_memory_dir(character, Some(&source_id));
    let target = MemoryService::resolve_memory_dir(character, Some(to));
    if source == target { return Ok(0); }
    MemoryService::ensure_memory_initialized(&source, character, &MemoryService::resolve_user_name(character))?;
    let mut history = read_history(&source)?;
    if let Some(history) = &mut history { reconcile_history(character, &source, history, &source_messages)?; }
    let mut files = snapshot(character, &source)?;
    let shard = StorageService::get_character_shard(character)?;
    let inherited_history = if shard.chats.get(to).is_some_and(|session| session.parent_chat_id.as_deref() == Some(&source_id)) {
        let (_, target_messages) = messages(character, Some(to))?;
        let source_history = history.unwrap_or_default();
        let count = first_invalid_batch(&source_history.batches, &target_messages);
        undo_batches(&mut files, &source_history.batches[count..]);
        let base = source_history.base.unwrap_or(cursor(&source, None, target_messages.len())?);
        History {
            epoch: uuid::Uuid::new_v4().to_string(),
            base: Some(base.min(target_messages.len())),
            batches: source_history.batches[..count].to_vec(),
            replay_until: target_messages.len(),
            pending: None,
        }
    } else {
        History { epoch: uuid::Uuid::new_v4().to_string(), base: Some(0), ..History::default() }
    };
    fs::create_dir_all(target.join("core")).map_err(|e| e.to_string())?;
    fs::create_dir_all(target.join("topics")).map_err(|e| e.to_string())?;
    for (name, content) in &files { write_file(character, &target, name, Some(content))?; }
    write_history(&target, &inherited_history)?;
    Ok(files.len())
}

#[derive(Serialize, Deserialize)]
struct SavePoint {
    files: Snapshot,
    #[serde(default)]
    absent_core: Vec<String>,
    history: Option<History>,
    tracker: Option<String>,
    episodes: Option<String>,
}

fn archive(dir: &Path) -> std::path::PathBuf {
    let key: Vec<_> = dir.components().rev().take(4).map(|part| part.as_os_str().to_string_lossy()).collect();
    super::PathResolver::resolve_write(&format!("app/soul_memory_snapshots/{}", hash(&key)))
}

fn capture(character: &str, dir: &Path) -> Result<SavePoint, String> {
    let files = snapshot(character, dir)?;
    let absent_core = CORE_FILES.iter().filter(|name| !files.contains_key(**name))
        .map(|name| name.to_string()).collect();
    Ok(SavePoint {
        files,
        absent_core,
        history: read_history(dir)?,
        tracker: read_file(&dir.join("last_mem_update.txt"))?,
        episodes: read_file(&dir.join("topics/_episodes.json"))?,
    })
}

fn points(dir: &Path) -> Result<Vec<String>, String> {
    let path = archive(dir);
    if !path.exists() { return Ok(vec![]); }
    let mut ids = Vec::new();
    for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if !entry.file_type().map_err(|e| e.to_string())?.is_file() { continue; }
        let name = entry.file_name();
        if let Some(id) = name.to_string_lossy().strip_suffix(".json").filter(|id| id.parse::<u64>().is_ok()) {
            ids.push(id.to_owned());
        }
    }
    ids.sort_unstable_by(|a,b| b.cmp(a));
    Ok(ids)
}

fn save_point(character: &str, dir: &Path) -> Result<SavePoint, String> {
    let point = capture(character,dir)?;
    let path = archive(dir);
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    let ids = points(dir)?;
    let mut id = chrono::Utc::now().timestamp_millis();
    while path.join(format!("{id}.json")).exists() { id += 1; }
    StorageService::atomic_write_json(&path.join(format!("{id}.json")), &point)?;
    for old in ids.iter().skip(19) { let _ = fs::remove_file(path.join(format!("{old}.json"))); }
    Ok(point)
}

fn restore_point(character: &str, dir: &Path, mut point: SavePoint) -> Result<(), String> {
    localize_core(character, dir)?;
    fs::create_dir_all(dir.join("topics")).map_err(|e| e.to_string())?;
    restore_snapshot(character, dir, &point.files)?;
    for (name, value) in [("last_mem_update.txt",point.tracker),("topics/_episodes.json",point.episodes)] {
        let path = dir.join(name);
        if let Some(text) = value {
            StorageService::atomic_write_bytes(&path,text.as_bytes())?;
        } else if path.exists() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
    }
    let mut history = point.history.take().unwrap_or_default();
    history.epoch = uuid::Uuid::new_v4().to_string();
    write_history(dir,&history)
}

pub(super) fn snapshots(character: &str, chat: Option<&str>, restore: Option<String>, create: bool) -> Result<Vec<String>, String> {
    let _guard = HISTORY_LOCK.lock().map_err(|e| e.to_string())?;
    let dir = MemoryService::resolve_memory_dir(character,chat);
    if let Some(id) = restore {
        if !points(&dir)?.contains(&id) { return Err("Snapshot not found".into()); }
        let bytes = fs::read(archive(&dir).join(format!("{id}.json"))).map_err(|e| e.to_string())?;
        let point: SavePoint = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        if !CORE_FILES.iter().all(|name| {
            point.files.contains_key(*name) != point.absent_core.iter().any(|missing| missing == name)
        }) {
            return Err("Incomplete snapshot".into());
        }
        let before = save_point(character,&dir)?;
        if let Err(error) = restore_point(character,&dir,point) {
            restore_point(character,&dir,before)?;
            return Err(error);
        }
    } else if create {
        save_point(character,&dir)?;
    }
    points(&dir)
}
