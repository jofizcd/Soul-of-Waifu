use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use crate::services::{EmbeddingService, PathResolver, RETRIEVAL_FLOOR, RETRIEVAL_MARGIN};
pub const MAX_MEMORIES_PER_NPC: usize = 50;
pub const TOP_K_RETRIEVAL: usize = crate::services::RETRIEVAL_TOP_K;
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NPCMemoryEntry {
    pub text: String,
    #[serde(default)]
    pub embedding: Vec<f32>,
    pub turn_idx: usize,
    pub timestamp: f64,
    #[serde(default)]
    pub needs_reembed: bool,
}
pub struct StageMemoryService;
static MEMORY_LOCK: Mutex<()> = Mutex::new(());
impl StageMemoryService {
    fn resolve_dir() -> PathBuf {
        let root = PathResolver::resolve_write("app/data/soul_stage/npc_memory");
        let _ = std::fs::create_dir_all(&root);
        root
    }
    fn mem_file_path(npc_name: &str, scope: &str) -> PathBuf {
        let safe_scope = scope
            .chars()
            .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_')
            .take(40)
            .collect::<String>();
        let safe_scope = if safe_scope.is_empty() { "global" } else { &safe_scope };
        let safe_npc = npc_name
            .replace(' ', "_")
            .replace('/', "_")
            .replace('\\', "_");
        Self::resolve_dir().join(format!("{}__{}.json", safe_scope, safe_npc))
    }
    fn load_memories(npc_name: &str, scope: &str) -> Vec<NPCMemoryEntry> {
        let path = Self::mem_file_path(npc_name, scope);
        if !path.is_file() {
            return Vec::new();
        }
        match std::fs::read_to_string(&path) {
            Ok(s) => match serde_json::from_str::<Vec<NPCMemoryEntry>>(&s) {
                Ok(entries) => entries,
                Err(e) => {
                    eprintln!("[StageMemory] Failed to parse memories for {}/{}: {}", npc_name, scope, e);
                    Vec::new()
                }
            },
            Err(e) => {
                eprintln!("[StageMemory] Failed to read memories for {}/{}: {}", npc_name, scope, e);
                Vec::new()
            }
        }
    }
    fn save_memories(npc_name: &str, scope: &str, entries: &[NPCMemoryEntry]) -> Result<(), String> {
        let path = Self::mem_file_path(npc_name, scope);
        let json = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
        let temp_path = path.with_extension("json.tmp");
        std::fs::write(&temp_path, json).map_err(|e| e.to_string())?;
        std::fs::rename(&temp_path, &path).map_err(|e| e.to_string())
    }
    pub fn add_memory(
        npc_name: &str,
        scope: &str,
        text: &str,
        turn_idx: usize,
    ) -> Result<(), String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Ok(());
        }
        let (embedding, needs_reembed) = match EmbeddingService::encode(trimmed, false) {
            Some(v) => (v, false),
            None => (Vec::new(), true),
        };
        let _lock = MEMORY_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut entries = Self::load_memories(npc_name, scope);
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs_f64())
            .unwrap_or(0.0);
        entries.push(NPCMemoryEntry {
            text: trimmed.to_string(),
            embedding,
            turn_idx,
            timestamp: now,
            needs_reembed,
        });
        if entries.len() > MAX_MEMORIES_PER_NPC {
            let start = entries.len() - MAX_MEMORIES_PER_NPC;
            entries = entries[start..].to_vec();
        }
        Self::save_memories(npc_name, scope, &entries)
    }
    pub fn repair_embeddings(npc_name: &str, scope: &str) -> usize {
        let _lock = MEMORY_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut entries = Self::load_memories(npc_name, scope);
        if entries.is_empty() {
            return 0;
        }
        let mut fixed = 0usize;
        let pending: Vec<String> = entries
            .iter()
            .filter(|e| e.needs_reembed || e.embedding.is_empty())
            .map(|e| e.text.clone())
            .collect();
        if pending.is_empty() {
            return 0;
        }
        let embs = EmbeddingService::encode_batch(&pending, false);
        let mut pi = 0usize;
        for e in entries.iter_mut() {
            if e.needs_reembed || e.embedding.is_empty() {
                if pi < embs.len() {
                    if let Some(ref v) = embs[pi] {
                        e.embedding = v.clone();
                        e.needs_reembed = false;
                        fixed += 1;
                    }
                }
                pi += 1;
            }
        }
        if fixed > 0 {
            if let Err(e) = Self::save_memories(npc_name, scope, &entries) {
                eprintln!("[StageMemory] Failed to save repaired embeddings for {}/{}: {}", npc_name, scope, e);
            }
        }
        fixed
    }
    pub fn recall(
        npc_name: &str,
        scope: &str,
        query: &str,
        top_k: Option<usize>,
    ) -> Vec<String> {
        Self::recall_scored(npc_name, scope, query, top_k, 300)
            .into_iter()
            .map(|(_, t)| t)
            .collect()
    }
    pub fn recall_scored(
        npc_name: &str,
        scope: &str,
        query: &str,
        top_k: Option<usize>,
        prompt_len_hint: usize,
    ) -> Vec<(f32, String)> {
        let k = top_k.unwrap_or(TOP_K_RETRIEVAL).clamp(1, 10);
        let entries = Self::load_memories(npc_name, scope);
        if entries.is_empty() || query.trim().is_empty() {
            return Vec::new();
        }
        let targets: Vec<String> = entries.iter().map(|e| e.text.clone()).collect();
        let hits = EmbeddingService::retrieve_top_k(
            query,
            &targets,
            RETRIEVAL_FLOOR,
            RETRIEVAL_MARGIN,
            k,
            prompt_len_hint,
        );
        hits.into_iter().map(|(idx, s)| (s, targets[idx].clone())).collect()
    }
}
