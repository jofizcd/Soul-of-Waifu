use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use crate::services::path_resolver::PathResolver;
pub struct ExpressionsService;
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisualModelEntry {
    pub name: String,
    pub path: String,
    pub has_model: bool,
}
pub const VRM_MODELS_DIR: &str = "assets/emotions/vrm";
pub const SOWLIVE_MODELS_DIR: &str = "assets/emotions/sowlive";
pub const EMOTION_IMAGES_DIR: &str = "assets/emotions/images";
pub const BACKGROUNDS_DIR: &str = "assets/backgrounds";
const SPRITE_EXTS: [&str; 4] = ["gif", "png", "jpg", "jpeg"];
const BACKGROUND_EXTS: [&str; 5] = ["jpg", "jpeg", "png", "webp", "gif"];
impl ExpressionsService {
    pub fn resolve_emotion_image(folder: &str, emotion: &str) -> Option<PathBuf> {
        let emo = emotion.trim().to_lowercase();
        if emo.is_empty() {
            return None;
        }
        let dir = {
            let p = PathBuf::from(folder.trim());
            if p.is_absolute() {
                p
            } else {
                PathResolver::resolve(folder.trim())
            }
        };
        if !dir.is_dir() {
            return None;
        }
        let candidates = [
            format!("{}.gif", emo),
            "neutral.gif".to_string(),
            format!("{}.png", emo),
            "neutral.png".to_string(),
            format!("{}.jpg", emo),
            "neutral.jpg".to_string(),
            format!("{}.jpeg", emo),
            "neutral.jpeg".to_string(),
            format!("{}.webp", emo),
            "neutral.webp".to_string(),
        ];
        let entries: Vec<(String, PathBuf)> = std::fs::read_dir(&dir)
            .ok()?
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_file())
            .filter_map(|p| {
                let key = p.file_name()?.to_string_lossy().to_lowercase();
                Some((key, p))
            })
            .collect();
        for name in &candidates {
            let want = name.to_lowercase();
            if let Some((_, hit)) = entries.iter().find(|(n, _)| n == &want) {
                return Some(hit.clone());
            }
        }
        None
    }
    pub fn read_emotion_image_data_url(folder: &str, emotion: &str) -> Option<String> {        let path = Self::resolve_emotion_image(folder, emotion)?;
        let bytes = std::fs::read(&path).ok()?;
        let mime = match path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase()
            .as_str()
        {
            "gif" => "image/gif",
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            _ => "application/octet-stream",
        };
        Some(format!(
            "data:{};base64,{}",
            mime,
            base64::Engine::encode(&base64::engine::general_purpose::STANDARD, bytes)
        ))
    }
    fn slash(p: &PathBuf) -> String {
        p.to_string_lossy().replace('\\', "/")
    }
    fn sorted_names(entries: Vec<VisualModelEntry>) -> Vec<VisualModelEntry> {
        let mut out = entries;
        out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        out
    }
    pub fn list_vrm_models() -> Vec<VisualModelEntry> {
        let mut entries = Self::list_vrm_models_in(&PathResolver::resolve(VRM_MODELS_DIR));
        let write_root = PathResolver::resolve_write(VRM_MODELS_DIR);
        let same = PathResolver::resolve(VRM_MODELS_DIR)
            .canonicalize()
            .and_then(|r| write_root.canonicalize().map(|w| r == w))
            .unwrap_or(false);
        if !same {
            for e in Self::list_vrm_models_in(&write_root) {
                if !entries.iter().any(|existing| existing.name.eq_ignore_ascii_case(&e.name)) {
                    entries.push(e);
                }
            }
        }
        Self::sorted_names(entries)
    }
    pub fn list_sowlive_models() -> Vec<VisualModelEntry> {
        let mut entries = Self::list_sowlive_models_in(&PathResolver::resolve(SOWLIVE_MODELS_DIR));
        let write_root = PathResolver::resolve_write(SOWLIVE_MODELS_DIR);
        let same = PathResolver::resolve(SOWLIVE_MODELS_DIR)
            .canonicalize()
            .and_then(|r| write_root.canonicalize().map(|w| r == w))
            .unwrap_or(false);
        if !same {
            for e in Self::list_sowlive_models_in(&write_root) {
                if !entries.iter().any(|existing| existing.name.eq_ignore_ascii_case(&e.name)) {
                    entries.push(e);
                }
            }
        }
        Self::sorted_names(entries)
    }
    pub fn delete_sowlive_model(path: &str) -> Result<(), String> {
        let p = std::path::Path::new(path);
        let write_root = PathResolver::resolve_write(SOWLIVE_MODELS_DIR);
        if let Ok(()) = Self::delete_sowlive_model_in(&write_root, p) {
            return Ok(());
        }
        let fallback_root = PathResolver::resolve(SOWLIVE_MODELS_DIR);
        Self::delete_sowlive_model_in(&fallback_root, p)
    }
    pub fn delete_sowlive_model_in(root: &std::path::Path, target: &std::path::Path) -> Result<(), String> {
        let root_canon = root.canonicalize().map_err(|e| format!("models folder unavailable: {e}"))?;
        let target_canon = target.canonicalize().map_err(|e| format!("model not found: {e}"))?;
        if !target_canon.starts_with(&root_canon) || target_canon == root_canon {
            return Err("refusing to delete outside the SoW Live models folder".into());
        }
        if target_canon.is_dir() {
            std::fs::remove_dir_all(&target_canon).map_err(|e| e.to_string())
        } else {
            std::fs::remove_file(&target_canon).map_err(|e| e.to_string())
        }
    }
    pub fn list_sowlive_models_in(root: &std::path::Path) -> Vec<VisualModelEntry> {
        let rd = match std::fs::read_dir(root) {
            Ok(r) => r,
            Err(_) => return Vec::new(),
        };
        let mut out = Vec::new();
        for entry in rd.flatten() {
            let path = entry.path();
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();
            if path.is_file() && ext != "sowlive" && ext != "zip" {
                continue;
            }
            let name = if path.is_dir() {
                let has_model = path.join("model.json").is_file();
                if !has_model {
                    continue;
                }
                path.file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            } else {
                path.file_stem()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            };
            if name.is_empty() || name.starts_with('.') {
                continue;
            }
            out.push(VisualModelEntry {
                name,
                path: Self::slash(&path),
                has_model: true,
            });
        }
        Self::sorted_names(out)
    }
    pub fn list_vrm_models_in(root: &std::path::Path) -> Vec<VisualModelEntry> {
        let rd = match std::fs::read_dir(root) {
            Ok(r) => r,
            Err(_) => return Vec::new(),
        };
        let mut out = Vec::new();
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let is_vrm = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("vrm"))
                .unwrap_or(false);
            if !is_vrm {
                continue;
            }
            let name = path
                .file_stem()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            out.push(VisualModelEntry {
                name,
                path: Self::slash(&path),
                has_model: true,
            });
        }
        Self::sorted_names(out)
    }
    pub fn list_emotion_image_folders() -> Vec<VisualModelEntry> {
        let mut entries = Self::list_emotion_image_folders_in(&PathResolver::resolve(EMOTION_IMAGES_DIR));
        let write_root = PathResolver::resolve_write(EMOTION_IMAGES_DIR);
        let same = PathResolver::resolve(EMOTION_IMAGES_DIR)
            .canonicalize()
            .and_then(|r| write_root.canonicalize().map(|w| r == w))
            .unwrap_or(false);
        if !same {
            for e in Self::list_emotion_image_folders_in(&write_root) {
                if !entries.iter().any(|existing| existing.name.eq_ignore_ascii_case(&e.name)) {
                    entries.push(e);
                }
            }
        }
        Self::sorted_names(entries)
    }
    pub fn list_emotion_image_folders_in(root: &std::path::Path) -> Vec<VisualModelEntry> {
        let rd = match std::fs::read_dir(root) {
            Ok(r) => r,
            Err(_) => return Vec::new(),
        };
        let mut out = Vec::new();
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            if path
                .file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with('.'))
                .unwrap_or(true)
            {
                continue;
            }
            let name = path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let has_sprites = std::fs::read_dir(&path).map(|rd| {
                rd.flatten().any(|e| {
                    let p = e.path();
                    p.is_file()
                        && p.extension()
                            .and_then(|x| x.to_str())
                            .map(|x| SPRITE_EXTS.contains(&x.to_lowercase().as_str()))
                            .unwrap_or(false)
                })
            });
            out.push(VisualModelEntry {
                name,
                path: Self::slash(&path),
                has_model: has_sprites.unwrap_or(false),
            });
        }
        Self::sorted_names(out)
    }
    pub fn list_background_images() -> Vec<VisualModelEntry> {
        Self::list_background_images_in(&PathResolver::resolve(BACKGROUNDS_DIR))
    }
    pub fn list_background_images_in(root: &std::path::Path) -> Vec<VisualModelEntry> {
        let rd = match std::fs::read_dir(root) {
            Ok(r) => r,
            Err(_) => return Vec::new(),
        };
        let mut out = Vec::new();
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let is_bg = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| BACKGROUND_EXTS.contains(&e.to_lowercase().as_str()))
                .unwrap_or(false);
            if !is_bg {
                continue;
            }
            let name = path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            out.push(VisualModelEntry {
                name,
                path: Self::slash(&path),
                has_model: true,
            });
        }
        Self::sorted_names(out)
    }
}
pub const GO_EMOTIONS_LABELS: [&str; 28] = [
    "admiration", "amusement", "anger", "annoyance", "approval", "caring",
    "confusion", "curiosity", "desire", "disappointment", "disapproval", "disgust",
    "embarrassment", "excitement", "fear", "gratitude", "grief", "joy",
    "love", "nervousness", "optimism", "pride", "realization", "relief",
    "remorse", "sadness", "surprise", "neutral",
];
struct OnnxDetector {
    session: ort::session::Session,
    tokenizer: tokenizers::Tokenizer,
}
impl OnnxDetector {
    fn predict_raw(&mut self, text: &str) -> Option<(String, f32, Vec<(String, f32)>)> {
        let enc = self.tokenizer.encode(text, true).ok()?;
        let mut ids: Vec<i64> = enc.get_ids().iter().map(|&x| x as i64).collect();
        let mut mask: Vec<i64> = enc.get_attention_mask().iter().map(|&x| x as i64).collect();
        let mut type_ids: Vec<i64> = enc.get_type_ids().iter().map(|&x| x as i64).collect();
        let mut len = ids.len();
        if len == 0 {
            return None;
        }
        if len > 512 {
            ids.truncate(512);
            mask.truncate(512);
            type_ids.truncate(512);
            len = 512;
        }
        let t_ids = ort::value::Tensor::from_array(([1, len], ids)).ok()?;
        let t_mask = ort::value::Tensor::from_array(([1, len], mask)).ok()?;
        let t_type = ort::value::Tensor::from_array(([1, len], type_ids)).ok()?;
        let outputs = self.session.run(ort::inputs![
            "input_ids" => t_ids,
            "attention_mask" => t_mask,
            "token_type_ids" => t_type,
        ]).ok()?;
        let logits = outputs.get("logits")?;
        let (_shape, data) = logits.try_extract_tensor::<f32>().ok()?;
        if data.is_empty() {
            return None;
        }
        let mut ranked = Vec::new();
        for (idx, &val) in data.iter().enumerate() {
            if let Some(&lbl) = GO_EMOTIONS_LABELS.get(idx) {
                ranked.push((lbl.to_string(), val));
            }
        }
        ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        let top_label = ranked.first()?.0.clone();
        let top_logit = ranked.first()?.1;
        Some((top_label, top_logit, ranked))
    }
    fn predict(&mut self, text: &str) -> Option<String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Some("neutral".to_string());
        }
        let mut candidates = Vec::new();
        let mut quotes = Vec::new();
        let mut in_quote = false;
        let mut current_quote = String::new();
        for ch in trimmed.chars() {
            match ch {
                '"' | '“' | '”' | '«' | '»' => {
                    if in_quote {
                        let q = current_quote.trim();
                        if !q.is_empty() {
                            quotes.push(q.to_string());
                        }
                        current_quote.clear();
                        in_quote = false;
                    } else {
                        in_quote = true;
                    }
                }
                _ => {
                    if in_quote {
                        current_quote.push(ch);
                    }
                }
            }
        }
        if !quotes.is_empty() {
            candidates.push(quotes.join(" "));
        }
        let mut stripped = String::new();
        let mut in_asterisk = false;
        for ch in trimmed.chars() {
            if ch == '*' {
                in_asterisk = !in_asterisk;
            } else if !in_asterisk {
                stripped.push(ch);
            }
        }
        let stripped_clean = stripped.trim().to_string();
        if !stripped_clean.is_empty() && !candidates.contains(&stripped_clean) {
            candidates.push(stripped_clean);
        }
        if !candidates.contains(&trimmed.to_string()) {
            candidates.push(trimmed.to_string());
        }
        for cand in &candidates {
            if let Some((top_label, _top_logit, ranked)) = self.predict_raw(cand) {
                if top_label != "neutral" {
                    return Some(top_label);
                }
                if let Some((non_neutral, logit)) = ranked.iter().find(|(l, _)| l != "neutral") {
                    if *logit > -0.5 {
                        return Some(non_neutral.clone());
                    }
                }
            }
        }
        Some("neutral".to_string())
    }
}
static ONNX_DETECTOR: std::sync::Mutex<Option<Option<OnnxDetector>>> = std::sync::Mutex::new(None);
impl ExpressionsService {
    pub fn detect_emotion(text: &str) -> String {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return "neutral".to_string();
        }
        let lower = trimmed.to_lowercase();
        const TAGS: &[(&str, &str)] = &[
            ("[admiration]", "admiration"),
            ("[amusement]", "amusement"),
            ("[anger]", "anger"),
            ("[angry]", "anger"),
            ("[annoyance]", "annoyance"),
            ("[approval]", "approval"),
            ("[caring]", "caring"),
            ("[confusion]", "confusion"),
            ("[curiosity]", "curiosity"),
            ("[desire]", "desire"),
            ("[disappointment]", "disappointment"),
            ("[disapproval]", "disapproval"),
            ("[disgust]", "disgust"),
            ("[embarrassment]", "embarrassment"),
            ("[blush]", "embarrassment"),
            ("[excitement]", "excitement"),
            ("[fear]", "fear"),
            ("[gratitude]", "gratitude"),
            ("[grief]", "grief"),
            ("[joy]", "joy"),
            ("[happy]", "joy"),
            ("[smug]", "joy"),
            ("[love]", "love"),
            ("[nervousness]", "nervousness"),
            ("[optimism]", "optimism"),
            ("[pride]", "pride"),
            ("[realization]", "realization"),
            ("[relief]", "relief"),
            ("[remorse]", "remorse"),
            ("[sadness]", "sadness"),
            ("[sad]", "sadness"),
            ("[surprise]", "surprise"),
            ("[surprised]", "surprise"),
            ("[neutral]", "neutral"),
        ];
        for (tag, emo) in TAGS {
            if lower.contains(tag) {
                return (*emo).to_string();
            }
        }
        if let Ok(mut guard) = ONNX_DETECTOR.lock() {
            if guard.is_none() {
                let dll = crate::services::embeddings::resolve_onnxruntime_lib(&[
                    "app/utils/ai_clients/detector",
                ]);
                let dll_ok = dll.as_ref().map(|p| p.is_file()).unwrap_or(false);
                let model = PathResolver::resolve("app/utils/ai_clients/detector/model_uint8.onnx");
                let tok = PathResolver::resolve("app/utils/ai_clients/detector/tokenizer.json");
                if !dll_ok || !model.is_file() || !tok.is_file() {
                    crate::services::AppLogger::warn(
                        "emotion",
                        &format!(
                            "detector assets missing — model:{} tok:{} — falling back to lexicon (will be all neutral for subtle emotions)",
                            model.display(), tok.display()
                        ),
                    );
                    *guard = Some(None);
                } else {
                    std::env::set_var("ORT_DYLIB_PATH", dll.as_ref().unwrap());
                    let sess_res = ort::session::Session::builder().and_then(|mut b| b.commit_from_file(&model));
                    let tok_res = tokenizers::Tokenizer::from_file(&tok);
                    match (sess_res, tok_res) {
                        (Ok(s), Ok(t)) => {
                            crate::services::AppLogger::info(
                                "emotion",
                                &format!("ONNX detector ready — model={} tokenizer={}", model.display(), tok.display()),
                            );
                            *guard = Some(Some(OnnxDetector { session: s, tokenizer: t }));
                        }
                        (Err(e), _) => {
                            crate::services::AppLogger::warn(
                                "emotion",
                                &format!("ONNX session init failed: {} — lexicon fallback", e),
                            );
                            *guard = Some(None);
                        }
                        (_, Err(e)) => {
                            crate::services::AppLogger::warn(
                                "emotion",
                                &format!("tokenizer load failed: {} — lexicon fallback", e),
                            );
                            *guard = Some(None);
                        }
                    }
                }
            }
            if let Some(Some(ref mut detector)) = *guard {
                if let Some(emo) = detector.predict(trimmed) {
                    return emo;
                } else {
                    crate::services::AppLogger::warn(
                        "emotion",
                        &format!("ONNX predict returned None for text len={} — lexicon fallback", trimmed.len()),
                    );
                }
            }
        }
        const LEXICON: &[(&str, &[&str])] = &[
            ("love", &[
                "love", "adore", "darling", "sweetheart", "beloved", "kiss",
                "люблю", "обожаю", "милый", "милая", "дорогой", "дорогая", "любимый", "любимая", "влюблен", "нежно", "целую"
            ]),
            ("joy", &[
                "happy", "joy", "cheerful", "glad", "wonderful", "smile", "delight",
                "радость", "счастлив", "весело", "улыбаться", "ура", "прекрасно", "отлично", "чудесно"
            ]),
            ("amusement", &[
                "haha", "hehe", "lol", "lmao", "funny", "hilarious", "laugh",
                "хаха", "хехе", "хихи", "ахах", "смешно", "прикол", "забавно", "лол", "ржу"
            ]),
            ("anger", &[
                "angry", "anger", "furious", "mad", "hate", "rage", "shut up",
                "злю", "злой", "злость", "бесит", "ярость", "ненавижу", "отвали", "заткнись", "взбешен"
            ]),
            ("sadness", &[
                "sad", "sadness", "cry", "crying", "tears", "sorrow", "depressed", "unhappy", "pain",
                "грусть", "печаль", "плачет", "плач", "тоска", "больно", "одиноко", "расстроен", "уныние"
            ]),
            ("fear", &[
                "fear", "afraid", "scared", "horror", "terrified", "panic",
                "страх", "боюсь", "страшно", "пуга", "кошмар", "ужас", "паник"
            ]),
            ("surprise", &[
                "surprise", "surprised", "wow", "omg", "whoa", "unbelievable", "shocked",
                "ого", "вау", "неужели", "вот это да", "удивительно", "неожиданно", "поразительно", "шок"
            ]),
            ("gratitude", &[
                "thank", "thanks", "grateful", "appreciate",
                "спасибо", "благодарен", "признателен", "выручил"
            ]),
            ("caring", &[
                "care", "protect", "hug", "comfort", "take care",
                "обнять", "обниму", "забота", "помогу", "береги", "переживать", "рядом с тобой"
            ]),
            ("embarrassment", &[
                "embarrassed", "shy", "awkward", "flustered",
                "смущён", "стесняется", "стыдно", "краснею", "неловко"
            ]),
            ("curiosity", &[
                "curious", "wonder", "why", "what is", "how come",
                "интересно", "любопытно", "почему", "расскажи", "как думаешь", "что если"
            ]),
            ("confusion", &[
                "confused", "puzzled", "what?", "dunno", "don't understand",
                "не понимаю", "не понял", "запутался", "в недоумении", "что происходит"
            ]),
            ("disgust", &[
                "disgust", "gross", "nasty", "eww", "yuck",
                "фу", "мерзость", "отвратительно", "гадость", "тошнит"
            ]),
            ("relief", &[
                "relief", "relieved", "phew", "thank goodness",
                "облегчение", "отлегло", "фух", "слава богу", "пронесло"
            ]),
            ("pride", &[
                "proud", "pride", "achieved", "champion",
                "горжусь", "горд", "молодец", "триумф", "победа"
            ]),
            ("optimism", &[
                "hope", "optimism", "look forward", "everything will be fine",
                "надеюсь", "верю", "все наладится", "справимся", "будет лучше"
            ]),
        ];
        for (emo, keywords) in LEXICON {
            for kw in *keywords {
                if lower.contains(kw) {
                    return (*emo).to_string();
                }
            }
        }
        "neutral".to_string()
    }
    pub fn warmup_detector() {
        let _ = Self::detect_emotion("warmup");
    }
    pub fn detector_status() -> &'static str {
        match ONNX_DETECTOR.lock().as_deref() {
            Ok(None) => "not_initialized",
            Ok(Some(None)) => "failed_lexicon_fallback",
            Ok(Some(Some(_))) => "ready",
            Err(_) => "poisoned",
        }
    }
}
