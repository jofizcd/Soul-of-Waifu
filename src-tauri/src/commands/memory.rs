use tauri::AppHandle;
use crate::models::{
    MemoryBatchProgress, MemorySaveResult, MemorySearchResult, PrepareMemoryUpdateResponse, SoulMemoryBatchChange, SoulMemoryResponse,
};
use crate::services::MemoryService;
use crate::services::AppLogger;
#[tauri::command]
pub async fn get_memory_batch_progress(
    char_name: String,
    chat_id: Option<String>,
) -> Result<MemoryBatchProgress, String> {
    MemoryService::get_batch_progress(&char_name, chat_id.as_deref())
}
#[tauri::command]
pub async fn get_soul_memory(
    char_name: String,
    chat_id: Option<String>,
) -> Result<SoulMemoryResponse, String> {
    let res = MemoryService::get_memory(&char_name, chat_id.as_deref());
    AppLogger::op_err("memory", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn ensure_soul_memory(char_name: String) -> Result<(), String> {
    let dir = MemoryService::resolve_memory_dir(&char_name, None);
    let user_name = MemoryService::resolve_user_name(&char_name);
    let res = MemoryService::ensure_memory_initialized(&dir, &char_name, &user_name);
    AppLogger::op_end("memory", &res, |_| format!("Soul Memory initialized ({}).", char_name));
    res
}
#[tauri::command]
pub async fn save_soul_memory_file(
    char_name: String,
    chat_id: Option<String>,
    file_type: String,
    content: String,
) -> Result<MemorySaveResult, String> {
    let res = MemoryService::save_memory_file(&char_name, chat_id.as_deref(), &file_type, &content);
    AppLogger::op_end("memory", &res.as_ref().map(|r| r.written_chars), |n| {
        format!("Memory file saved ({}: {}, {} chars).", char_name, file_type, n)
    });
    res
}
#[tauri::command]
pub async fn search_memory_episodes(
    char_name: String,
    chat_id: Option<String>,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<MemorySearchResult>, String> {
    let res = MemoryService::search_episodes(&char_name, chat_id.as_deref(), &query, limit);
    AppLogger::op_end(
        "memory",
        &res.as_ref().map(|v| v.len()),
        |n| format!("Memory search done ({} hits).", n),
    );
    res
}
#[tauri::command]
pub async fn forget_memory_fact(
    char_name: String,
    chat_id: Option<String>,
    fact_text: String,
) -> Result<(), String> {
    let res = MemoryService::forget_fact(&char_name, chat_id.as_deref(), &fact_text);
    AppLogger::op_end("memory", &res, |_| format!("Memory fact forgotten ({}).", char_name));
    res
}
#[tauri::command]
pub async fn generate_diary_entry(
    char_name: String,
    chat_id: Option<String>,
    entry_text: Option<String>,
) -> Result<String, String> {
    AppLogger::info("memory", &format!("Diary entry generation started ({}).", char_name));
    let res = MemoryService::generate_diary(&char_name, chat_id.as_deref(), entry_text.as_deref());
    AppLogger::op_end("memory", &res.as_ref().map(|s| s.chars().count()), |n| {
        format!("Diary entry generated ({} chars).", n)
    });
    res
}
#[tauri::command]
pub async fn update_soul_memory(
    character: String,
    chat: String,
    force: bool,
    max_delta_chars: Option<usize>,
) -> Result<PrepareMemoryUpdateResponse, String> {
    let chat_opt = if chat.trim().is_empty() { None } else { Some(chat.trim()) };
    let res = MemoryService::prepare_memory_update(&character, chat_opt, force, max_delta_chars);
    AppLogger::op_err("memory", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn commit_memory_update(
    character: String,
    chat: String,
    msg_count: usize,
) -> Result<(), String> {
    let chat_opt = if chat.trim().is_empty() { None } else { Some(chat.trim()) };
    let res = MemoryService::commit_memory_update(&character, chat_opt, msg_count);
    AppLogger::op_end("memory", &res, |_| {
        format!("Memory batch committed ({} messages).", msg_count)
    });
    res
}
#[tauri::command]
pub async fn apply_soul_memory_batch(
    character: String,
    chat: String,
    msg_count: usize,
    stamp: String,
    changes: Vec<SoulMemoryBatchChange>,
) -> Result<(), String> {
    let chat_id = (!chat.trim().is_empty()).then_some(chat.trim());
    MemoryService::apply_memory_batch(&character, chat_id, msg_count, &stamp, changes)
}
#[tauri::command]
pub async fn open_memory_folder(
    _app: AppHandle,
    char_name: String,
    chat_id: Option<String>,
    core: Option<bool>,
) -> Result<(), String> {
    let chat_dir = MemoryService::resolve_memory_dir(&char_name, chat_id.as_deref());
    let dir = if core.unwrap_or(false) {
        MemoryService::core_memory_dir(&char_name, &chat_dir)
    } else {
        chat_dir
    };
    let _ = std::fs::create_dir_all(&dir);
    #[cfg(target_os = "windows")]
    {
        let path_to_open = if let Ok(canonical) = std::fs::canonicalize(&dir) {
            let s = canonical.to_string_lossy().to_string();
            if let Some(stripped) = s.strip_prefix(r"\\?\UNC\") {
                format!(r"\\{}", stripped)
            } else if let Some(stripped) = s.strip_prefix(r"\\?\") {
                stripped.to_string()
            } else {
                s
            }
        } else {
            let abs = if dir.is_absolute() {
                dir.clone()
            } else if let Ok(cwd) = std::env::current_dir() {
                cwd.join(&dir)
            } else {
                dir.clone()
            };
            abs.to_string_lossy().replace('/', "\\")
        };
        let _ = std::process::Command::new("explorer")
            .arg(&path_to_open)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg(dir.to_string_lossy().to_string())
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(dir.to_string_lossy().to_string())
            .spawn();
    }
    Ok(())
}
#[tauri::command]
pub async fn copy_soul_memory(
    char_name: String,
    from_chat_id: Option<String>,
    to_chat_id: Option<String>,
) -> Result<usize, String> {
    let res = MemoryService::copy_memory_to_chat(
        &char_name,
        from_chat_id.as_deref(),
        to_chat_id.as_deref(),
    );
    AppLogger::op_end("memory", &res.as_ref().map(|n| *n), |n| {
        format!("Memory carried into new chat ({} files).", n)
    });
    res
}
#[tauri::command]
pub async fn reset_soul_memory(
    char_name: String,
    chat_id: Option<String>,
) -> Result<(), String> {
    let res =
        MemoryService::reset_memory_for_new_chat(&char_name, chat_id.as_deref());
    AppLogger::op_end("memory", &res, |_| {
        format!("Memory reset for new chat ({}).", char_name)
    });
    res
}
#[tauri::command]
pub async fn delete_soul_memory_file(
    char_name: String,
    chat_id: Option<String>,
    file_name: String,
) -> Result<(), String> {
    let res = MemoryService::delete_memory_file(&char_name, chat_id.as_deref(), &file_name);
    AppLogger::op_end("memory", &res, |_| format!("Memory file deleted ({}).", file_name));
    res
}
#[tauri::command]
pub async fn create_soul_memory_topic(
    char_name: String,
    chat_id: Option<String>,
    title: String,
    content: String,
) -> Result<(), String> {
    let res = MemoryService::create_memory_topic(&char_name, chat_id.as_deref(), &title, &content);
    AppLogger::op_end("memory", &res, |_| format!("Memory topic created ({}).", char_name));
    res
}
#[tauri::command]
pub async fn clear_memory_logs(
    char_name: String,
    chat_id: Option<String>,
) -> Result<(), String> {
    let res = MemoryService::clear_memory_logs(&char_name, chat_id.as_deref());
    AppLogger::op_end("memory", &res, |_| format!("Memory logs cleared ({}).", char_name));
    res
}
#[tauri::command]
pub async fn save_last_prompt(
    char_name: String,
    chat_id: Option<String>,
    prompt_text: String,
) -> Result<(), String> {
    let len = prompt_text.chars().count();
    let res = MemoryService::save_last_prompt(&char_name, chat_id.as_deref(), &prompt_text);
    AppLogger::op_end("memory", &res, |_| format!("Last prompt saved ({} chars).", len));
    res
}
#[tauri::command]
pub async fn rerank_lore_candidates(
    query: String,
    candidates: Vec<String>,
    top_k: Option<usize>,
) -> Result<Vec<(usize, f32)>, String> {
    use crate::services::{CrossEncoderService, EmbeddingService, LORE_RERANK_TOP_K};
    let k = top_k.unwrap_or(LORE_RERANK_TOP_K).clamp(1, 5);
    if query.trim().is_empty() || candidates.is_empty() {
        return Ok(Vec::new());
    }
    let capped: Vec<String> = candidates
        .into_iter()
        .take(10)
        .map(|c| {
            let t = c.trim();
            if t.chars().count() > 800 {
                t.chars().take(800).collect()
            } else {
                t.to_string()
            }
        })
        .collect();
    let e5 = EmbeddingService::rerank_lore_candidates(&query, &capped);
    if e5.is_empty() {
        return Ok(Vec::new());
    }
    if CrossEncoderService::is_available() {
        if let Some(combined) = CrossEncoderService::rerank_combined(&query, &capped, &e5) {
            if !combined.is_empty() {
                return Ok(combined.into_iter().take(k).collect());
            }
        }
    }
    Ok(e5.into_iter().take(k).collect())
}
#[tauri::command]
pub async fn get_embedding_status() -> Result<serde_json::Value, String> {
    use crate::services::{CrossEncoderService, EmbeddingService};
    Ok(serde_json::json!({
        "e5_available": EmbeddingService::is_available(),
        "degraded": EmbeddingService::is_degraded(),
        "reranker_available": CrossEncoderService::is_available(),
        "model": crate::services::E5_MODEL_VERSION,
    }))
}
#[tauri::command]
pub async fn stage_add_npc_memory(
    npc_name: String,
    scope: String,
    text: String,
    turn_idx: usize,
) -> Result<(), String> {
    use crate::services::StageMemoryService;
    let res = StageMemoryService::add_memory(&npc_name, &scope, &text, turn_idx);
    AppLogger::op_end("memory", &res, |_| format!("Stage NPC memory added ({}).", npc_name));
    res
}
#[tauri::command]
pub async fn stage_recall_npc_memory(
    npc_name: String,
    scope: String,
    query: String,
    top_k: Option<usize>,
) -> Result<Vec<String>, String> {
    use crate::services::StageMemoryService;
    Ok(StageMemoryService::recall(&npc_name, &scope, &query, top_k))
}

#[tauri::command]
pub async fn soul_memory_snapshots(character: String, chat: Option<String>, restore: Option<String>, create: Option<bool>) -> Result<Vec<String>, String> {
    MemoryService::snapshots(&character, chat.as_deref(), restore, create.unwrap_or(false))
}
