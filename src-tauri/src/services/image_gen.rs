use base64::Engine;
use std::collections::HashSet;
use std::path::PathBuf;
use std::time::Duration;
use md5::{Digest, Md5};
use serde_json::{json, Value};
use crate::models::{ImageGenRequest, ImageGenResponse};
use crate::services::app_logger::AppLogger;
use crate::services::path_resolver::PathResolver;
const MAX_MESSAGE_IMAGE_BYTES: usize = 15 * 1024 * 1024;
const MAX_GENERATED_BYTES: usize = 64 * 1024 * 1024;
const TIMEOUT_LOCAL: Duration = Duration::from_secs(180);
const COMFY_POLL_ATTEMPTS: u32 = 120;
const COMFY_POLL_INTERVAL: Duration = Duration::from_secs(1);
const DEFAULT_PREFIX: &str = "masterpiece, best quality, very aesthetic, vivid colors, depth of field";
const DEFAULT_NEGATIVE: &str = "worst quality, low quality, normal quality, lowres, jpeg artifacts, \
blurry, bad anatomy, bad hands, missing fingers, extra digits, poorly drawn face, mutated, deformed, \
watermark, signature, text";
const DEFAULT_WIDTH: u32 = 512;
const DEFAULT_HEIGHT: u32 = 768;
const DEFAULT_STEPS: u32 = 20;
const DEFAULT_CFG: f32 = 7.0;
const A1111_RANDOM_SEED: i64 = -1;
const COMFY_SEED_MAX: i64 = 1_125_899_906_842_624;
const COMFYUI_SAMPLER_CLASSES: &[&str] = &[
    "KSampler",
    "KSamplerAdvanced",
    "SamplerCustom",
    "SamplerCustomAdvanced",
];
const COMFYUI_NEGATIVE_MARKERS: &[&str] = &["negative", "neg", "нег"];
const COMFYUI_LATENT_CLASSES: &[&str] = &[
    "EmptyLatentImage",
    "EmptySD3LatentImage",
    "EmptyFluxLatentImage",
    "EmptySDXLLatentImage",
];
const CLIP_TEXT_FIELDS: &[&str] = &["text", "text_g", "text_l", "t5xxl", "clip_l"];
fn host_of(url: &str) -> String {
    AppLogger::host_of(url).to_string()
}
fn comfy_class_type(node: &Value) -> &str {
    node.get("class_type").and_then(Value::as_str).unwrap_or("")
}
fn comfy_node_id(link: &Value) -> Option<String> {
    let first = link.as_array()?.first()?;
    if let Some(id) = first.as_str() {
        return Some(id.to_string());
    }
    first.as_i64().map(|id| id.to_string())
}
fn is_comfyui_sampler(node: &Value) -> bool {
    let class = comfy_class_type(node);
    COMFYUI_SAMPLER_CLASSES.contains(&class) || class.contains("KSampler")
}
fn clip_has_text_input(node: &Value) -> bool {
    if !comfy_class_type(node).starts_with("CLIPTextEncode") {
        return false;
    }
    node.get("inputs")
        .and_then(Value::as_object)
        .map(|inputs| CLIP_TEXT_FIELDS.iter().any(|key| inputs.contains_key(*key)))
        .unwrap_or(false)
}
fn apply_clip_text(node: &mut Value, text: &str) {
    let Some(inputs) = node.get_mut("inputs").and_then(Value::as_object_mut) else {
        return;
    };
    for key in CLIP_TEXT_FIELDS {
        if inputs.contains_key(*key) {
            inputs.insert((*key).to_string(), Value::String(text.to_string()));
        }
    }
}
fn collect_clip_targets(
    nodes: &serde_json::Map<String, Value>,
    link: &Value,
    polarity: Option<bool>,
    positive: &mut HashSet<String>,
    negative: &mut HashSet<String>,
    depth: usize,
) {
    if depth > 12 {
        return;
    }
    let Some(id) = comfy_node_id(link) else {
        return;
    };
    let Some(node) = nodes.get(&id) else {
        return;
    };
    if comfy_class_type(node).starts_with("CLIPTextEncode") {
        if clip_has_text_input(node) {
            match polarity {
                Some(true) => {
                    positive.insert(id);
                }
                Some(false) => {
                    negative.insert(id);
                }
                None => {}
            }
        }
        return;
    }
    let Some(inputs) = node.get("inputs").and_then(Value::as_object) else {
        return;
    };
    let class_lower = comfy_class_type(node).to_ascii_lowercase();
    for (key, value) in inputs {
        if !value.is_array() {
            continue;
        }
        let key_lower = key.to_ascii_lowercase();
        let next_polarity = if key_lower.contains("positive") {
            Some(true)
        } else if key_lower.contains("negative") || key_lower == "neg" {
            Some(false)
        } else if key_lower.contains("conditioning")
            || key_lower.contains("guider")
            || class_lower.contains("conditioning")
        {
            polarity
        } else {
            continue;
        };
        collect_clip_targets(nodes, value, next_polarity, positive, negative, depth + 1);
    }
}
fn is_comfyui_ui_format(value: &Value) -> bool {
    value
        .as_object()
        .map(|obj| obj.contains_key("nodes") || obj.contains_key("links"))
        .unwrap_or(false)
}
fn looks_like_workflow_json(raw: &str) -> bool {
    raw.starts_with('{') || raw.starts_with('[')
}
fn resolve_workflow_file(raw: &str) -> Option<PathBuf> {
    let raw = raw.trim();
    if raw.is_empty() {
        return None;
    }
    let direct = PathBuf::from(raw);
    let mut candidates = Vec::new();
    if direct.is_absolute() {
        candidates.push(direct.clone());
    }
    candidates.push(direct);
    candidates.push(PathResolver::resolve(raw));
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join(raw));
        candidates.push(cwd.join("app").join(raw));
        candidates.push(cwd.join("app").join("data").join(raw));
    }
    if let Some(data) = PathResolver::app_data_dir() {
        candidates.push(data.join(raw));
        candidates.push(data.join("app").join(raw));
    }
    let mut seen = HashSet::new();
    for candidate in candidates {
        if !seen.insert(candidate.clone()) {
            continue;
        }
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}
fn load_workflow_json(raw: &str) -> Result<Value, String> {
    let trimmed = raw.trim().trim_start_matches('\u{feff}').trim();
    if trimmed.is_empty() {
        return Err("IMAGE_WORKFLOW_EMPTY: the ComfyUI workflow setting is empty.".to_string());
    }
    let json_quoted = trimmed.starts_with('"') && trimmed.ends_with('"');
    let unquoted_owned = if json_quoted {
        serde_json::from_str::<String>(trimmed)
            .unwrap_or_else(|_| trimmed.trim_matches('"').to_string())
    } else {
        trimmed
            .strip_prefix('\'')
            .and_then(|s| s.strip_suffix('\''))
            .unwrap_or(trimmed)
            .to_string()
    };
    let unquoted = unquoted_owned.trim();
    if looks_like_workflow_json(unquoted) {
        return parse_workflow_json(unquoted);
    }
    let path = resolve_workflow_file(unquoted).ok_or_else(|| {
        format!(
            "IMAGE_WORKFLOW_FILE_NOT_FOUND: \"{unquoted}\". Pick the workflow file again \
             (File -> Export Workflow (API)) or paste its JSON directly."
        )
    })?;
    let content = std::fs::read_to_string(&path).map_err(|e| {
        format!(
            "IMAGE_WORKFLOW_READ_FAILED: {}: {e}",
            path.to_string_lossy()
        )
    })?;
    parse_workflow_json(content.trim_start_matches('\u{feff}'))
}
fn normalize_workflow_value(mut value: Value) -> Result<Value, String> {
    if is_comfyui_ui_format(&value) {
        return Err(
            "IMAGE_WORKFLOW_UI_FORMAT: this is a normal UI workflow, not an API workflow. \
             In ComfyUI use File -> Export Workflow (API) (enable Dev Mode if the item is \
             hidden), then retry."
                .to_string(),
        );
    }
    let top_is_node = value
        .as_object()
        .map(|obj| {
            obj.values()
                .any(|v| v.get("class_type").is_some() || v.get("inputs").is_some())
        })
        .unwrap_or(false);
    if !top_is_node {
        if let Some(inner) = value
            .as_object()
            .and_then(|obj| obj.get("prompt").or_else(|| obj.get("workflow")))
        {
            if inner.is_object() {
                value = inner.clone();
            }
        }
    }
    let Some(obj) = value.as_object() else {
        return Err(
            "IMAGE_WORKFLOW_INVALID: the workflow must be a JSON object keyed by node id."
                .to_string(),
        );
    };
    if obj.is_empty() {
        return Err("IMAGE_WORKFLOW_INVALID: the workflow contains no nodes.".to_string());
    }
    let node_like = obj
        .values()
        .filter(|v| v.get("class_type").is_some() || v.get("inputs").is_some())
        .count();
    if node_like == 0 {
        return Err(
            "IMAGE_WORKFLOW_INVALID: no node has class_type/inputs. Export it with \
             File -> Export Workflow (API), not File -> Save."
                .to_string(),
        );
    }
    Ok(value)
}
fn parse_workflow_json(raw: &str) -> Result<Value, String> {
    let parsed: Value = serde_json::from_str(raw).map_err(|e| {
        format!(
            "IMAGE_WORKFLOW_BAD_JSON: {e}. Export the ComfyUI graph with \
             File -> Export Workflow (API) or the older Save (API Format)."
        )
    })?;
    normalize_workflow_value(parsed)
}
fn comfy_error_detail(body: &str) -> String {
    let Ok(value) = serde_json::from_str::<Value>(body) else {
        return body.chars().take(800).collect();
    };
    let mut parts: Vec<String> = Vec::new();
    if let Some(error) = value.get("error") {
        if let Some(message) = error.get("message").and_then(Value::as_str) {
            parts.push(message.to_string());
        } else if let Some(message) = error.as_str() {
            parts.push(message.to_string());
        } else {
            parts.push(error.to_string());
        }
        if let Some(details) = error
            .get("details")
            .and_then(Value::as_str)
            .filter(|d| !d.is_empty())
        {
            parts.push(format!("details: {details}"));
        }
    }
    if let Some(node_errors) = value.get("node_errors").and_then(Value::as_object) {
        for (id, node_error) in node_errors {
            let class = node_error
                .get("class_type")
                .and_then(Value::as_str)
                .unwrap_or("node");
            let mut reasons = Vec::new();
            if let Some(errors) = node_error.get("errors").and_then(Value::as_array) {
                for error in errors {
                    let message = error.get("message").and_then(Value::as_str).unwrap_or("");
                    let details = error.get("details").and_then(Value::as_str).unwrap_or("");
                    if details.is_empty() {
                        reasons.push(message.to_string());
                    } else {
                        reasons.push(format!("{message} ({details})"));
                    }
                }
            }
            if !reasons.is_empty() {
                parts.push(format!("node {id} [{class}]: {}", reasons.join("; ")));
            }
        }
    }
    let text = if parts.is_empty() {
        body.to_string()
    } else {
        parts.join(" | ")
    };
    text.chars().take(1200).collect()
}
pub struct ImageGeneratorService;
impl ImageGeneratorService {
    pub fn clamp_to_multiple_of_64(val: u32) -> u32 {
        let min_val = val.max(64);
        let rem = min_val % 64;
        if rem == 0 {
            min_val
        } else if rem >= 32 {
            min_val + (64 - rem)
        } else {
            (min_val - rem).max(64)
        }
    }
    pub fn resolve_image_path(char_name: &str) -> (PathBuf, String) {
        let timestamp = chrono::Utc::now().format("%Y%m%d_%H%M%S_%6f").to_string();
        let filename = format!("img_{}.png", timestamp);
        let safe_name = PathResolver::unique_stem(char_name);
        let rel_path = format!("app/data/generated_images/{}/{}", safe_name, filename);
        let full_path = PathResolver::resolve_write(&rel_path);
        (full_path, rel_path)
    }
    pub fn compose_prompt(prefix: Option<&str>, scene: &str) -> String {
        let scene = scene.trim();
        let effective = prefix.map(str::trim).filter(|p| !p.is_empty()).unwrap_or(DEFAULT_PREFIX);
        if effective.is_empty() {
            return scene.to_string();
        }
        format!("{effective}, {scene}")
    }
    pub fn effective_negative(requested: Option<&str>) -> String {
        requested
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(DEFAULT_NEGATIVE)
            .to_string()
    }
    pub fn resolve_provider(requested: Option<&str>) -> Result<String, String> {
        let raw = requested.unwrap_or("Automatic1111").trim();
        let norm: String = raw
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .collect::<String>()
            .to_ascii_lowercase();
        match norm.as_str() {
            "" | "automatic1111" | "a1111" | "sdwebui" | "forge" | "webui" => {
                Ok("Automatic1111".to_string())
            }
            "comfyui" | "comfy" => Ok("ComfyUI".to_string()),
            other => {
                let _ = other;
                Err(format!(
                    "IMAGE_PROVIDER_UNSUPPORTED: \"{raw}\" (this build supports Automatic1111 and ComfyUI)"
                ))
            }
        }
    }
    pub fn clean_base_url(raw: &str, default_port: u16) -> Result<String, String> {
        let trimmed = raw.trim().trim_end_matches('/');
        if trimmed.is_empty() {
            return Ok(format!("http://127.0.0.1:{default_port}"));
        }
        const SUFFIXES: &[&str] = &[
            "/sdapi/v1/txt2img",
            "/sdapi/v1/img2img",
            "/sdapi/v1",
            "/sdapi",
            "/txt2img",
            "/prompt",
            "/object_info",
            "/object_info/CheckpointLoaderSimple",
            "/view",
            "/history",
        ];
        let mut base = trimmed.to_string();
        let mut sorted: Vec<&str> = SUFFIXES.to_vec();
        sorted.sort_by_key(|s| std::cmp::Reverse(s.len()));
        'outer: loop {
            for suffix in &sorted {
                if let Some(stripped) = base.strip_suffix(suffix) {
                    base = stripped.trim_end_matches('/').to_string();
                    continue 'outer;
                }
            }
            break;
        }
        if base.is_empty() {
            return Err(format!("IMAGE_API_URL_EMPTY: no base URL (tried default :{default_port})"));
        }
        if !(base.starts_with("http://") || base.starts_with("https://")) {
            if base.contains("://") {
                return Err(format!(
                    "IMAGE_API_URL_INVALID: {base} — expected an http(s) URL"
                ));
            }
            base = format!("http://{base}");
        }
        Ok(base)
    }
    fn headers(api_key: Option<&str>) -> reqwest::header::HeaderMap {
        let mut map = reqwest::header::HeaderMap::new();
        map.insert(
            reqwest::header::CONTENT_TYPE,
            reqwest::header::HeaderValue::from_static("application/json"),
        );
        if let Some(key) = api_key.map(str::trim).filter(|k| !k.is_empty()) {
            if let Ok(value) = reqwest::header::HeaderValue::from_str(&format!("Bearer {key}")) {
                map.insert(reqwest::header::AUTHORIZATION, value);
            }
        }
        map
    }
    fn client() -> Result<reqwest::Client, String> {
        reqwest::Client::builder()
            .timeout(TIMEOUT_LOCAL)
            .user_agent(concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION"), " ImageGen"))
            .build()
            .map_err(|e| format!("IMAGE_CLIENT_FAILED: {e}"))
    }
    pub fn a1111_payload(
        prompt: &str,
        negative: &str,
        width: u32,
        height: u32,
        steps: u32,
        cfg: f32,
        seed: i64,
        sampler: &str,
    ) -> Value {
        json!({
            "prompt": prompt,
            "negative_prompt": negative,
            "width": width,
            "height": height,
            "steps": steps,
            "sampler_name": sampler,
            "sampler_index": sampler,
            "cfg_scale": cfg,
            "seed": seed,
        })
    }
    async fn generate_a1111(
        api_url: &str,
        payload: &Value,
        api_key: Option<&str>,
    ) -> Result<(Vec<u8>, i64), String> {
        let url = format!("{}/sdapi/v1/txt2img", api_url.trim_end_matches('/'));
        AppLogger::info("image", &format!("A1111: POST {}", host_of(&url)));
        if let Ok(client) = Self::client() {
            let opts_url = format!("{}/sdapi/v1/options", api_url.trim_end_matches('/'));
            if let Ok(opts) = client
                .get(&opts_url)
                .headers(Self::headers(api_key))
                .send()
                .await
            {
                if let Ok(opts_json) = opts.json::<Value>().await {
                    let ckpt = opts_json
                        .get("sd_model_checkpoint")
                        .and_then(|v| v.as_str())
                        .unwrap_or("?");
                    let vae = opts_json
                        .get("sd_vae")
                        .and_then(|v| v.as_str())
                        .unwrap_or("?");
                    AppLogger::info(
                        "image",
                        &format!("A1111 loaded: checkpoint={ckpt} vae={vae}"),
                    );
                }
            }
        }
        let resp = Self::client()?
            .post(&url)
            .headers(Self::headers(api_key))
            .json(payload)
            .send()
            .await
            .map_err(|e| {
                format!(
                    "IMAGE_BACKEND_UNREACHABLE: {e} — is Automatic1111 running at {}?",
                    host_of(&url)
                )
            })?;
        let status = resp.status();
        if !status.is_success() {
            let body = resp.text().await.unwrap_or_default();
            return Err(format!(
                "IMAGE_BACKEND_HTTP_{}: {} — {}",
                status.as_u16(),
                host_of(&url),
                body.chars().take(300).collect::<String>()
            ));
        }
        let data: Value = resp
            .json()
            .await
            .map_err(|e| format!("IMAGE_BACKEND_BAD_JSON: {e}"))?;
        let images = data
            .get("images")
            .and_then(|v| v.as_array())
            .ok_or("IMAGE_BACKEND_NO_IMAGES: the response has no `images` array")?;
        let first = images
            .first()
            .and_then(|v| v.as_str())
            .ok_or("IMAGE_BACKEND_EMPTY: `images` is empty (A1111 returns nothing when the prompt is rejected by NSFW filters)")?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(first.trim())
            .map_err(|e| format!("IMAGE_BACKEND_BAD_BASE64: {e}"))?;
        let seed = data
            .get("parameters")
            .and_then(|p| p.get("seed"))
            .and_then(|s| s.as_i64())
            .unwrap_or(A1111_RANDOM_SEED);
        let params = data.get("parameters");
        let pstr = |k: &str| {
            params
                .and_then(|p| p.get(k))
                .map(|v| {
                    v.as_str()
                        .map(str::to_string)
                        .unwrap_or_else(|| v.to_string())
                })
                .unwrap_or_else(|| "?".to_string())
        };
        AppLogger::info(
            "image",
            &format!(
                "A1111 ran: sampler={} steps={} size={}x{} cfg={} seed={}",
                pstr("sampler_name"),
                pstr("steps"),
                pstr("width"),
                pstr("height"),
                pstr("cfg_scale"),
                seed
            ),
        );
        Ok((bytes, seed))
    }
    pub fn default_comfyui_workflow(
        ckpt: &str,
        prompt: &str,
        negative: &str,
        width: u32,
        height: u32,
        steps: u32,
        cfg: f32,
        seed: i64,
    ) -> Value {
        json!({
            "4": { "class_type": "CheckpointLoaderSimple", "inputs": { "ckpt_name": ckpt } },
            "5": { "class_type": "EmptyLatentImage", "inputs": { "width": width, "height": height, "batch_size": 1 } },
            "6": { "class_type": "CLIPTextEncode", "inputs": { "clip": ["4", 1], "text": prompt } },
            "7": { "class_type": "CLIPTextEncode", "inputs": { "clip": ["4", 1], "text": negative } },
            "3": { "class_type": "KSampler", "inputs": {
                     "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0],
                     "latent_image": ["5", 0], "seed": seed, "steps": steps, "cfg": cfg,
                     "sampler_name": "euler_ancestral", "scheduler": "normal", "denoise": 1.0 } },
            "8": { "class_type": "VAEDecode", "inputs": { "samples": ["3", 0], "vae": ["4", 2] } },
            "9": { "class_type": "SaveImage", "inputs": { "filename_prefix": "SoW_Generation", "images": ["8", 0] } },
        })
    }
    pub fn patch_comfyui_workflow(
        graph: &mut Value,
        prompt: &str,
        negative: &str,
        seed: i64,
        override_params: bool,
        steps: u32,
        width: u32,
        height: u32,
    ) -> Result<(), String> {
        let nodes = graph
            .as_object_mut()
            .ok_or("IMAGE_WORKFLOW_INVALID: the workflow must be a JSON object keyed by node id")?;
        if nodes.is_empty() {
            return Err("IMAGE_WORKFLOW_INVALID: the workflow contains no nodes.".to_string());
        }
        let sampler_ids: Vec<String> = nodes
            .iter()
            .filter(|(_, node)| is_comfyui_sampler(node))
            .map(|(id, _)| id.clone())
            .collect();
        let mut positive: HashSet<String> = HashSet::new();
        let mut negative_ids: HashSet<String> = HashSet::new();
        for sampler_id in &sampler_ids {
            let Some(inputs) = nodes
                .get(sampler_id)
                .and_then(|node| node.get("inputs"))
                .and_then(Value::as_object)
            else {
                continue;
            };
            for (key, value) in inputs {
                if !value.is_array() {
                    continue;
                }
                let key_lower = key.to_ascii_lowercase();
                let polarity = if key_lower.contains("positive") {
                    Some(true)
                } else if key_lower.contains("negative") {
                    Some(false)
                } else {
                    None
                };
                collect_clip_targets(
                    nodes,
                    value,
                    polarity,
                    &mut positive,
                    &mut negative_ids,
                    0,
                );
            }
        }
        let clip_ids: Vec<String> = nodes
            .iter()
            .filter(|(_, node)| clip_has_text_input(node))
            .map(|(id, _)| id.clone())
            .collect();
        let mut unresolved: Vec<String> = Vec::new();
        for id in &clip_ids {
            let text = if negative_ids.contains(id) {
                Some(negative)
            } else if positive.contains(id) {
                Some(prompt)
            } else {
                unresolved.push(id.clone());
                None
            };
            if let Some(text) = text {
                if let Some(node) = nodes.get_mut(id) {
                    apply_clip_text(node, text);
                }
            }
        }
        let unresolved_len = unresolved.len();
        for (index, id) in unresolved.iter().enumerate() {
            let title = nodes
                .get(id)
                .and_then(|node| node.get("_meta"))
                .and_then(|meta| meta.get("title"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_ascii_lowercase();
            let title_is_negative = COMFYUI_NEGATIVE_MARKERS
                .iter()
                .any(|marker| title.contains(marker));
            let is_negative = title_is_negative || (unresolved_len == 2 && index == 1);
            let text = if is_negative { negative } else { prompt };
            if let Some(node) = nodes.get_mut(id) {
                apply_clip_text(node, text);
            }
        }
        for node in nodes.values_mut() {
            let Some(inputs) = node.get_mut("inputs").and_then(Value::as_object_mut) else {
                continue;
            };
            if inputs.contains_key("seed") {
                inputs.insert("seed".to_string(), json!(seed));
            }
            if inputs.contains_key("noise_seed") {
                inputs.insert("noise_seed".to_string(), json!(seed));
            }
        }
        if override_params {
            for node in nodes.values_mut() {
                let class = comfy_class_type(node).to_string();
                let Some(inputs) = node.get_mut("inputs").and_then(Value::as_object_mut) else {
                    continue;
                };
                if (class.contains("Sampler") || class.contains("Scheduler"))
                    && inputs.contains_key("steps")
                {
                    inputs.insert("steps".to_string(), json!(steps));
                }
                let is_latent = COMFYUI_LATENT_CLASSES.contains(&class.as_str())
                    || (class.starts_with("Empty") && class.contains("Latent"));
                if is_latent {
                    if inputs.contains_key("width") {
                        inputs.insert("width".to_string(), json!(width));
                    }
                    if inputs.contains_key("height") {
                        inputs.insert("height".to_string(), json!(height));
                    }
                }
            }
        }
        Ok(())
    }
    pub fn pick_checkpoint(available: &[String], wanted: Option<&str>) -> Option<String> {
        let want = wanted.map(str::trim).filter(|w| !w.is_empty());
        if let Some(w) = want {
            if let Some(hit) = available.iter().find(|c| c.contains(w)) {
                return Some(hit.clone());
            }
        }
        available
            .iter()
            .find(|c| {
                let lower = c.to_ascii_lowercase();
                !lower.contains("inpaint") && !lower.contains("depth")
            })
            .or_else(|| available.first())
            .cloned()
    }
    async fn comfy_checkpoints(
        client: &reqwest::Client,
        api_url: &str,
        api_key: Option<&str>,
    ) -> Result<Vec<String>, String> {
        let url = format!("{}/object_info/CheckpointLoaderSimple", api_url.trim_end_matches('/'));
        let req = client.get(&url).headers(Self::headers(api_key));
        let data: Value = req
            .send()
            .await
            .map_err(|e| format!("COMFY_OBJECT_INFO_UNREACHABLE: {e} — is ComfyUI running at {}?", host_of(&url)))?
            .json()
            .await
            .map_err(|e| format!("COMFY_OBJECT_INFO_BAD_JSON: {e}"))?;
        Ok(data
            .get("CheckpointLoaderSimple")
            .and_then(|n| n.get("input"))
            .and_then(|i| i.get("required"))
            .and_then(|r| r.get("ckpt_name"))
            .and_then(|c| c.as_array())
            .map(|a| a.first().and_then(|v| v.as_array()).cloned().unwrap_or_default())
            .unwrap_or_default()
            .into_iter()
            .filter_map(|v| v.as_str().map(|s| s.to_string()))
            .collect())
    }
    async fn generate_comfyui(
        api_url: &str,
        graph: &Value,
        api_key: Option<&str>,
    ) -> Result<(Vec<u8>, i64), String> {
        let client = Self::client()?;
        let base = api_url.trim_end_matches('/');
        let client_id = format!("sow_{}", Self::random_client_suffix());
        let prompt_url = format!("{base}/prompt");
        AppLogger::info("image", &format!("ComfyUI: POST {}", host_of(&prompt_url)));
        let response = client
            .post(&prompt_url)
            .headers(Self::headers(api_key))
            .json(&json!({ "prompt": graph, "client_id": client_id }))
            .send()
            .await
            .map_err(|e| {
                format!(
                    "COMFY_UNREACHABLE: {e} — is ComfyUI running at {}?",
                    host_of(&prompt_url)
                )
            })?;
        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|e| format!("COMFY_QUEUE_READ_FAILED: {e}"))?;
        if !status.is_success() {
            return Err(format!(
                "COMFY_HTTP_{}: {} — {}",
                status.as_u16(),
                host_of(&prompt_url),
                comfy_error_detail(&body)
            ));
        }
        let queued: Value = serde_json::from_str(&body)
            .map_err(|e| format!("COMFY_QUEUE_BAD_JSON: {e}; body: {}", body.chars().take(400).collect::<String>()))?;
        let has_node_errors = queued
            .get("node_errors")
            .and_then(Value::as_object)
            .map(|errors| !errors.is_empty())
            .unwrap_or(false);
        let has_error = queued
            .get("error")
            .map(|error| !error.is_null())
            .unwrap_or(false);
        if has_error || has_node_errors {
            return Err(format!(
                "COMFY_REJECTED: {}",
                comfy_error_detail(&body)
            ));
        }
        let prompt_id = queued
            .get("prompt_id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                format!(
                    "COMFY_NO_PROMPT_ID: the queue response had no prompt_id. Body: {}",
                    body.chars().take(400).collect::<String>()
                )
            })?
            .to_string();
        let history_url = format!("{base}/history/{prompt_id}");
        let mut image_ref: Option<Value> = None;
        let mut last_seen: Option<Value> = None;
        for _ in 0..COMFY_POLL_ATTEMPTS {
            tokio::time::sleep(COMFY_POLL_INTERVAL).await;
            let get = client.get(&history_url).headers(Self::headers(api_key));
            let history: Value = get
                .send()
                .await
                .map_err(|e| format!("COMFY_HISTORY_UNREACHABLE: {e}"))?
                .json()
                .await
                .map_err(|e| format!("COMFY_HISTORY_BAD_JSON: {e}"))?;
            if let Some(entry) = history.get(&prompt_id) {
                last_seen = Some(entry.clone());
                if let Some(outputs) = entry.get("outputs").and_then(|o| o.as_object()) {
                    for node in outputs.values() {
                        if let Some(images) = node.get("images").and_then(|i| i.as_array()) {
                            if let Some(first) = images.first() {
                                image_ref = Some(first.clone());
                                break;
                            }
                        }
                    }
                    if image_ref.is_some() {
                        break;
                    }
                }
                if let Some(status) = entry.get("status").and_then(|s| s.get("status_str")) {
                    let s = status.as_str().unwrap_or("");
                    if s == "error" {
                        return Err(format!(
                            "COMFY_NODE_ERROR: {}",
                            entry
                                .get("status")
                                .map(|v| v.to_string().chars().take(300).collect::<String>())
                                .unwrap_or_default()
                        ));
                    }
                }
            }
        }
        let image_ref = image_ref.ok_or_else(|| {
            let detail = last_seen
                .map(|v| v.to_string().chars().take(200).collect::<String>())
                .unwrap_or_else(|| "no history entry".to_string());
            format!(
                "COMFY_TIMEOUT: no image after {}s of polling (last history: {detail})",
                (COMFY_POLL_ATTEMPTS as u64) * COMFY_POLL_INTERVAL.as_secs()
            )
        })?;
        let filename = image_ref
            .get("filename")
            .and_then(|v| v.as_str())
            .ok_or("COMFY_NO_FILENAME: the history image entry has no filename")?;
        let subfolder = image_ref.get("subfolder").and_then(|v| v.as_str()).unwrap_or("");
        let kind = image_ref.get("type").and_then(|v| v.as_str()).unwrap_or("output");
        let view_url = format!(
            "{base}/view?filename={}&subfolder={}&type={}",
            urlencode(filename),
            urlencode(subfolder),
            urlencode(kind)
        );
        let get = client.get(&view_url).headers(Self::headers(api_key));
        let resp = get
            .send()
            .await
            .map_err(|e| format!("COMFY_VIEW_UNREACHABLE: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("COMFY_VIEW_HTTP_{}", resp.status().as_u16()));
        }
        if let Some(len) = resp.content_length() {
            if len as usize > MAX_GENERATED_BYTES {
                return Err(format!("COMFY_IMAGE_TOO_LARGE: {len} bytes"));
            }
        }
        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("COMFY_VIEW_READ_FAILED: {e}"))?;
        if bytes.len() > MAX_GENERATED_BYTES {
            return Err(format!("COMFY_IMAGE_TOO_LARGE: {} bytes", bytes.len()));
        }
        let seed = graph
            .get("3")
            .and_then(|n| n.get("inputs"))
            .and_then(|i| i.get("seed"))
            .and_then(|s| s.as_i64())
            .or_else(|| {
                graph
                    .get("3")
                    .and_then(|n| n.get("inputs"))
                    .and_then(|i| i.get("noise_seed"))
                    .and_then(|s| s.as_i64())
            })
            .unwrap_or(-1);
        Ok((bytes.to_vec(), seed))
    }
    pub fn random_comfy_seed() -> i64 {
        use std::time::{SystemTime, UNIX_EPOCH};
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.subsec_nanos() as u64 ^ d.as_secs())
            .unwrap_or(0);
        let mixed = nanos
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .rotate_left(31)
            .wrapping_add(std::process::id() as u64);
        (mixed % (COMFY_SEED_MAX as u64)) as i64 + 1
    }
    fn random_client_suffix() -> u32 {
        use std::time::{SystemTime, UNIX_EPOCH};
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.subsec_nanos())
            .unwrap_or(0);
        1000 + (nanos % 9000)
    }
    pub async fn generate(request: ImageGenRequest) -> Result<ImageGenResponse, String> {
        let scene = request.prompt.trim().to_string();
        if scene.is_empty() {
            return Err("IMAGE_PROMPT_EMPTY".to_string());
        }
        if request.character_name.trim().is_empty() {
            return Err("IMAGE_NO_CHARACTER: image generation is per-character".to_string());
        }
        let provider = Self::resolve_provider(request.provider.as_deref())?;
        let prompt = Self::compose_prompt(request.prefix_prompt.as_deref(), &scene);
        let negative = Self::effective_negative(request.negative_prompt.as_deref());
        let width = Self::clamp_to_multiple_of_64(request.width.unwrap_or(DEFAULT_WIDTH));
        let height = Self::clamp_to_multiple_of_64(request.height.unwrap_or(DEFAULT_HEIGHT));
        let steps = request.steps.unwrap_or(DEFAULT_STEPS).clamp(1, 150);
        let cfg = request.cfg_scale.unwrap_or(DEFAULT_CFG).clamp(1.0, 30.0);
        let (api_url, bytes, used_seed) = match provider.as_str() {
            "Automatic1111" => {
                let base = Self::clean_base_url(
                    request.api_url.as_deref().unwrap_or(""),
                    7860,
                )?;
                let sampler = request
                    .sampler_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Euler a");
                let seed = match request.seed {
                    Some(s) if s >= 0 => s,
                    _ => A1111_RANDOM_SEED,
                };
                let payload = Self::a1111_payload(
                    &prompt, &negative, width, height, steps, cfg, seed, sampler,
                );
                let (bytes, used_seed) =
                    Self::generate_a1111(&base, &payload, request.api_key.as_deref()).await?;
                (base, bytes, used_seed)
            }
            "ComfyUI" => {
                let base = Self::clean_base_url(request.api_url.as_deref().unwrap_or(""), 8188)?;
                let seed = match request.seed {
                    Some(s) if s > 0 => s.min(COMFY_SEED_MAX),
                    _ => Self::random_comfy_seed(),
                };
                let graph = match request.workflow_json.as_deref().map(str::trim).filter(|w| !w.is_empty()) {
                    Some(raw) => {
                        let mut parsed = load_workflow_json(raw)?;
                        Self::patch_comfyui_workflow(
                            &mut parsed,
                            &prompt,
                            &negative,
                            seed,
                            request.override_params.unwrap_or(true),
                            steps,
                            width,
                            height,
                        )?;
                        parsed
                    }
                    None => {
                        let client = Self::client()?;
                        let available =
                            Self::comfy_checkpoints(&client, &base, request.api_key.as_deref()).await?;
                        if available.is_empty() {
                            return Err(format!(
                                "COMFY_NO_CHECKPOINTS: ComfyUI at {} reports no checkpoints. \
                                 Put a .safetensors model in models/checkpoints.",
                                host_of(&base)
                            ));
                        }
                        let ckpt = Self::pick_checkpoint(&available, request.checkpoint.as_deref())
                            .ok_or("COMFY_NO_CHECKPOINTS: no usable checkpoint")?;
                        Self::default_comfyui_workflow(
                            &ckpt, &prompt, &negative, width, height, steps, cfg, seed,
                        )
                    }
                };
                let (bytes, used_seed) =
                    Self::generate_comfyui(&base, &graph, request.api_key.as_deref()).await?;
                (base, bytes, used_seed)
            }
            other => return Err(format!("IMAGE_PROVIDER_UNSUPPORTED: {other}")),
        };
        if bytes.len() < 8 {
            return Err(format!(
                "IMAGE_BACKEND_TOO_SMALL: {} bytes — that is not an image",
                bytes.len()
            ));
        }
        if Self::sniff_image_kind(&bytes).is_none() {
            return Err(format!(
                "IMAGE_BACKEND_NOT_AN_IMAGE: {} leading bytes are not a known image header \
                 (the backend may have returned an error page)",
                bytes.len().min(8)
            ));
        }
        let (full_path, rel_path) = Self::resolve_image_path(&request.character_name);
        PathResolver::ensure_parent_dir(&full_path).map_err(|e| e.to_string())?;
        crate::services::storage::StorageService::atomic_write_bytes(&full_path, &bytes)
            .map_err(|e| format!("IMAGE_WRITE_FAILED: {e}"))?;
        AppLogger::info(
            "image",
            &format!(
                "Image written for provider {provider} ({} bytes, seed {used_seed}) to {}",
                bytes.len(),
                host_of(&api_url)
            ),
        );
        Ok(ImageGenResponse {
            relative_path: rel_path.clone(),
            full_path: full_path.to_string_lossy().replace('\\', "/"),
            byte_size: bytes.len(),
            prompt_sent: prompt,
            provider,
            seed: used_seed,
        })
    }
    pub fn sniff_image_kind(bytes: &[u8]) -> Option<&'static str> {
        if bytes.len() >= 8 && &bytes[0..8] == [137, 80, 78, 71, 13, 10, 26, 10] {
            return Some("png");
        }
        if bytes.len() >= 3 && &bytes[0..3] == [0xFF, 0xD8, 0xFF] {
            return Some("jpg");
        }
        if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
            return Some("gif");
        }
        if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
            return Some("webp");
        }
        if bytes.len() >= 2 && &bytes[0..2] == b"BM" {
            return Some("bmp");
        }
        None
    }
    fn url_targets_private_host(url: &str) -> bool {
        use std::net::{IpAddr, ToSocketAddrs};
        let Some(rest) = url
            .strip_prefix("http://")
            .or_else(|| url.strip_prefix("https://"))
        else {
            return true;
        };
        let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
        let host_raw = authority.rsplit('@').next().unwrap_or(authority);
        let host = if host_raw.starts_with('[') {
            host_raw.split(']').next().unwrap_or(host_raw).trim_start_matches('[')
        } else {
            host_raw.split(':').next().unwrap_or(host_raw)
        }
        .trim()
        .to_ascii_lowercase();
        if host.is_empty() {
            return true;
        }
        if host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") {
            return true;
        }
        let private_ip = |ip: IpAddr| -> bool {
            match ip {
                IpAddr::V4(v4) => {
                    v4.is_loopback()
                        || v4.is_private()
                        || v4.is_link_local()
                        || v4.is_unspecified()
                        || v4.octets()[0] == 0
                }
                IpAddr::V6(v6) => {
                    v6.is_loopback()
                        || v6.is_unspecified()
                        || v6.is_unique_local()
                        || v6.is_unicast_link_local()
                }
            }
        };
        if let Ok(ip) = host.parse::<IpAddr>() {
            return private_ip(ip);
        }
        match (host.as_str(), 80u16).to_socket_addrs() {
            Ok(addrs) => addrs.into_iter().any(|addr| private_ip(addr.ip())),
            Err(_) => false,
        }
    }

    fn message_image_cache_path(url: &str) -> PathBuf {
        let mut hasher = Md5::new();
        hasher.update(url.as_bytes());
        let digest = format!("{:x}", hasher.finalize());
        PathResolver::resolve_write(&format!("app/data/cache/message_images/{}", digest))
    }
    pub async fn fetch_message_image(url: &str) -> Result<String, String> {
        let t = url.trim();
        if !(t.starts_with("http://") || t.starts_with("https://")) {
            return Err("MESSAGE_IMAGE_URL_INVALID: expected an http(s) image link.".to_string());
        }
        if Self::url_targets_private_host(t) {
            return Err("MESSAGE_IMAGE_URL_BLOCKED: local/private network links are not allowed.".to_string());
        }
        let cache = Self::message_image_cache_path(t);
        if cache.is_file() {
            if let Ok(bytes) = std::fs::read(&cache) {
                if Self::sniff_image_kind(&bytes).is_some() {
                    return Ok(cache.to_string_lossy().replace('\\', "/"));
                }
            }
            let _ = std::fs::remove_file(&cache);
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .connect_timeout(std::time::Duration::from_secs(10))
            .build()
            .map_err(|e| e.to_string())?;
        let mut resp = client
            .get(t)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .header("Accept", "image/*")
            .send()
            .await
            .map_err(|e| format!("Image download failed: {}. Check the link.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Image download returned HTTP {}.", resp.status()));
        }
        if let Some(ct) = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
        {
            let low = ct.to_ascii_lowercase();
            let imageish = low.contains("image/") || low.contains("octet-stream");
            let clearly_page = low.contains("text/")
                || low.contains("html")
                || low.contains("json")
                || low.contains("javascript")
                || low.contains("xml");
            if !imageish && clearly_page {
                return Err(
                    "MESSAGE_IMAGE_NOT_IMAGE: link serves a document, not image bytes.".to_string(),
                );
            }
        }
        if let Some(len) = resp.content_length() {
            if len > MAX_MESSAGE_IMAGE_BYTES as u64 {
                return Err("MESSAGE_IMAGE_TOO_LARGE: refusing files over 15 MB.".to_string());
            }
        }
        let mut bytes: Vec<u8> = Vec::new();
        loop {
            match resp
                .chunk()
                .await
                .map_err(|e| format!("Image download failed: {}", e))?
            {
                None => break,
                Some(c) => {
                    bytes.extend_from_slice(&c);
                    if bytes.len() > MAX_MESSAGE_IMAGE_BYTES {
                        return Err(
                            "MESSAGE_IMAGE_TOO_LARGE: refusing files over 15 MB.".to_string()
                        );
                    }
                }
            }
        }
        if Self::sniff_image_kind(&bytes).is_none() {
            return Err(
                "MESSAGE_IMAGE_NOT_IMAGE: link did not return image bytes.".to_string(),
            );
        }
        if PathResolver::ensure_parent_dir(&cache).is_ok() {
            let _ = std::fs::write(&cache, &bytes);
        }
        Ok(cache.to_string_lossy().replace('\\', "/"))
    }
}
fn urlencode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}
