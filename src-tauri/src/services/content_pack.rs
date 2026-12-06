use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use crate::services::path_resolver::PathResolver;

pub const CONTENT_PACK_EVENT: &str = "content-pack://progress";
pub const CONTENT_PACK_VERSION: &str = "v1";
pub const CONTENT_PACK_FILE: &str = "sow-models-v1.zip";
pub const CONTENT_PACK_SHA_FILE: &str = "sow-models-v1.zip.sha256";
pub const CONTENT_PACK_REPO: &str = "jofizcd/Soul-of-Waifu";
pub const CONTENT_PACK_ID: &str = "content-pack";
pub const CONTENT_PACK_TAG: &str = "content-pack-v1";

const REQUIRED_FILES: [&str; 8] = [
    "app/utils/multilingual-e5-base-ONNX/model_uint8.onnx",
    "app/utils/multilingual-e5-base-ONNX/tokenizer.json",
    "app/utils/bge-reranker-base-ONNX/model_uint8.onnx",
    "app/utils/bge-reranker-base-ONNX/tokenizer.json",
    "app/utils/ai_clients/detector/model_uint8.onnx",
    "app/utils/ai_clients/detector/tokenizer.json",
    "app/utils/ai_clients/detector/special_tokens_map.json",
    "app/utils/ai_clients/detector/tokenizer_config.json",
];

const ALLOWED_PREFIXES: [&str; 3] = [
    "app/utils/multilingual-e5-base-ONNX/",
    "app/utils/bge-reranker-base-ONNX/",
    "app/utils/ai_clients/detector/",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackStatus {
    pub installed: bool,
    pub missing: Vec<String>,
    pub pack_version: String,
    pub pack_file: String,
    pub pack_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentPackProgress {
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub message: String,
}

struct ActivePackDownload {
    cancel: Arc<AtomicBool>,
}

fn download_slot() -> &'static Mutex<Option<ActivePackDownload>> {
    static SLOT: OnceLock<Mutex<Option<ActivePackDownload>>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(None))
}

pub struct ContentPackService;

impl ContentPackService {
    pub fn pack_url() -> String {
        format!(
            "https://github.com/{}/releases/download/{}/{}",
            CONTENT_PACK_REPO, CONTENT_PACK_TAG, CONTENT_PACK_FILE
        )
    }

    fn sha_url() -> String {
        format!(
            "https://github.com/{}/releases/download/{}/{}",
            CONTENT_PACK_REPO, CONTENT_PACK_TAG, CONTENT_PACK_SHA_FILE
        )
    }

    pub fn status() -> ContentPackStatus {
        let missing: Vec<String> = REQUIRED_FILES
            .iter()
            .filter(|rel| !PathResolver::resolve(rel).is_file())
            .map(|rel| rel.to_string())
            .collect();
        ContentPackStatus {
            installed: missing.is_empty(),
            missing,
            pack_version: CONTENT_PACK_VERSION.to_string(),
            pack_file: CONTENT_PACK_FILE.to_string(),
            pack_url: Self::pack_url(),
        }
    }

    pub fn cancel_download() -> Result<(), String> {
        let slot = download_slot().lock().map_err(|e| e.to_string())?;
        match slot.as_ref() {
            Some(active) => {
                active.cancel.store(true, Ordering::Relaxed);
                Ok(())
            }
            None => Err("NO_ACTIVE_DOWNLOAD: nothing to cancel.".to_string()),
        }
    }

    fn emit(app: &Option<AppHandle>, stage: &str, downloaded: u64, total: u64, message: &str) {
        if let Some(handle) = app {
            let percent = if total > 0 {
                ((downloaded as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as u8
            } else {
                0
            };
            let _ = handle.emit(CONTENT_PACK_EVENT, ContentPackProgress {
                stage: stage.to_string(),
                downloaded,
                total,
                percent,
                message: message.to_string(),
            });
        }
    }

    fn http_client() -> Result<reqwest::Client, String> {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(3600))
            .connect_timeout(Duration::from_secs(20))
            .user_agent(concat!("Soul-of-Waifu-ModelsHub/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| format!("HTTP client init failed: {}", e))
    }

    async fn download_to_file(
        client: &reqwest::Client,
        url: &str,
        dest: &Path,
        app: &Option<AppHandle>,
        cancel: &Arc<AtomicBool>,
    ) -> Result<u64, String> {
        let mut resp = client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("Content pack download failed: {}. Check internet connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Content pack download returned HTTP {} for {}", resp.status(), CONTENT_PACK_FILE));
        }
        let total = resp.content_length().unwrap_or(0);
        {
            use tokio::io::AsyncWriteExt;
            let mut file = tokio::fs::File::create(dest)
                .await
                .map_err(|e| format!("Cannot write temp file: {}", e))?;
            let mut downloaded: u64 = 0;
            let mut last_emit = std::time::Instant::now();
            Self::emit(app, "downloading", 0, total, "Download started …");
            loop {
                if cancel.load(Ordering::Relaxed) {
                    let _ = file.flush().await;
                    return Err("CANCELLED".to_string());
                }
                match resp.chunk().await {
                    Ok(Some(bytes)) => {
                        file.write_all(&bytes).await.map_err(|e| format!("Temp write failed: {}", e))?;
                        downloaded += bytes.len() as u64;
                        if last_emit.elapsed() >= Duration::from_millis(400) {
                            last_emit = std::time::Instant::now();
                            Self::emit(app, "downloading", downloaded, total, "Downloading content pack …");
                        }
                    }
                    Ok(None) => break,
                    Err(e) => return Err(format!("Download interrupted at {} bytes: {}. Restart the download.", downloaded, e)),
                }
            }
            file.flush().await.map_err(|e| e.to_string())?;
            if total > 0 && downloaded != total {
                return Err(format!("SIZE_MISMATCH: got {} of {} bytes. Restart the download.", downloaded, total));
            }
            Self::emit(app, "downloading", downloaded, total, "Download complete …");
        }
        Ok(total)
    }

    fn parse_sha256(text: &str) -> Option<String> {
        let first = text.split_whitespace().next()?;
        if first.len() == 64 && first.chars().all(|c| c.is_ascii_hexdigit()) {
            Some(first.to_lowercase())
        } else {
            None
        }
    }

    fn sha256_of(path: &Path) -> Result<String, String> {
        use sha2::{Digest, Sha256};
        let bytes = std::fs::read(path).map_err(|e| format!("Cannot read archive for hashing: {}", e))?;
        let mut hasher = Sha256::new();
        hasher.update(&bytes);
        Ok(format!("{:x}", hasher.finalize()))
    }

    fn safe_entry_path(name: &str) -> Option<PathBuf> {
        let normalized = name.replace('\\', "/");
        let trimmed = normalized.trim_start_matches('/');
        if trimmed.is_empty() {
            return None;
        }
        let mut rel = PathBuf::new();
        for part in trimmed.split('/') {
            if part.is_empty() || part == "." {
                continue;
            }
            if part == ".." {
                return None;
            }
            rel.push(part);
        }
        if rel.components().any(|c| matches!(c, Component::RootDir | Component::Prefix(_))) {
            return None;
        }
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if !ALLOWED_PREFIXES.iter().any(|p| rel_str.starts_with(p)) {
            return None;
        }
        Some(rel)
    }

    fn extract_pack(zip_path: &Path, base: &Path) -> Result<usize, String> {
        let file = std::fs::File::open(zip_path).map_err(|e| format!("Cannot open archive: {}", e))?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("Bad zip archive: {}", e))?;
        let mut count = 0usize;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i).map_err(|e| format!("Zip entry error: {}", e))?;
            let Some(rel) = Self::safe_entry_path(entry.name()) else {
                continue;
            };
            let out = base.join(&rel);
            if entry.is_dir() {
                std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
                continue;
            }
            if let Some(parent) = out.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out_file = std::fs::File::create(&out).map_err(|e| format!("Cannot write {}: {}", out.display(), e))?;
            std::io::copy(&mut entry, &mut out_file).map_err(|e| format!("Extract failed: {}", e))?;
            count += 1;
        }
        if count == 0 {
            return Err("Archive holds no content-pack files.".to_string());
        }
        Ok(count)
    }

    pub async fn download_pack(app: Option<AppHandle>) -> Result<String, String> {
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = download_slot().lock().map_err(|e| e.to_string())?;
            if slot.is_some() {
                return Err("ALREADY_DOWNLOADING: the content pack download is already in progress.".to_string());
            }
            *slot = Some(ActivePackDownload { cancel: cancel.clone() });
        }
        struct SlotGuard;
        impl Drop for SlotGuard {
            fn drop(&mut self) {
                if let Ok(mut slot) = download_slot().lock() {
                    *slot = None;
                }
            }
        }
        let _guard = SlotGuard;
        let res = Self::download_pack_inner(&app, &cancel).await;
        match &res {
            Ok(_) => Self::emit(&app, "done", 1, 1, "Content pack installed."),
            Err(e) if e == "CANCELLED" => Self::emit(&app, "cancelled", 0, 0, "Download cancelled."),
            Err(e) => Self::emit(&app, "error", 0, 0, e),
        }
        res
    }

    async fn download_pack_inner(app: &Option<AppHandle>, cancel: &Arc<AtomicBool>) -> Result<String, String> {
        let tmp_zip = std::env::temp_dir().join(format!("sow-{}-v{}.zip", CONTENT_PACK_ID, CONTENT_PACK_VERSION));
        if tmp_zip.exists() {
            let _ = std::fs::remove_file(&tmp_zip);
        }
        let client = Self::http_client()?;
        let total = Self::download_to_file(&client, &Self::pack_url(), &tmp_zip, app, cancel).await
            .map_err(|e| {
                let _ = std::fs::remove_file(&tmp_zip);
                if e == "CANCELLED" {
                    "Download cancelled.".to_string()
                } else {
                    e
                }
            })?;
        Self::emit(app, "verifying", total, total, "Verifying checksum …");
        let sha_text = client
            .get(Self::sha_url())
            .send()
            .await
            .map_err(|e| format!("Checksum file unreachable: {}", e))?
            .text()
            .await
            .map_err(|e| format!("Checksum read failed: {}", e))?;
        let expected = Self::parse_sha256(&sha_text)
            .ok_or_else(|| "Checksum file has an unexpected format.".to_string())?;
        let actual = Self::sha256_of(&tmp_zip)?;
        if actual != expected {
            let _ = std::fs::remove_file(&tmp_zip);
            return Err("CHECKSUM_MISMATCH: the archive failed integrity check and was discarded. Retry the download.".to_string());
        }
        Self::emit(app, "extracting", total, total, "Extracting content pack …");
        let base = PathResolver::get_app_root();
        let count = Self::extract_pack(&tmp_zip, &base)?;
        let _ = std::fs::remove_file(&tmp_zip);
        let missing: Vec<String> = REQUIRED_FILES
            .iter()
            .filter(|rel| !PathResolver::resolve(rel).is_file())
            .map(|rel| rel.to_string())
            .collect();
        if !missing.is_empty() {
            return Err(format!("Installed {} files, but still missing: {}.", count, missing.join(", ")));
        }
        Ok(format!("installed {} files", count))
    }
}
