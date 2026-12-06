use std::time::Duration;
pub const ENGINE_GOOGLE: &str = "google";
pub const ENGINE_AI: &str = "ai";
const GOOGLE_CHUNK_LIMIT: usize = 4000;
pub struct TranslationService;
impl TranslationService {
    pub fn lang_code(lang: &str) -> Option<&'static str> {
        match lang.trim().to_lowercase().as_str() {
            "russian" | "ru" => Some("ru"),
            "english" | "en" => Some("en"),
            _ => None,
        }
    }
    pub fn engine_key(engine: &str) -> Option<&'static str> {
        match engine.trim().to_lowercase().as_str() {
            "google" => Some(ENGINE_GOOGLE),
            "ai translator (current model)" | "ai translator" | "ai" | "llm" => Some(ENGINE_AI),
            _ => None,
        }
    }
    pub fn split_chunks(text: &str, limit: usize) -> Vec<String> {
        let text = text.trim();
        if text.is_empty() {
            return vec![];
        }
        let limit = limit.max(1);
        if text.len() <= limit {
            return vec![text.to_string()];
        }
        let mut chunks = Vec::new();
        let mut rest = text;
        while !rest.is_empty() {
            if rest.len() <= limit {
                chunks.push(rest.trim().to_string());
                break;
            }
            let mut end = limit.min(rest.len());
            while end > 0 && !rest.is_char_boundary(end) {
                end -= 1;
            }
            if end == 0 {
                end = rest.chars().next().map(|c| c.len_utf8()).unwrap_or(1);
            }
            let window = &rest[..end];
            let cut = window
                .rfind("\n\n")
                .map(|i| i + 2)
                .or_else(|| window.rfind(". ").map(|i| i + 1))
                .or_else(|| window.rfind("! ").map(|i| i + 1))
                .or_else(|| window.rfind("? ").map(|i| i + 1))
                .or_else(|| window.rfind(' ').map(|i| i + 1))
                .unwrap_or(end)
                .min(end)
                .max(1);
            let (head, tail) = rest.split_at(cut);
            let head = head.trim();
            if !head.is_empty() {
                chunks.push(head.to_string());
            }
            rest = tail.trim_start();
        }
        chunks.into_iter().filter(|c| !c.is_empty()).collect()
    }
    pub fn parse_google_response(body: &str) -> Option<String> {
        let v: serde_json::Value = serde_json::from_str(body).ok()?;
        let outer = v.as_array()?;
        if outer.is_empty() {
            return None;
        }
        let first = outer.first()?;
        let is_normal = first
            .as_array()
            .and_then(|a| a.first())
            .map(|f| f.is_array())
            .unwrap_or(false);
        let sentences: Vec<&serde_json::Value> = if is_normal {
            first.as_array()?.iter().collect()
        } else {
            outer.iter().collect()
        };
        let mut out = String::new();
        for s in sentences {
            if let Some(t) = s.get(0).and_then(|x| x.as_str()) {
                out.push_str(t);
            } else if let Some(t) = s.as_str() {
                out.push_str(t);
            }
        }
        let out = out.trim().to_string();
        if out.is_empty() {
            None
        } else {
            Some(out)
        }
    }
    async fn google_translate_chunk(client: &reqwest::Client, text: &str, target: &str) -> Result<String, String> {
        let mut last_err = String::new();
        for attempt in 0..3 {
            if attempt > 0 {
                let delay = 500 * (1 << (attempt - 1));
                tokio::time::sleep(Duration::from_millis(delay)).await;
            }
            let resp = client
                .get("https://translate.googleapis.com/translate_a/t")
                .query(&[
                    ("client", "gtx"),
                    ("sl", "auto"),
                    ("tl", target),
                    ("dt", "t"),
                    ("ie", "UTF-8"),
                    ("oe", "UTF-8"),
                    ("q", text),
                ])
                .send()
                .await
                .map_err(|e| format!("Google translate unreachable: {}", e))?;
            if !resp.status().is_success() {
                last_err = format!("Google translate HTTP {}", resp.status());
                continue;
            }
            let body = resp.text().await.map_err(|e| format!("Google translate read error: {}", e))?;
            match Self::parse_google_response(&body) {
                Some(t) => return Ok(t),
                None => {
                    let snippet: String = body.chars().take(200).collect();
                    last_err = format!(
                        "Google translate returned an unparsable response (attempt {}): {}",
                        attempt + 1,
                        snippet
                    );
                }
            }
        }
        Err(last_err)
    }
    pub async fn translate(text: &str, engine: &str, target_lang: &str) -> Result<String, String> {
        let clean = text.trim();
        if clean.is_empty() {
            return Err("Nothing to translate".to_string());
        }
        let target = Self::lang_code(target_lang)
            .ok_or_else(|| format!("Unsupported target language: \"{}\".", target_lang))?;
        match Self::engine_key(engine) {
            Some(ENGINE_GOOGLE) => {}
            Some(ENGINE_AI) => {
                return Err("AI_TRANSLATOR_FRONTEND: AI translation runs in the chat client".to_string())
            }
            _ => return Err(format!("Translation engine disabled or unsupported: \"{}\".", engine)),
        }
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .user_agent("Soul-of-Waifu-Translator/3.0")
            .build()
            .map_err(|e| format!("HTTP client init failed: {}", e))?;
        let chunks = Self::split_chunks(clean, GOOGLE_CHUNK_LIMIT);
        if chunks.is_empty() {
            return Err("Nothing to translate".to_string());
        }
        let mut out = String::new();
        for chunk in chunks {
            let part = Self::google_translate_chunk(&client, &chunk, target).await?;
            if !out.is_empty() {
                out.push(' ');
            }
            out.push_str(&part);
        }
        Ok(out)
    }
}
