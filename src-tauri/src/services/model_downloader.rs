use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tauri_plugin_opener::OpenerExt;
use crate::services::local_server::LocalServerService;
pub const MODEL_DOWNLOAD_EVENT: &str = "download://progress";
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelDownloadProgress {
    pub id: String,
    pub file_name: String,
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub speed_bps: u64,
    pub message: String,
}
struct ActiveDownload {
    id: String,
    file_name: String,
    cancel: Arc<AtomicBool>,
}
fn active_slot() -> &'static Mutex<Option<ActiveDownload>> {
    static SLOT: OnceLock<Mutex<Option<ActiveDownload>>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(None))
}
pub struct ModelDownloaderService;
impl ModelDownloaderService {
    pub fn validate_repo(repo: &str) -> Result<String, String> {
        let r = repo.trim().trim_matches('/');
        let parts: Vec<&str> = r.split('/').collect();
        if parts.len() != 2 || parts.iter().any(|p| p.is_empty()) {
            return Err(format!("Bad model id \"{}\". Expected \"owner/name\".", repo));
        }
        for p in &parts {
            if p.is_empty() || *p == "." || *p == ".." || p.len() > 128
                || !p.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
            {
                return Err(format!("Bad model id \"{}\". Only [A-Za-z0-9-_.] allowed.", repo));
            }
        }
        Ok(r.to_string())
    }
    pub fn dest_basename(hf_path: &str) -> Result<String, String> {
        let p = hf_path.trim().replace('\\', "/");
        if p.is_empty() || p.contains("..") || p.starts_with('/') {
            return Err(format!("Bad file path \"{}\".", hf_path));
        }
        let base = p.rsplit('/').next().unwrap_or("").to_string();
        if base.is_empty() || !base.to_ascii_lowercase().ends_with(".gguf") {
            return Err(format!("Only .gguf files can be downloaded (got \"{}\").", hf_path));
        }
        if base.len() > 256 {
            return Err("File name too long.".to_string());
        }
        Ok(base)
    }
    pub fn encode_segment(seg: &str) -> String {
        let mut out = String::with_capacity(seg.len());
        for b in seg.as_bytes() {
            let c = *b as char;
            if c.is_ascii_alphanumeric() || "-_.~".contains(c) {
                out.push(c);
            } else {
                out.push_str(&format!("%{:02X}", b));
            }
        }
        out
    }
    pub fn hf_download_url(repo: &str, hf_path: &str) -> String {
        let path = hf_path
            .replace('\\', "/")
            .split('/')
            .map(Self::encode_segment)
            .collect::<Vec<_>>()
            .join("/");
        format!("https://huggingface.co/{}/resolve/main/{}", repo, path)
    }
    pub fn resolve_models_dir(models_dir: Option<&str>) -> PathBuf {
        LocalServerService::resolve_models_dir(models_dir)
    }
    fn emit(app: &Option<AppHandle>, id: &str, file_name: &str, stage: &str,
            downloaded: u64, total: u64, speed_bps: u64, message: &str) {
        if let Some(handle) = app {
            let percent = if total > 0 {
                ((downloaded as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as u8
            } else {
                0
            };
            let _ = handle.emit(MODEL_DOWNLOAD_EVENT, ModelDownloadProgress {
                id: id.to_string(),
                file_name: file_name.to_string(),
                stage: stage.to_string(),
                downloaded,
                total,
                percent,
                speed_bps,
                message: message.to_string(),
            });
        }
    }
    pub async fn download_hf_model(
        repo: &str,
        hf_path: &str,
        models_dir: Option<&str>,
        app: Option<AppHandle>,
    ) -> Result<String, String> {
        let repo = Self::validate_repo(repo)?;
        let base = Self::dest_basename(hf_path)?;
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = active_slot().lock().map_err(|e| e.to_string())?;
            if let Some(active) = slot.as_ref() {
                return Err(format!(
                    "ALREADY_DOWNLOADING: \"{}\" ({}) is in progress. Cancel it first.",
                    active.file_name, active.id
                ));
            }
            *slot = Some(ActiveDownload { id: repo.clone(), file_name: base.clone(), cancel: cancel.clone() });
        }
        struct SlotGuard;
        impl Drop for SlotGuard {
            fn drop(&mut self) {
                if let Ok(mut slot) = active_slot().lock() {
                    *slot = None;
                }
            }
        }
        let _guard = SlotGuard;
        let dir = Self::resolve_models_dir(models_dir);
        std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create models dir: {}", e))?;
        let dest = dir.join(&base);
        if dest.is_file() && std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) > 0 {
            return Err(format!(
                "ALREADY_EXISTS: \"{}\" is already in the models folder. Delete it first to re-download.",
                base
            ));
        }
        let part = dir.join(format!("{}.part", base));
        let have: u64 = std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
        let url = Self::hf_download_url(&repo, hf_path);
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3600))
            .connect_timeout(Duration::from_secs(20))
            .user_agent("Soul-of-Waifu-ModelsHub/3.0")
            .build()
            .map_err(|e| format!("HTTP client init failed: {}", e))?;
        let mut req = client.get(&url);
        if have > 0 {
            req = req.header("Range", format!("bytes={}-", have));
        }
        let mut resp = req.send().await
            .map_err(|e| format!("Hugging Face unreachable: {}. Check internet connection.", e))?;
        let status = resp.status().as_u16();
        let mut downloaded: u64 = 0;
        let mut append = false;
        let mut total: u64;
        match status {
            200 => {
                if have > 0 {
                    let _ = std::fs::remove_file(&part);
                }
                total = resp.content_length().unwrap_or(0);
            }
            206 => {
                append = true;
                downloaded = have;
                total = parse_content_range_total(resp.headers()).unwrap_or(have);
                if total == 0 {
                    total = resp.content_length().map(|c| c + have).unwrap_or(0);
                }
            }
            404 => return Err(format!("NOT_FOUND: \"{}\" not found in repo \"{}\" (HTTP 404).", hf_path, repo)),
            416 => {
                let _ = std::fs::remove_file(&part);
                return Err("RESUME_STALE: partial file was newer than the remote file; restart the download.".to_string());
            }
            _ => return Err(format!("Hugging Face returned HTTP {} for \"{}\".", status, base)),
        }
        {
            use tokio::io::AsyncWriteExt;
            let mut file = tokio::fs::OpenOptions::new()
                .create(true)
                .write(true)
                .append(append)
                .truncate(!append)
                .open(&part)
                .await
                .map_err(|e| format!("Cannot write partial file: {}", e))?;
            let started = Instant::now();
            let mut last_emit = Instant::now();
            let mut last_bytes = downloaded;
            let mut speed_bps: u64 = 0;
            Self::emit(&app, &repo, &base, "downloading", downloaded, total, 0,
                &format!("Downloading {} …", base));
            loop {
                if cancel.load(Ordering::Relaxed) {
                    let _ = file.flush().await;
                    Self::emit(&app, &repo, &base, "cancelled", downloaded, total, speed_bps,
                        "Download cancelled — partial file kept for resume.");
                    return Err("CANCELLED: download stopped by user; partial file kept for resume.".to_string());
                }
                match resp.chunk().await {
                    Ok(Some(bytes)) => {
                        file.write_all(&bytes).await.map_err(|e| format!("Disk write failed: {}", e))?;
                        downloaded += bytes.len() as u64;
                        let el = last_emit.elapsed();
                        if el >= Duration::from_millis(400) {
                            let dt = el.as_secs_f64().max(0.001);
                            speed_bps = ((downloaded - last_bytes) as f64 / dt) as u64;
                            last_bytes = downloaded;
                            last_emit = Instant::now();
                            let _ = started;
                            Self::emit(&app, &repo, &base, "downloading", downloaded, total, speed_bps,
                                &format!("Downloading {} …", base));
                        }
                    }
                    Ok(None) => break,
                    Err(e) => return Err(format!("Download interrupted at {} bytes: {}. Resume to continue.", downloaded, e)),
                }
            }
            file.flush().await.map_err(|e| e.to_string())?;
            if total > 0 && downloaded != total {
                return Err(format!(
                    "SIZE_MISMATCH: got {} of {} bytes. Resume the download to finish.",
                    downloaded, total
                ));
            }
        }
        std::fs::rename(&part, &dest).map_err(|e| format!("Cannot finalize file: {}", e))?;
        Self::emit(&app, &repo, &base, "done", downloaded, total.max(downloaded), 0,
            &format!("{} downloaded.", base));
        Ok("done".to_string())
    }
    pub fn cancel_download() -> Result<(), String> {
        let slot = active_slot().lock().map_err(|e| e.to_string())?;
        match slot.as_ref() {
            Some(active) => {
                active.cancel.store(true, Ordering::Relaxed);
                Ok(())
            }
            None => Err("NO_ACTIVE_DOWNLOAD: nothing to cancel.".to_string()),
        }
    }
    pub fn delete_model(full_path: &str, models_dir: Option<&str>) -> Result<(), String> {
        let dir = Self::resolve_models_dir(models_dir);
        let dir_c = dir.canonicalize()
            .map_err(|_| format!("Models directory not found: \"{}\".", dir.to_string_lossy()))?;
        let target = PathBuf::from(full_path);
        let target_c = target.canonicalize()
            .map_err(|_| format!("File not found: \"{}\".", full_path))?;
        if !target_c.starts_with(&dir_c) {
            return Err("REFUSED: file is outside the models directory.".to_string());
        }
        if !target_c.is_file() {
            return Err("File not found.".to_string());
        }
        if let Ok(st) = LocalServerService::get_status() {
            if let Some(active) = st.active_model_path {
                let norm = |p: &str| p.replace('\\', "/").to_lowercase();
                let active_c = PathBuf::from(&active);
                let same = active_c.canonicalize().map(|c| c == target_c).unwrap_or(false)
                    || norm(&active) == norm(&target_c.to_string_lossy());
                if same {
                    return Err("MODEL_LOADED: unload it from VRAM first (stop the server).".to_string());
                }
            }
        }
        std::fs::remove_file(&target_c).map_err(|e| format!("Delete failed: {}", e))?;
        let part = target_c.with_extension("gguf.part");
        let _ = std::fs::remove_file(part);
        Ok(())
    }
    pub fn open_models_dir(app: AppHandle, path: Option<&str>) -> Result<String, String> {
        let dir = Self::resolve_models_dir(path);
        if !dir.is_dir() {
            std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create models dir: {}", e))?;
        }
        app.opener().open_path(dir.to_string_lossy().to_string(), None::<&str>)
            .map_err(|e| format!("Cannot open folder: {}", e))?;
        Ok(dir.to_string_lossy().to_string())
    }
}
fn parse_content_range_total(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    let v = headers.get(reqwest::header::CONTENT_RANGE)?.to_str().ok()?;
    v.rsplit('/').next()?.trim().parse::<u64>().ok()
}
