mod components;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use crate::services::path_resolver::PathResolver;
use crate::services::tts_engine::{self, TtsPackDef};
use crate::services::AppLogger;
pub const TTS_DOWNLOAD_EVENT: &str = "tts-download://progress";
pub const ESPEAK_DOWNLOAD_ID: &str = "espeak-ng-data";
const ESPEAK_SRC_URL: &str = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-lessac-medium.tar.bz2";
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsPackStatus {
    pub id: String,
    pub kind: String,
    pub label: String,
    pub lang: String,
    pub license: String,
    pub size_approx_mb: u64,
    pub ready: bool,
    pub have_files: usize,
    pub total_files: usize,
    pub size_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsDownloadProgress {
    pub pack_id: String,
    pub file_name: String,
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub message: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EspeakStatus {
    pub found: bool,
    pub path: String,
}
struct ActiveTtsDownload {
    pack_id: String,
    cancel: Arc<AtomicBool>,
}
struct MeteredReader<R> {
    inner: R,
    counter: std::rc::Rc<std::cell::Cell<u64>>,
}
impl<R: std::io::Read> std::io::Read for MeteredReader<R> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        let n = self.inner.read(buf)?;
        self.counter.set(self.counter.get() + n as u64);
        Ok(n)
    }
}
fn active_slot() -> &'static Mutex<Option<ActiveTtsDownload>> {
    static SLOT: OnceLock<Mutex<Option<ActiveTtsDownload>>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(None))
}
struct SlotGuard;
impl Drop for SlotGuard {
    fn drop(&mut self) {
        if let Ok(mut slot) = active_slot().lock() {
            *slot = None;
        }
    }
}
pub struct TtsDownloadService;
impl TtsDownloadService {
    pub fn list_packs() -> Vec<TtsPackStatus> {
        components::list().into_iter().chain(tts_engine::TTS_PACKS
            .iter()
            .map(|p| {
                let (have, total, bytes) = tts_engine::pack_status(p.id).unwrap_or((0, 0, 0));
                TtsPackStatus {
                    id: p.id.to_string(),
                    kind: p.kind.to_string(),
                    label: p.label.to_string(),
                    lang: p.lang.to_string(),
                    license: p.license.to_string(),
                    size_approx_mb: p.size_approx_mb,
                    ready: tts_engine::pack_ready(p.id),
                    have_files: have,
                    total_files: total,
                    size_bytes: bytes,
                }
            }))
            .collect()
    }
    pub fn espeak_status() -> EspeakStatus {
        match tts_engine::locate_espeak_data() {
            Some(p) => EspeakStatus { found: true, path: p.to_string_lossy().replace('\\', "/") },
            None => EspeakStatus { found: false, path: String::new() },
        }
    }
    pub fn delete_pack(pack_id: &str) -> Result<(), String> {
        if components::known(pack_id){return components::delete(pack_id)}
        let def = tts_engine::find_pack(pack_id)
            .ok_or_else(|| format!("TTS_PACK_UNKNOWN: \"{}\".", pack_id))?;
        let _ = def;
        let dir = tts_engine::pack_dir(pack_id);
        if dir.is_dir() {
            std::fs::remove_dir_all(&dir).map_err(|e| format!("TTS_DELETE_FAILED: {}", e))?;
        }
        tts_engine::drop_engine(pack_id);
        Ok(())
    }
    pub fn cancel_download() -> Result<(), String> {
        let slot = active_slot().lock().map_err(|e| e.to_string())?;
        match slot.as_ref() {
            Some(active) => {
                active.cancel.store(true, Ordering::Relaxed);
                Ok(())
            }
            None => Err("TTS_NO_ACTIVE_DOWNLOAD".to_string()),
        }
    }
    fn emit(app: &Option<AppHandle>, pack_id: &str, file_name: &str, stage: &str,
            downloaded: u64, total: u64, message: &str) {
        if let Some(handle) = app {
            let percent = if total > 0 {
                ((downloaded as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as u8
            } else {
                0
            };
            let _ = handle.emit(TTS_DOWNLOAD_EVENT, TtsDownloadProgress {
                pack_id: pack_id.to_string(),
                file_name: file_name.to_string(),
                stage: stage.to_string(),
                downloaded,
                total,
                percent,
                message: message.to_string(),
            });
        }
    }
    async fn fetch_url(
        url: &str,
        dest_part: &PathBuf,
        pack_id: &str,
        file_name: &str,
        app: &Option<AppHandle>,
        cancel: &Arc<AtomicBool>,
    ) -> Result<u64, String> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3600))
            .connect_timeout(Duration::from_secs(20))
            .user_agent("Soul-of-Waifu-TTS/3.1")
            .build()
            .map_err(|e| format!("TTS_HTTP_INIT: {}", e))?;
        let have: u64 = std::fs::metadata(dest_part).map(|m| m.len()).unwrap_or(0);
        let mut req = client.get(url);
        if have > 0 {
            req = req.header("Range", format!("bytes={}-", have));
        }
        let mut resp = req.send().await
            .map_err(|e| format!("TTS_NET: {}. Check internet connection.", e))?;
        let status = resp.status().as_u16();
        let mut downloaded: u64 = 0;
        let mut append = false;
        let total: u64;
        match status {
            200 => {
                if have > 0 {
                    let _ = std::fs::remove_file(dest_part);
                }
                total = resp.content_length().unwrap_or(0);
            }
            206 => {
                append = true;
                downloaded = have;
                total = resp.content_length().map(|c| c + have).unwrap_or(have);
            }
            404 => return Err(format!("TTS_NOT_FOUND: {} (HTTP 404).", file_name)),
            _ => return Err(format!("TTS_HTTP_{}: {}.", status, file_name)),
        }
        if total > 0 {
            AppLogger::info(
                "tts",
                &format!("Downloading {} ({} bytes{}).", file_name, total, if have > 0 { format!(", resuming from {}", have) } else { String::new() }),
            );
        } else {
            AppLogger::info("tts", &format!("Downloading {} (size unknown).", file_name));
        }
        {
            use tokio::io::AsyncWriteExt;
            let mut file = tokio::fs::OpenOptions::new()
                .create(true)
                .write(true)
                .append(append)
                .truncate(!append)
                .open(dest_part)
                .await
                .map_err(|e| format!("TTS_DISK_WRITE: {}", e))?;
            let mut last_emit = Instant::now();
            Self::emit(app, pack_id, file_name, "downloading", downloaded, total, &format!("Downloading {} …", file_name));
            loop {
                if cancel.load(Ordering::Relaxed) {
                    let _ = file.flush().await;
                    Self::emit(app, pack_id, file_name, "cancelled", downloaded, total, "Cancelled — partial file kept.");
                    return Err("TTS_CANCELLED".to_string());
                }
                match resp.chunk().await {
                    Ok(Some(bytes)) => {
                        file.write_all(&bytes).await.map_err(|e| format!("TTS_DISK_WRITE: {}", e))?;
                        downloaded += bytes.len() as u64;
                        if last_emit.elapsed() >= Duration::from_millis(400) {
                            last_emit = Instant::now();
                            Self::emit(app, pack_id, file_name, "downloading", downloaded, total, &format!("Downloading {} …", file_name));
                        }
                    }
                    Ok(None) => break,
                    Err(e) => return Err(format!("TTS_INTERRUPTED at {} bytes: {}. Resume to continue.", downloaded, e)),
                }
            }
            file.flush().await.map_err(|e| e.to_string())?;
            if total > 0 && downloaded != total {
                return Err(format!("TTS_SIZE_MISMATCH: got {} of {} bytes.", downloaded, total));
            }
            AppLogger::info("tts", &format!("Downloaded {} ({} bytes).", file_name, downloaded));
        }
        Ok(downloaded)
    }
    fn extract_allowlist(
        archive: &Path,
        dir: &Path,
        allowed: &[&str],
        app: &Option<AppHandle>,
        pack_id: &str,
    ) -> Result<usize, String> {
        let total = std::fs::metadata(archive).map(|m| m.len()).unwrap_or(0);
        let file = std::fs::File::open(archive).map_err(|e| format!("TTS_ARCHIVE_OPEN: {}", e))?;
        let counter = std::rc::Rc::new(std::cell::Cell::new(0u64));
        let metered = MeteredReader { inner: file, counter: counter.clone() };
        let dec = bzip2::read::BzDecoder::new(metered);
        let mut ar = tar::Archive::new(dec);
        let mut count = 0usize;
        let mut last_emit = Instant::now();
        let entries = ar.entries().map_err(|e| format!("TTS_ARCHIVE_READ: {}", e))?;
        for entry in entries {
            let mut entry = entry.map_err(|e| format!("TTS_ARCHIVE_ENTRY: {}", e))?;
            let path = entry.path().map_err(|e| format!("TTS_ARCHIVE_PATH: {}", e))?.to_path_buf();
            if path.is_absolute() || path.components().any(|c| matches!(c, Component::ParentDir)) {
                continue;
            }
            let base = match path.file_name().and_then(|n| n.to_str()) {
                Some(n) => n.to_string(),
                None => continue,
            };
            if !allowed.iter().any(|a| *a == base) {
                continue;
            }
            if !entry.header().entry_type().is_file() || entry.size()>1024*1024*1024 {return Err("TTS_INVALID_ENTRY".into());}
            let dest = dir.join(&base);
            entry.unpack(&dest).map_err(|e| format!("TTS_EXTRACT ({}): {}", base, e))?;
            count += 1;
            if last_emit.elapsed() >= Duration::from_millis(500) {
                last_emit = Instant::now();
                Self::emit(app, pack_id, "pack.tar.bz2", "extracting", counter.get(), total, "Extracting weights …");
            }
        }
        Self::emit(app, pack_id, "pack.tar.bz2", "extracting", total, total, "Extracting weights …");
        Ok(count)
    }
    pub async fn download_pack(pack_id: &str, app: Option<AppHandle>) -> Result<String, String> {
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = active_slot().lock().map_err(|e| e.to_string())?;
            if let Some(active) = slot.as_ref() {
                return Err(format!("TTS_ALREADY_DOWNLOADING: \"{}\" is in progress.", active.pack_id));
            }
            *slot = Some(ActiveTtsDownload { pack_id: pack_id.to_string(), cancel: cancel.clone() });
        }
        let _guard = SlotGuard;
        if components::known(pack_id){return components::install(pack_id,app,cancel).await}
        let def: &TtsPackDef = tts_engine::find_pack(pack_id)
            .ok_or_else(|| format!("TTS_PACK_UNKNOWN: \"{}\".", pack_id))?;
        let stale = pack_id == "kokoro-en" && tts_engine::kokoro_pack_stale();
        if !stale && tts_engine::pack_ready(pack_id) {
            return Err(format!("TTS_ALREADY_EXISTS: pack \"{}\" is already downloaded.", pack_id));
        }
        if stale {
            let dir = tts_engine::pack_dir(pack_id);
            let _ = std::fs::remove_dir_all(&dir);
            tts_engine::drop_engine(pack_id);
        }

        let dir = tts_engine::pack_dir(pack_id);
        std::fs::create_dir_all(&dir).map_err(|e| format!("TTS_MKDIR: {}", e))?;
        let allowed: Vec<&str> = def.files.iter().map(|f| f.name).collect();
        match &def.source {
            tts_engine::TtsPackSource::SherpaTarball { url } => {
                let part = dir.join("pack.tar.bz2.part");
                Self::fetch_url(url, &part, pack_id, "pack.tar.bz2", &app, &cancel).await?;
                if cancel.load(Ordering::Relaxed) {
                    return Err("TTS_CANCELLED".to_string());
                }
                Self::emit(&app, pack_id, "pack.tar.bz2", "extracting", 0, 0, "Extracting weights …");
                let allowed_clone = allowed.clone();
                let dir_clone = dir.clone();
                let part_clone = part.clone();
                let app_clone = app.clone();
                let pack_id_string = pack_id.to_string();
                let extracted = tokio::task::spawn_blocking(move || {
                    if let Some(expected)=match pack_id_string.as_str(){
                        "pocket-en"=>Some("f4da7c7bd465f7b91e89191487fe90504396a51d6f0bcf94d0787633e2657293"),
                        "piper-ru-irina"=>Some("1fc0f54e5e084fe287c07909f2f6e0ba6d857864cf800e3ab80286a4e8233008"),
                        _=>None,
                    } {
                        use sha2::{Sha256,Digest};
                        let mut file=std::fs::File::open(&part_clone).map_err(|e|e.to_string())?;
                        let mut hash=Sha256::new();
                        std::io::copy(&mut file,&mut hash).map_err(|e|e.to_string())?;
                        if format!("{:x}",hash.finalize())!=expected {
                            let _=std::fs::remove_file(&part_clone);
                            return Err("TTS_CHECKSUM_MISMATCH".into());
                        }
                    }
                    Self::extract_allowlist(&part_clone, &dir_clone, &allowed_clone, &app_clone, &pack_id_string)
                })
                .await
                .map_err(|e| format!("TTS_EXTRACT_TASK: {}", e))??;
                let _ = std::fs::remove_file(&part);
                if extracted == 0 {
                    return Err("TTS_EXTRACT_EMPTY: archive contained none of the expected files.".to_string());
                }
            }
            tts_engine::TtsPackSource::HfFiles { repo } => {
                let ru = pack_id == "kokoro-ru";
                #[cfg(windows)]
                if ru && tts_engine::kokoro_ru::executable().is_none() {
                    let installer = dir.join("espeak-ng.msi");
                    if !tts_engine::kokoro_ru::valid(&installer, "espeak-ng.msi") {
                        let part = dir.join("espeak-ng.msi.part");
                        Self::fetch_url("https://github.com/espeak-ng/espeak-ng/releases/download/1.52.0/espeak-ng.msi", &part, pack_id, "espeak-ng.msi", &app, &cancel).await?;
                        if !tts_engine::kokoro_ru::valid(&part, "espeak-ng.msi") {
                            let _ = std::fs::remove_file(part);
                            return Err("TTS_INVALID: espeak-ng.msi".into());
                        }
                        std::fs::rename(part, &installer).map_err(|e| e.to_string())?;
                    }
                    if cancel.load(Ordering::Relaxed) { return Err("TTS_CANCELLED".into()); }
                    Self::emit(&app, pack_id, "espeak-ng.msi", "extracting", 0, 0, "Extracting eSpeak NG");
                    tokio::task::spawn_blocking(tts_engine::kokoro_ru::extract).await.map_err(|e|e.to_string())??;
                }
                if ru && tts_engine::kokoro_ru::executable().is_none() {
                    return Err("TTS_ESPEAK_MISSING: install espeak-ng".into());
                }
                let ru = ru || pack_id == "kokoro-ru-fp32";
                for name in &allowed {
                    let url = crate::services::model_downloader::ModelDownloaderService::hf_download_url(repo,name);
                    let dest = dir.join(name);
                    if let Some(parent)=dest.parent(){std::fs::create_dir_all(parent).map_err(|e|e.to_string())?;}
                    let part = dir.join(format!("{}.part", name));
                    if dest.is_file() && std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) > 0 && (!ru || tts_engine::kokoro_ru::valid(&dest, name)) {
                        continue;
                    }
                    if ru && tts_engine::kokoro_ru::valid(&part, name) {
                        std::fs::rename(&part, &dest).map_err(|e| e.to_string())?;
                        continue;
                    }
                    Self::fetch_url(&url, &part, pack_id, name, &app, &cancel).await?;
                    if ru && !tts_engine::kokoro_ru::valid(&part, name) {
                        let _ = std::fs::remove_file(part);
                        return Err(format!("TTS_INVALID: {name}"));
                    }
                    std::fs::rename(&part, &dest).map_err(|e| format!("TTS_FINALIZE ({}): {}", name, e))?;
                }
            }
        }
        if !tts_engine::pack_ready(pack_id) {
            return Err("TTS_INCOMPLETE: required files still missing after download.".to_string());
        }
        Self::emit(&app, pack_id, "", "done", 1, 1, "Download complete.");
        Ok("done".to_string())
    }
    pub async fn download_espeak_data(app: Option<AppHandle>) -> Result<String, String> {
        if tts_engine::locate_espeak_data().is_some() {
            return Err("TTS_ESPEAK_EXISTS: espeak-ng-data is already installed.".to_string());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = active_slot().lock().map_err(|e| e.to_string())?;
            if let Some(active) = slot.as_ref() {
                return Err(format!("TTS_ALREADY_DOWNLOADING: \"{}\" is in progress.", active.pack_id));
            }
            *slot = Some(ActiveTtsDownload { pack_id: ESPEAK_DOWNLOAD_ID.to_string(), cancel: cancel.clone() });
        }
        let _guard = SlotGuard;
        let cache_dir = PathResolver::resolve_write("app/data/cache/espeak_dl");
        std::fs::create_dir_all(&cache_dir).map_err(|e| format!("TTS_MKDIR: {}", e))?;
        let part = cache_dir.join("espeak-src.tar.bz2.part");
        Self::fetch_url(ESPEAK_SRC_URL, &part, ESPEAK_DOWNLOAD_ID, "espeak-src.tar.bz2", &app, &cancel).await?;
        if cancel.load(Ordering::Relaxed) {
            return Err("TTS_CANCELLED".to_string());
        }
        let dest = PathResolver::resolve_write("app/models/tts/espeak-ng-data");
        std::fs::create_dir_all(&dest).map_err(|e| format!("TTS_MKDIR: {}", e))?;
        let dest_clone = dest.clone();
        let part_clone = part.clone();
        let app_clone = app.clone();
        let extracted = tokio::task::spawn_blocking(move || {
            Self::extract_espeak_data(&part_clone, &dest_clone, &app_clone)
        })
        .await
        .map_err(|e| format!("TTS_EXTRACT_TASK: {}", e))??;
        let _ = std::fs::remove_file(&part);
        if extracted == 0 {
            return Err("TTS_EXTRACT_EMPTY: archive contained no espeak-ng-data directory.".to_string());
        }
        let ok = dest.join("phontab").is_file()
            || std::fs::read_dir(&dest)
                .map(|rd| rd.flatten().any(|e| {
                    e.file_name().to_str().map(|n| n.ends_with("_dict")).unwrap_or(false)
                }))
                .unwrap_or(false);
        if !ok {
            return Err("TTS_INCOMPLETE: espeak-ng-data extracted but phonemizer tables missing.".to_string());
        }
        Self::emit(&app, ESPEAK_DOWNLOAD_ID, "", "done", 1, 1, "espeak-ng-data ready.");
        Ok("done".to_string())
    }
    fn extract_espeak_data(archive: &Path, dest_dir: &Path, app: &Option<AppHandle>) -> Result<usize, String> {
        let total = std::fs::metadata(archive).map(|m| m.len()).unwrap_or(0);
        let file = std::fs::File::open(archive).map_err(|e| format!("TTS_ARCHIVE_OPEN: {}", e))?;
        let counter = std::rc::Rc::new(std::cell::Cell::new(0u64));
        let metered = MeteredReader { inner: file, counter: counter.clone() };
        let dec = bzip2::read::BzDecoder::new(metered);
        let mut ar = tar::Archive::new(dec);
        let mut count = 0usize;
        let mut last_emit = Instant::now();
        let entries = ar.entries().map_err(|e| format!("TTS_ARCHIVE_READ: {}", e))?;
        for entry in entries {
            let mut entry = entry.map_err(|e| format!("TTS_ARCHIVE_ENTRY: {}", e))?;
            let path = entry.path().map_err(|e| format!("TTS_ARCHIVE_PATH: {}", e))?.to_path_buf();
            if path.is_absolute() || path.components().any(|c| matches!(c, Component::ParentDir)) {
                continue;
            }
            let mut comps = path.components().peekable();
            let mut stripped: Option<PathBuf> = None;
            for comp in comps.by_ref() {
                if comp.as_os_str() == "espeak-ng-data" {
                    stripped = Some(comps.collect());
                    break;
                }
            }
            let rel = match stripped {
                Some(r) if !r.as_os_str().is_empty() => r,
                _ => continue,
            };
            if rel.components().any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_))) {
                continue;
            }
            let dest = dest_dir.join(&rel);
            if entry.header().entry_type().is_dir() {
                std::fs::create_dir_all(&dest).map_err(|e| format!("TTS_MKDIR ({}): {}", rel.display(), e))?;
                continue;
            }
            if let Some(parent) = dest.parent() {
                std::fs::create_dir_all(parent).map_err(|e| format!("TTS_MKDIR: {}", e))?;
            }
            entry.unpack(&dest).map_err(|e| format!("TTS_EXTRACT ({}): {}", rel.display(), e))?;
            count += 1;
            if last_emit.elapsed() >= Duration::from_millis(500) {
                last_emit = Instant::now();
                Self::emit(app, ESPEAK_DOWNLOAD_ID, "espeak-ng-data", "extracting", counter.get(), total, "Extracting espeak-ng-data …");
            }
        }
        Self::emit(app, ESPEAK_DOWNLOAD_ID, "espeak-ng-data", "extracting", total, total, "Extracting espeak-ng-data …");
        Ok(count)
    }
}
