use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use crate::services::PathResolver;
pub const E5_DIM: usize = 768;
pub const E5_MAX_TOKENS: usize = 512;
pub const E5_MODEL_VERSION: &str = "multilingual-e5-base-uint8-v1";
pub const RETRIEVAL_FLOOR: f32 = 0.78;
pub const RETRIEVAL_MARGIN: f32 = 0.04;
pub const RETRIEVAL_TOP_K: usize = 3;
pub const LORE_RERANK_FLOOR: f32 = 0.80;
pub const LORE_RERANK_MARGIN: f32 = 0.03;
pub const LORE_RERANK_TOP_K: usize = 2;
pub const PASSAGE_CHUNK_CHARS: usize = 800;
pub const PASSAGE_CHUNK_OVERLAP: usize = 150;
pub const TOPIC_SIMILARITY_THRESHOLD: f32 = RETRIEVAL_FLOOR;
#[allow(dead_code)]
#[deprecated(note = "lorebook semantic trigger removed — use keyword + E5 reranker")]
pub const LOREBOOK_SEMANTIC_THRESHOLD: f32 = LORE_RERANK_FLOOR;
pub const NPC_MEMORY_SIMILARITY_THRESHOLD: f32 = RETRIEVAL_FLOOR;
struct OnnxEmbedder {
    session: ort::session::Session,
    tokenizer: tokenizers::Tokenizer,
}
impl OnnxEmbedder {
    fn encode(&mut self, text: &str, is_query: bool) -> Option<Vec<f32>> {
        let prefix = if is_query { "query: " } else { "passage: " };
        let formatted = format!("{}{}", prefix, text.trim());
        let enc = self.tokenizer.encode(formatted, true).ok()?;
        let raw_ids = enc.get_ids();
        let raw_mask = enc.get_attention_mask();
        let mut len = raw_ids.len();
        if len == 0 {
            return None;
        }
        if len > E5_MAX_TOKENS {
            len = E5_MAX_TOKENS;
        }
        let ids: Vec<i64> = raw_ids[..len].iter().map(|&x| x as i64).collect();
        let mask: Vec<i64> = raw_mask[..len].iter().map(|&x| x as i64).collect();
        let t_ids = ort::value::Tensor::from_array(([1, len], ids)).ok()?;
        let t_mask = ort::value::Tensor::from_array(([1, len], mask.clone())).ok()?;
        let outputs = self.session.run(ort::inputs![
            "input_ids" => t_ids,
            "attention_mask" => t_mask,
        ]).ok()?;
        let hidden = outputs.get("last_hidden_state")?;
        let (_shape, data) = hidden.try_extract_tensor::<f32>().ok()?;
        if data.len() < len * E5_DIM {
            return None;
        }
        let mut pooled = vec![0.0f32; E5_DIM];
        let mut mask_sum = 0.0f32;
        for (t, &m) in mask.iter().enumerate() {
            if m > 0 {
                mask_sum += 1.0;
                let offset = t * E5_DIM;
                for d in 0..E5_DIM {
                    pooled[d] += data[offset + d];
                }
            }
        }
        if mask_sum <= 0.0 {
            mask_sum = 1.0;
        }
        for d in 0..E5_DIM {
            pooled[d] /= mask_sum;
        }
        let mut norm_sq = 0.0f32;
        for &val in &pooled {
            norm_sq += val * val;
        }
        let norm = norm_sq.sqrt().max(1e-9);
        for d in 0..E5_DIM {
            pooled[d] /= norm;
        }
        Some(pooled)
    }
}
struct LruCache {
    map: HashMap<String, Vec<f32>>,
    order: VecDeque<String>,
    capacity: usize,
}
impl LruCache {
    fn new(capacity: usize) -> Self {
        Self { map: HashMap::new(), order: VecDeque::new(), capacity }
    }
    fn get(&mut self, key: &str) -> Option<Vec<f32>> {
        if let Some(v) = self.map.get(key) {
            let v = v.clone();
            if let Some(pos) = self.order.iter().position(|k| k == key) {
                self.order.remove(pos);
            }
            self.order.push_back(key.to_string());
            Some(v)
        } else {
            None
        }
    }
    fn put(&mut self, key: String, val: Vec<f32>) {
        if self.map.contains_key(&key) {
            if let Some(pos) = self.order.iter().position(|k| k == &key) {
                self.order.remove(pos);
            }
        } else if self.map.len() >= self.capacity {
            if let Some(old) = self.order.pop_front() {
                self.map.remove(&old);
            }
        }
        self.order.push_back(key.clone());
        self.map.insert(key, val);
    }
    fn clear(&mut self) {
        self.map.clear();
        self.order.clear();
    }
}
static ONNX_EMBEDDER: Mutex<Option<Option<OnnxEmbedder>>> = Mutex::new(None);
static PASSAGE_CACHE: Mutex<Option<LruCache>> = Mutex::new(None);
static QUERY_CACHE: Mutex<Option<LruCache>> = Mutex::new(None);
static DISK_CACHE: Mutex<Option<HashMap<String, Vec<f32>>>> = Mutex::new(None);
static DISK_DIRTY: Mutex<usize> = Mutex::new(0);
static DISK_LAST_SAVE: Mutex<Option<Instant>> = Mutex::new(None);
const DISK_CACHE_LIMIT: usize = 4096;
const DISK_SAVE_EVERY: usize = 24;
const DISK_SAVE_INTERVAL: Duration = Duration::from_secs(30);
fn disk_cache_path() -> PathBuf {
    PathResolver::resolve_write("app/data/retrieval_cache.json")
}
fn with_disk_cache<T>(run: impl FnOnce(&mut HashMap<String, Vec<f32>>) -> T, save: bool) -> T {
    let mut guard = match DISK_CACHE.lock() {
        Ok(g) => g,
        Err(_) => return run(&mut HashMap::new()),
    };
    if guard.is_none() {
        let loaded = std::fs::read_to_string(disk_cache_path())
            .ok()
            .and_then(|raw| serde_json::from_str::<HashMap<String, Vec<f32>>>(&raw).ok())
            .unwrap_or_default();
        *guard = Some(loaded);
    }
    let map = guard.as_mut().expect("disk cache initialized");
    let out = run(map);
    if save {
        let should_save = {
            let mut dirty = DISK_DIRTY.lock().unwrap_or_else(|e| e.into_inner());
            *dirty += 1;
            let elapsed = DISK_LAST_SAVE
                .lock()
                .ok()
                .and_then(|g| *g)
                .map(|t| t.elapsed() >= DISK_SAVE_INTERVAL)
                .unwrap_or(true);
            *dirty >= DISK_SAVE_EVERY || elapsed
        };
        if should_save {
            if map.len() > DISK_CACHE_LIMIT {
                let excess = map.len() - DISK_CACHE_LIMIT;
                let doomed: Vec<String> = map.keys().take(excess).cloned().collect();
                for key in doomed {
                    map.remove(&key);
                }
            }
            if let Ok(text) = serde_json::to_vec(map) {
                let _ = crate::services::storage::StorageService::atomic_write_bytes(&disk_cache_path(), &text);
            }
            if let Ok(mut dirty) = DISK_DIRTY.lock() {
                *dirty = 0;
            }
            if let Ok(mut last) = DISK_LAST_SAVE.lock() {
                *last = Some(Instant::now());
            }
        }
    }
    out
}
fn passage_key(text: &str) -> String {
    format!("{}::{}", E5_MODEL_VERSION, text.trim())
}
fn query_key(text: &str) -> String {
    format!("{}::q::{}", E5_MODEL_VERSION, text.trim())
}
pub struct EmbeddingService;
impl EmbeddingService {
    pub fn is_available() -> bool {
        if let Ok(mut guard) = ONNX_EMBEDDER.lock() {
            if guard.is_none() {
                *guard = Some(Self::init_engine());
            }
            if let Some(Some(_)) = guard.as_ref() {
                return true;
            }
        }
        false
    }
    pub fn is_degraded() -> bool {
        !Self::is_available()
    }
    fn init_engine() -> Option<OnnxEmbedder> {
        let dll = resolve_onnxruntime_lib(&[
            "app/utils/multilingual-e5-base-ONNX",
            "app/utils/ai_clients/detector",
        ]);
        if let Some(ref dll) = dll {
            std::env::set_var("ORT_DYLIB_PATH", dll);
        }
        let model_path = PathResolver::resolve("app/utils/multilingual-e5-base-ONNX/model_uint8.onnx");
        let tok_path = PathResolver::resolve("app/utils/multilingual-e5-base-ONNX/tokenizer.json");
        if !model_path.is_file() || !tok_path.is_file() {
            return None;
        }
        let session = ort::session::Session::builder()
            .and_then(|mut b| b.commit_from_file(&model_path))
            .ok()?;
        let tokenizer = tokenizers::Tokenizer::from_file(&tok_path).ok()?;
        Some(OnnxEmbedder { session, tokenizer })
    }
    pub fn encode(text: &str, is_query: bool) -> Option<Vec<f32>> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return None;
        }
        Self::encode_batch(&[trimmed.to_string()], is_query)
            .into_iter()
            .next()
            .flatten()
    }
    pub fn encode_batch(texts: &[String], is_query: bool) -> Vec<Option<Vec<f32>>> {
        if texts.is_empty() {
            return Vec::new();
        }
        let mut out: Vec<Option<Vec<f32>>> = vec![None; texts.len()];
        let mut missing: Vec<(usize, String)> = Vec::new();
        {
            let cache_static = if is_query { &QUERY_CACHE } else { &PASSAGE_CACHE };
            let cap = if is_query { 256 } else { 2048 };
            if let Ok(mut c_guard) = cache_static.lock() {
                let cache = c_guard.get_or_insert_with(|| LruCache::new(cap));
                for (i, t) in texts.iter().enumerate() {
                    let trimmed = t.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let key = if is_query { query_key(trimmed) } else { passage_key(trimmed) };
                    if let Some(v) = cache.get(&key) {
                        out[i] = Some(v);
                    } else {
                        missing.push((i, trimmed.to_string()));
                    }
                }
            } else {
                for (i, t) in texts.iter().enumerate() {
                    if !t.trim().is_empty() {
                        missing.push((i, t.trim().to_string()));
                    }
                }
            }
        }
        if !is_query && !missing.is_empty() {
            with_disk_cache(
                |map| {
                    missing.retain(|(i, text)| {
                        let key = passage_key(text);
                        if let Some(vector) = map.get(&key) {
                            out[*i] = Some(vector.clone());
                            false
                        } else {
                            true
                        }
                    });
                },
                false,
            );
        }
        if missing.is_empty() {
            return out;
        }
        let mut encoded: Vec<(usize, Vec<f32>)> = Vec::new();
        if let Ok(mut guard) = ONNX_EMBEDDER.lock() {
            if guard.is_none() {
                *guard = Some(Self::init_engine());
            }
            if let Some(Some(ref mut embedder)) = guard.as_mut() {
                for (i, txt) in &missing {
                    if let Some(v) = embedder.encode(txt, is_query) {
                        encoded.push((*i, v));
                    }
                }
            }
        }
        if !encoded.is_empty() && !is_query {
            with_disk_cache(
                |map| {
                    for (i, vector) in &encoded {
                        map.insert(passage_key(texts[*i].trim()), vector.clone());
                    }
                },
                true,
            );
        }
        if !encoded.is_empty() {
            let cache_static = if is_query { &QUERY_CACHE } else { &PASSAGE_CACHE };
            let cap = if is_query { 256 } else { 2048 };
            if let Ok(mut c_guard) = cache_static.lock() {
                let cache = c_guard.get_or_insert_with(|| LruCache::new(cap));
                for (i, v) in encoded {
                    let key = if is_query {
                        query_key(texts[i].trim())
                    } else {
                        passage_key(texts[i].trim())
                    };
                    cache.put(key, v.clone());
                    out[i] = Some(v);
                }
            } else {
                for (i, v) in encoded {
                    out[i] = Some(v);
                }
            }
        }
        out
    }
    pub fn clear_cache() {
        if let Ok(mut g) = PASSAGE_CACHE.lock() {
            if let Some(c) = g.as_mut() {
                c.clear();
            }
        }
        if let Ok(mut g) = QUERY_CACHE.lock() {
            if let Some(c) = g.as_mut() {
                c.clear();
            }
        }
    }
    pub fn chunk_text(text: &str, max_chars: usize, overlap: usize) -> Vec<String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Vec::new();
        }
        if trimmed.chars().count() <= max_chars {
            return vec![trimmed.to_string()];
        }
        let words: Vec<&str> = trimmed.split_whitespace().collect();
        let mut chunks: Vec<String> = Vec::new();
        let mut cur = String::new();
        let mut cur_len = 0usize;
        for w in words {
            let wlen = w.chars().count();
            let add = if cur.is_empty() { wlen } else { wlen + 1 };
            if cur_len + add > max_chars && !cur.is_empty() {
                chunks.push(cur.clone());
                let tail: String = cur
                    .chars()
                    .rev()
                    .take(overlap)
                    .collect::<Vec<_>>()
                    .into_iter()
                    .rev()
                    .collect();
                let tail_from_space = tail.find(' ').map(|p| tail[p + 1..].to_string()).unwrap_or_default();
                cur = if tail_from_space.is_empty() {
                    String::new()
                } else {
                    format!("{} ", tail_from_space)
                };
                cur_len = cur.chars().count();
            }
            if !cur.is_empty() {
                cur.push(' ');
                cur_len += 1;
            }
            cur.push_str(w);
            cur_len += wlen;
        }
        if !cur.trim().is_empty() {
            chunks.push(cur.trim().to_string());
        }
        chunks.into_iter().filter(|c| !c.trim().is_empty()).collect()
    }
    pub fn cosine_similarity(v1: &[f32], v2: &[f32]) -> f32 {
        if v1.len() != v2.len() || v1.is_empty() {
            return 0.0;
        }
        let mut dot = 0.0f32;
        for i in 0..v1.len() {
            dot += v1[i] * v2[i];
        }
        dot
    }
    pub fn score_passage_max(query_emb: &[f32], passage_text: &str) -> Option<f32> {
        let chunks = Self::chunk_text(passage_text, PASSAGE_CHUNK_CHARS, PASSAGE_CHUNK_OVERLAP);
        if chunks.is_empty() {
            return None;
        }
        if chunks.len() == 1 {
            let emb = Self::encode(&chunks[0], false)?;
            return Some(Self::cosine_similarity(query_emb, &emb));
        }
        let embs = Self::encode_batch(&chunks, false);
        let mut best: Option<f32> = None;
        for e in embs.into_iter().flatten() {
            let s = Self::cosine_similarity(query_emb, &e);
            best = Some(best.map_or(s, |b: f32| b.max(s)));
        }
        best
    }
    pub fn select_top_k_with_margin(
        mut scored: Vec<(usize, f32)>,
        floor: f32,
        margin: f32,
        k: usize,
    ) -> Vec<(usize, f32)> {
        if scored.is_empty() || k == 0 {
            return Vec::new();
        }
        scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        let max = scored[0].1;
        if max < floor {
            return Vec::new();
        }
        let cutoff = floor.max(max - margin);
        scored.into_iter().filter(|(_, s)| *s >= cutoff).take(k).collect()
    }
    pub fn split_structured_query(full_query: &str, prompt_len_hint: usize) -> (String, String) {
        let trimmed = full_query.trim();
        if trimmed.is_empty() || prompt_len_hint == 0 {
            return (trimmed.to_string(), String::new());
        }
        let chars: Vec<char> = trimmed.chars().collect();
        if chars.len() <= prompt_len_hint {
            return (trimmed.to_string(), String::new());
        }
        let split_at = chars.len() - prompt_len_hint;
        let context: String = chars[..split_at].iter().collect();
        let prompt: String = chars[split_at..].iter().collect();
        (prompt.trim().to_string(), context.trim().to_string())
    }
    pub fn weighted_query_score(
        prompt_emb: &[f32],
        context_emb: Option<&[f32]>,
        target_emb: &[f32],
    ) -> f32 {
        let s_prompt = Self::cosine_similarity(prompt_emb, target_emb);
        match context_emb {
            Some(c) => {
                let s_ctx = Self::cosine_similarity(c, target_emb);
                0.7 * s_prompt + 0.3 * s_ctx
            }
            None => s_prompt,
        }
    }
    pub fn match_semantic(
        query: &str,
        targets: &[String],
        threshold: f32,
    ) -> Vec<(usize, f32)> {
        if targets.is_empty() {
            return Vec::new();
        }
        let query_emb = match Self::encode(query, true) {
            Some(e) => e,
            None => return Self::fallback_token_matches(query, targets, threshold),
        };
        let mut matches = Vec::new();
        for (idx, target) in targets.iter().enumerate() {
            if target.trim().is_empty() {
                continue;
            }
            if let Some(sim) = Self::score_passage_max(&query_emb, target) {
                if sim >= threshold {
                    matches.push((idx, sim));
                }
            }
        }
        matches.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        matches
    }
    pub fn retrieve_top_k(
        query: &str,
        targets: &[String],
        floor: f32,
        margin: f32,
        k: usize,
        prompt_len_hint: usize,
    ) -> Vec<(usize, f32)> {
        Self::retrieve_top_passages(query, targets, floor, margin, k, prompt_len_hint)
            .into_iter().map(|(index, score, _)| (index, score)).collect()
    }
    pub fn retrieve_top_passages(
        query: &str,
        targets: &[String],
        floor: f32,
        margin: f32,
        k: usize,
        prompt_len_hint: usize,
    ) -> Vec<(usize, f32, String)> {
        if targets.is_empty() || k == 0 {
            return Vec::new();
        }
        let (prompt_part, context_part) = Self::split_structured_query(query, prompt_len_hint);
        let effective_prompt = if prompt_part.is_empty() { query.trim().to_string() } else { prompt_part };
        if effective_prompt.is_empty() {
            return Vec::new();
        }
        let prompt_emb = match Self::encode(&effective_prompt, true) {
            Some(e) => e,
            None => {
                return Self::fallback_token_matches(query, targets, floor)
                    .into_iter()
                    .take(k)
                    .map(|(index, score)| {
                        let chunks = Self::chunk_text(&targets[index], PASSAGE_CHUNK_CHARS, PASSAGE_CHUNK_OVERLAP);
                        let passage = Self::fallback_token_matches(&effective_prompt, &chunks, 0.0)
                            .first().and_then(|(chunk, _)| chunks.get(*chunk))
                            .cloned().or_else(|| chunks.into_iter().next()).unwrap_or_default();
                        (index, score, passage)
                    })
                    .collect();
            }
        };
        let context_emb: Option<Vec<f32>> = if context_part.is_empty() {
            None
        } else {
            Self::encode(&context_part, true)
        };
        let mut scored: Vec<(usize, f32)> = Vec::new();
        let mut passages = std::collections::HashMap::new();
        for (idx, target) in targets.iter().enumerate() {
            if target.trim().is_empty() {
                continue;
            }
            let chunks = Self::chunk_text(target, PASSAGE_CHUNK_CHARS, PASSAGE_CHUNK_OVERLAP);
            if chunks.is_empty() {
                continue;
            }
            let embs = Self::encode_batch(&chunks, false);
            let best = chunks.into_iter().zip(embs)
                .filter_map(|(chunk, embedding)| embedding.map(|e| {
                    (chunk, Self::weighted_query_score(&prompt_emb, context_emb.as_deref(), &e))
                }))
                .max_by(|a, b| a.1.total_cmp(&b.1));
            if let Some((passage, score)) = best {
                scored.push((idx, score));
                passages.insert(idx, passage);
            }
        }
        Self::select_top_k_with_margin(scored, floor, margin, k)
            .into_iter()
            .filter_map(|(index, score)| passages.remove(&index).map(|p| (index, score, p)))
            .collect()
    }
    pub fn rerank_lore_candidates(
        query_prompt: &str,
        candidate_contents: &[String],
    ) -> Vec<(usize, f32)> {
        Self::retrieve_top_k(
            query_prompt,
            candidate_contents,
            LORE_RERANK_FLOOR,
            LORE_RERANK_MARGIN,
            LORE_RERANK_TOP_K,
            0,
        )
    }
    fn fallback_token_matches(
        query: &str,
        targets: &[String],
        threshold: f32,
    ) -> Vec<(usize, f32)> {
        let lexical_th = threshold.min(0.35);
        let q_words: std::collections::HashSet<String> = query
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| w.chars().count() >= 3)
            .map(|w| w.to_lowercase())
            .collect();
        if q_words.is_empty() {
            return Vec::new();
        }
        let mut matches = Vec::new();
        for (idx, target) in targets.iter().enumerate() {
            let t_words: std::collections::HashSet<String> = target
                .split(|c: char| !c.is_alphanumeric())
                .filter(|w| w.chars().count() >= 3)
                .map(|w| w.to_lowercase())
                .collect();
            let overlap = q_words.intersection(&t_words).count();
            if overlap > 0 {
                let score = overlap as f32 / (q_words.len().max(t_words.len()) as f32);
                if score >= lexical_th {
                    matches.push((idx, score));
                }
            }
        }
        matches.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        matches
    }
}
struct CrossEncoder {
    session: ort::session::Session,
    tokenizer: tokenizers::Tokenizer,
}
impl CrossEncoder {
    fn score(&mut self, query: &str, passage: &str) -> Option<f32> {
        let enc = self
            .tokenizer
            .encode((query.trim().to_string(), passage.trim().to_string()), true)
            .ok()?;
        let raw_ids = enc.get_ids();
        let raw_mask = enc.get_attention_mask();
        let raw_type = enc.get_type_ids();
        let mut len = raw_ids.len();
        if len == 0 {
            return None;
        }
        if len > E5_MAX_TOKENS {
            len = E5_MAX_TOKENS;
        }
        let ids: Vec<i64> = raw_ids[..len].iter().map(|&x| x as i64).collect();
        let mask: Vec<i64> = raw_mask[..len].iter().map(|&x| x as i64).collect();
        let type_ids: Vec<i64> = raw_type[..len].iter().map(|&x| x as i64).collect();
        let t_ids = ort::value::Tensor::from_array(([1, len], ids)).ok()?;
        let t_mask = ort::value::Tensor::from_array(([1, len], mask)).ok()?;
        let t_type = ort::value::Tensor::from_array(([1, len], type_ids)).ok()?;
        {
            if let Ok(o) = self.session.run(ort::inputs![
                "input_ids" => t_ids,
                "attention_mask" => t_mask,
                "token_type_ids" => t_type,
            ]) {
                if let Some(s) = Self::extract_ce_score(&o) {
                    return Some(s);
                }
            }
        }
        {
            let enc2 = self
                .tokenizer
                .encode((query.trim().to_string(), passage.trim().to_string()), true)
                .ok()?;
            let ids2: Vec<i64> = enc2.get_ids()[..len].iter().map(|&x| x as i64).collect();
            let mask2: Vec<i64> = enc2.get_attention_mask()[..len].iter().map(|&x| x as i64).collect();
            let a = ort::value::Tensor::from_array(([1, len], ids2)).ok()?;
            let b = ort::value::Tensor::from_array(([1, len], mask2)).ok()?;
            if let Ok(o2) = self.session.run(ort::inputs![
                "input_ids" => a,
                "attention_mask" => b,
            ]) {
                if let Some(s) = Self::extract_ce_score(&o2) {
                    return Some(s);
                }
            }
        }
        None
    }
    fn extract_ce_score(outputs: &ort::session::SessionOutputs) -> Option<f32> {
        if let Some(t) = outputs.get("logits") {
            let (_, data) = t.try_extract_tensor::<f32>().ok()?;
            let logit = *data.first()?;
            return Some(1.0 / (1.0 + (-logit).exp()));
        }
        if let Some(t) = outputs.get("last_hidden_state") {
            let (_, data) = t.try_extract_tensor::<f32>().ok()?;
            let cls: &[f32] = &data[..E5_DIM.min(data.len())];
            let m: f32 = cls.iter().sum::<f32>() / cls.len().max(1) as f32;
            return Some(1.0 / (1.0 + (-m * 4.0).exp()));
        }
        None
    }
}
static CE_MODEL: Mutex<Option<Option<CrossEncoder>>> = Mutex::new(None);
pub fn onnxruntime_lib_candidates() -> &'static [&'static str] {
    if cfg!(target_os = "windows") {
        &["onnxruntime.dll"]
    } else if cfg!(target_os = "macos") {
        &["libonnxruntime.dylib", "onnxruntime.dylib"]
    } else {
        &["libonnxruntime.so", "libonnxruntime.so.1", "onnxruntime.so"]
    }
}
pub fn resolve_onnxruntime_lib(dirs: &[&str]) -> Option<std::path::PathBuf> {
    let mut candidates: Vec<String> = dirs.iter().map(|d| d.to_string()).collect();
    candidates.push(format!(
        "app/utils/{}",
        crate::services::native_runtime::sherpa_runtime_dir_name()
    ));
    for dir in candidates {
        for name in onnxruntime_lib_candidates() {
            let p = PathResolver::resolve(&format!("{}/{}", dir, name));
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}
pub struct CrossEncoderService;
impl CrossEncoderService {
    fn init() -> Option<CrossEncoder> {
        if let Some(ref dll) = resolve_onnxruntime_lib(&[
            "app/utils/multilingual-e5-base-ONNX",
            "app/utils/ai_clients/detector",
        ]) {
            std::env::set_var("ORT_DYLIB_PATH", dll);
        }
        let model = PathResolver::resolve("app/utils/bge-reranker-base-ONNX/model_uint8.onnx");
        let tok = PathResolver::resolve("app/utils/bge-reranker-base-ONNX/tokenizer.json");
        let model = if model.is_file() {
            model
        } else {
            let alt = PathResolver::resolve("app/utils/bge-reranker-base-ONNX/model.onnx");
            if !alt.is_file() || !tok.is_file() {
                return None;
            }
            alt
        };
        if !tok.is_file() {
            return None;
        }
        let session = ort::session::Session::builder()
            .and_then(|mut b| b.commit_from_file(&model))
            .ok()?;
        let tokenizer = tokenizers::Tokenizer::from_file(&tok).ok()?;
        Some(CrossEncoder { session, tokenizer })
    }
    pub fn is_available() -> bool {
        if let Ok(mut g) = CE_MODEL.lock() {
            if g.is_none() {
                *g = Some(Self::init());
            }
            return matches!(g.as_ref(), Some(Some(_)));
        }
        false
    }
    pub fn rerank_combined(
        query: &str,
        candidates: &[String],
        e5_scores: &[(usize, f32)],
    ) -> Option<Vec<(usize, f32)>> {
        if e5_scores.is_empty() {
            return Some(Vec::new());
        }
        let mut ce_scores: Vec<(usize, f32, f32)> = Vec::new();
        if let Ok(mut g) = CE_MODEL.lock() {
            if g.is_none() {
                *g = Some(Self::init());
            }
            let slot = g.as_mut()?.as_mut()?;
            for (idx, e5) in e5_scores {
                let passage = candidates.get(*idx).map(|s| s.as_str()).unwrap_or("");
                let chunks = EmbeddingService::chunk_text(passage, PASSAGE_CHUNK_CHARS, PASSAGE_CHUNK_OVERLAP);
                let chunks = if chunks.is_empty() { vec![passage.to_string()] } else { chunks };
                let mut best_ce: Option<f32> = None;
                for ch in &chunks {
                    if let Some(s) = slot.score(query, ch) {
                        best_ce = Some(best_ce.map_or(s, |b: f32| b.max(s)));
                    }
                }
                if let Some(ce) = best_ce {
                    ce_scores.push((*idx, *e5, ce));
                }
            }
        } else {
            return None;
        }
        if ce_scores.is_empty() {
            return None;
        }
        let mut out: Vec<(usize, f32)> = ce_scores
            .into_iter()
            .filter(|(_, _, ce)| *ce >= 0.5)
            .map(|(idx, e5, ce)| (idx, 0.4 * e5 + 0.6 * ce))
            .collect();
        out.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        Some(out)
    }
}
