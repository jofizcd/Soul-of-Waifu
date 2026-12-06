use crate::models::{ImageGenRequest, ImageGenResponse};
use crate::services::image_gen::ImageGeneratorService;
use crate::services::{AppLogger, PathResolver};
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedImageEntry {
    pub relative_path: String,
    pub absolute_path: String,
    pub file_name: String,
    pub modified_ms: u64,
    pub byte_size: u64,
}
#[tauri::command]
pub fn list_generated_images(character_name: String) -> Result<Vec<GeneratedImageEntry>, String> {
    let stem = PathResolver::unique_stem(&character_name);
    let dir = PathResolver::resolve_write(&format!("app/data/generated_images/{stem}"));
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out: Vec<GeneratedImageEntry> = Vec::new();
    let read = std::fs::read_dir(&dir).map_err(|e| format!("IMAGE_LIST: {}", e))?;
    for entry in read.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp") {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("image")
            .to_string();
        out.push(GeneratedImageEntry {
            relative_path: format!("generated_images/{stem}/{file_name}"),
            absolute_path: path.to_string_lossy().replace('\\', "/"),
            file_name,
            modified_ms,
            byte_size: meta.len(),
        });
    }
    out.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    out.truncate(200);
    Ok(out)
}
#[tauri::command]
pub fn delete_generated_image(character_name: String, relative: String) -> Result<(), String> {
    let full = resolve_generated_image(character_name, relative)?;
    std::fs::remove_file(full).map_err(|e| format!("IMAGE_DELETE: {}", e))
}
#[tauri::command]
pub fn resolve_generated_image(character_name: String, relative: String) -> Result<String, String> {
    let rel = relative.trim().replace('\\', "/");
    if rel.is_empty() {
        return Err("IMAGE_PATH_EMPTY".to_string());
    }
    if rel.starts_with('/') || rel.contains(':') {
        return Err("IMAGE_PATH_NOT_RELATIVE: only a path inside the character folder is allowed".to_string());
    }
    if rel.split('/').any(|seg| seg == "..") {
        return Err("IMAGE_PATH_TRAVERSAL: `..` is not allowed in a stored image path".to_string());
    }
    let stem = PathResolver::unique_stem(&character_name);
    let candidates = if rel.starts_with("generated_images/") {
        vec![
            format!("app/data/generated_images/{stem}/{}", rel.trim_start_matches("generated_images/")),
            format!("app/data/{rel}"),
            rel.clone(),
        ]
    } else if rel.starts_with(&format!("app/data/generated_images/{stem}/")) {
        vec![rel.clone()]
    } else {
        vec![
            format!("app/data/generated_images/{stem}/{rel}"),
            format!("app/data/{rel}"),
            rel.clone(),
        ]
    };
    for candidate in candidates {
        let full = PathResolver::resolve(&candidate);
        if full.is_file() {
            return Ok(full.to_string_lossy().replace('\\', "/"));
        }
    }
    Err(format!(
        "IMAGE_FILE_MISSING: no generated image for {rel} under app/data/generated_images/{stem}/"
    ))
}
#[tauri::command]
pub async fn download_message_image(url: String) -> Result<String, String> {
    let res = ImageGeneratorService::fetch_message_image(&url).await;
    AppLogger::op_err("image", &res);
    res
}
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn generate_image(
    prompt: String,
    character_name: String,
    provider: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    steps: Option<u32>,
    cfg_scale: Option<f32>,
    seed: Option<i64>,
    sampler_name: Option<String>,
    negative_prompt: Option<String>,
    prefix_prompt: Option<String>,
    api_url: Option<String>,
    api_key: Option<String>,
    checkpoint: Option<String>,
    workflow_json: Option<String>,
    override_params: Option<bool>,
    message_id: Option<String>,
) -> Result<ImageGenResponse, String> {
    AppLogger::info(
        "image",
        &format!(
            "Image generation started (provider {}, {}x{}, prompt {} chars).",
            provider.clone().unwrap_or_else(|| "default".into()),
            width.unwrap_or(0),
            height.unwrap_or(0),
            prompt.chars().count()
        ),
    );
    let req = ImageGenRequest {
        provider,
        prompt,
        negative_prompt,
        prefix_prompt,
        width,
        height,
        steps,
        cfg_scale,
        seed,
        sampler_name,
        api_url,
        api_key,
        checkpoint,
        workflow_json,
        override_params,
        character_name,
        message_id,
    };
    let res = ImageGeneratorService::generate(req).await;
    AppLogger::op_end("image", &res, |r| {
        format!(
            "Image generation done (provider {}, {} bytes, seed {}).",
            r.provider, r.byte_size, r.seed
        )
    });
    res
}
