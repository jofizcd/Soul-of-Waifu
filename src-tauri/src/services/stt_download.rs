use std::io::Read;
use std::path::Component;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use crate::services::stt_engine::{self, SttPackDef, SttPackSource};
pub const STT_DOWNLOAD_EVENT: &str = "stt-download://progress";
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SttDownloadProgress {
    pub pack_id: String,
    pub file_name: String,
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub message: String,
}
struct ActiveSttDownload {
    pack_id: String,
    cancel: Arc<AtomicBool>,
}
struct MeteredReader<R> {
    inner: R,
    counter: std::rc::Rc<std::cell::Cell<u64>>,
}
impl<R: Read> Read for MeteredReader<R> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        let n = self.inner.read(buf)?;
        self.counter.set(self.counter.get() + n as u64);
        Ok(n)
    }
}
fn active_slot() -> &'static Mutex<Option<ActiveSttDownload>> {
    static SLOT: OnceLock<Mutex<Option<ActiveSttDownload>>> = OnceLock::new();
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
pub struct SttDownloadService;
impl SttDownloadService {
    pub fn list_packs() -> Vec<stt_engine::SttPackStatus> {
        stt_engine::stt_list_packs()
    }
    pub fn delete_pack(pack_id: &str) -> Result<(), String> {
        if stt_engine::stt_pack_def(pack_id).is_none() {
            return Err(format!("STT_PACK_UNKNOWN: \"{}\".", pack_id));
        }
        let dir = stt_engine::stt_pack_dir(pack_id);
        if dir.exists() {
            std::fs::remove_dir_all(&dir).map_err(|e| format!("STT_DELETE: {}", e))?;
        }
        stt_engine::stt_drop_engine(pack_id);
        crate::services::AppLogger::info("stt", &format!("Deleted STT pack {}.", pack_id));
        Ok(())
    }
    pub fn cancel_download() -> Result<(), String> {
        let slot = active_slot().lock().map_err(|e| e.to_string())?;
        match slot.as_ref() {
            Some(active) => {
                active.cancel.store(true, Ordering::Relaxed);
                Ok(())
            }
            None => Err("STT_NO_ACTIVE_DOWNLOAD: nothing is being downloaded.".to_string()),
        }
    }
    fn emit(
        app: &Option<AppHandle>,
        pack_id: &str,
        file_name: &str,
        stage: &str,
        downloaded: u64,
        total: u64,
        message: &str,
    ) {
        let percent = if total > 0 {
            ((downloaded.min(total) as f64 / total as f64) * 100.0) as u8
        } else {
            0
        };
        if let Some(app) = app {
            let _ = app.emit(
                STT_DOWNLOAD_EVENT,
                SttDownloadProgress {
                    pack_id: pack_id.to_string(),
                    file_name: file_name.to_string(),
                    stage: stage.to_string(),
                    downloaded,
                    total,
                    percent,
                    message: message.to_string(),
                },
            );
        }
    }
    #[allow(clippy::too_many_arguments)]
    async fn fetch_url(
        url: &str,
        dest_part: &std::path::PathBuf,
        pack_id: &str,
        file_name: &str,
        app: &Option<AppHandle>,
        cancel: &Arc<AtomicBool>,
    ) -> Result<u64, String> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3600))
            .connect_timeout(Duration::from_secs(20))
            .user_agent("Soul-of-Waifu-STT/3.0")
            .build()
            .map_err(|e| format!("STT_HTTP_INIT: {}", e))?;
        let have: u64 = std::fs::metadata(dest_part).map(|m| m.len()).unwrap_or(0);
        let mut req = client.get(url);
        if have > 0 {
            req = req.header("Range", format!("bytes={}-", have));
        }
        let mut resp = req
            .send()
            .await
            .map_err(|e| format!("STT_NET: {}. Check internet connection.", e))?;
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
            404 => return Err(format!("STT_NOT_FOUND: {} (HTTP 404).", file_name)),
            _ => return Err(format!("STT_HTTP_{}: {}.", status, file_name)),
        }
        crate::services::AppLogger::info(
            "stt",
            &format!("Downloading {} ({} bytes).", file_name, total),
        );
        {
            use tokio::io::AsyncWriteExt;
            let f = tokio::fs::OpenOptions::new()
                .create(true)
                .write(true)
                .append(append)
                .truncate(!append)
                .open(dest_part)
                .await
                .map_err(|e| format!("STT_OPEN ({}): {}", file_name, e))?;
            let mut f = f;
            let start = Instant::now();
            let mut last_emit = Instant::now();
            while let Some(chunk) = resp
                .chunk()
                .await
                .map_err(|e| format!("STT_READ ({}): {}", file_name, e))?
            {
                if cancel.load(Ordering::Relaxed) {
                    Self::emit(app, pack_id, file_name, "cancelled", downloaded, total, "Cancelled.");
                    return Err("STT_CANCELLED".to_string());
                }
                f.write_all(&chunk)
                    .await
                    .map_err(|e| format!("STT_WRITE ({}): {}", file_name, e))?;
                downloaded += chunk.len() as u64;
                if last_emit.elapsed() >= Duration::from_millis(400) {
                    last_emit = Instant::now();
                    let secs = start.elapsed().as_secs_f64().max(0.001);
                    let speed = (downloaded as f64 / secs) as u64;
                    Self::emit(
                        app,
                        pack_id,
                        file_name,
                        "downloading",
                        downloaded,
                        total,
                        &format!("{:.1} MB/s", speed as f64 / 1_048_576.0),
                    );
                }
            }
            f.flush().await.map_err(|e| format!("STT_FLUSH ({}): {}", file_name, e))?;
        }
        Ok(downloaded)
    }
    fn extract_allowlist(
        archive: &std::path::Path,
        dir: &std::path::Path,
        allowed: &[&str],
        app: &Option<AppHandle>,
        pack_id: &str,
    ) -> Result<usize, String> {
        let total = std::fs::metadata(archive).map(|m| m.len()).unwrap_or(0);
        let file = std::fs::File::open(archive).map_err(|e| format!("STT_ARCHIVE_OPEN: {}", e))?;
        let counter = std::rc::Rc::new(std::cell::Cell::new(0u64));
        let metered = MeteredReader { inner: file, counter: counter.clone() };
        let dec = bzip2::read::BzDecoder::new(metered);
        let mut ar = tar::Archive::new(dec);
        let mut count = 0usize;
        let mut last_emit = Instant::now();
        let entries = ar.entries().map_err(|e| format!("STT_ARCHIVE_READ: {}", e))?;
        for entry in entries {
            let mut entry = entry.map_err(|e| format!("STT_ARCHIVE_ENTRY: {}", e))?;
            let path = entry
                .path()
                .map_err(|e| format!("STT_ARCHIVE_PATH: {}", e))?
                .to_path_buf();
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
            let dest = dir.join(&base);
            entry.unpack(&dest).map_err(|e| format!("STT_EXTRACT ({}): {}", base, e))?;
            count += 1;
            if last_emit.elapsed() >= Duration::from_millis(500) {
                last_emit = Instant::now();
                Self::emit(
                    app,
                    pack_id,
                    "pack.tar.bz2",
                    "extracting",
                    counter.get(),
                    total,
                    "Extracting weights …",
                );
            }
        }
        Self::emit(app, pack_id, "pack.tar.bz2", "extracting", total, total, "Extracting weights …");
        Ok(count)
    }
    pub async fn download_pack(pack_id: &str, app: Option<AppHandle>) -> Result<String, String> {
        let def: &SttPackDef = stt_engine::stt_pack_def(pack_id)
            .ok_or_else(|| format!("STT_PACK_UNKNOWN: \"{}\".", pack_id))?;
        if stt_engine::stt_pack_status(def).ready {
            return Err(format!("STT_ALREADY_EXISTS: pack \"{}\" is already downloaded.", pack_id));
        }
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = active_slot().lock().map_err(|e| e.to_string())?;
            if let Some(active) = slot.as_ref() {
                return Err(format!("STT_ALREADY_DOWNLOADING: \"{}\" is in progress.", active.pack_id));
            }
            *slot = Some(ActiveSttDownload { pack_id: pack_id.to_string(), cancel: cancel.clone() });
        }
        let _guard = SlotGuard;
        let dir = stt_engine::stt_pack_dir(pack_id);
        std::fs::create_dir_all(&dir).map_err(|e| format!("STT_MKDIR: {}", e))?;
        let allowed: Vec<&str> = def.files.iter().map(|f| f.name).collect();
        match &def.source {
            SttPackSource::SherpaTarball { url } => {
                let part = dir.join("pack.tar.bz2.part");
                Self::fetch_url(url, &part, pack_id, "pack.tar.bz2", &app, &cancel).await?;
                if cancel.load(Ordering::Relaxed) {
                    return Err("STT_CANCELLED".to_string());
                }
                Self::emit(&app, pack_id, "pack.tar.bz2", "extracting", 0, 0, "Extracting weights …");
                let allowed_clone = allowed.clone();
                let dir_clone = dir.clone();
                let part_clone = part.clone();
                let app_clone = app.clone();
                let pack_id_string = pack_id.to_string();
                let extracted = tokio::task::spawn_blocking(move || {
                    Self::extract_allowlist(&part_clone, &dir_clone, &allowed_clone, &app_clone, &pack_id_string)
                })
                .await
                .map_err(|e| format!("STT_EXTRACT_TASK: {}", e))??;
                let _ = std::fs::remove_file(&part);
                if extracted == 0 {
                    return Err("STT_EXTRACT_EMPTY: archive contained none of the expected files.".to_string());
                }
            }
            SttPackSource::DirectFiles { files } => {
                for (name, url) in files.iter() {
                    let dest = dir.join(name);
                    let part = dir.join(format!("{}.part", name));
                    if dest.is_file() && std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) > 0 {
                        continue;
                    }
                    Self::fetch_url(url, &part, pack_id, name, &app, &cancel).await?;
                    std::fs::rename(&part, &dest).map_err(|e| format!("STT_FINALIZE ({}): {}", name, e))?;
                }
            }
        }
        if !stt_engine::stt_pack_status(def).ready {
            return Err("STT_INCOMPLETE: required files still missing after download.".to_string());
        }
        stt_engine::stt_drop_engine(pack_id);
        Self::emit(&app, pack_id, "", "done", 1, 1, "Download complete.");
        Ok("done".to_string())
    }
    pub async fn download_vad(app: Option<AppHandle>) -> Result<String, String> {
        let dest = stt_engine::vad_path();
        if dest.is_file() && std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(0) > 0 {
            return Err("STT_ALREADY_EXISTS: the Silero VAD model is already downloaded.".to_string());
        }
        if let Some(parent) = dest.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("STT_MKDIR: {}", e))?;
        }
        let part = dest.with_extension("onnx.part");
        let cancel = Arc::new(AtomicBool::new(false));
        {
            let mut slot = active_slot().lock().map_err(|e| e.to_string())?;
            if let Some(active) = slot.as_ref() {
                return Err(format!("STT_ALREADY_DOWNLOADING: \"{}\" is in progress.", active.pack_id));
            }
            *slot = Some(ActiveSttDownload {
                pack_id: "silero-vad".to_string(),
                cancel: cancel.clone(),
            });
        }
        let _guard = SlotGuard;
        Self::fetch_url(stt_engine::SILERO_VAD_URL, &part, "silero-vad", "silero_vad.onnx", &app, &cancel)
            .await?;
        std::fs::rename(&part, &dest).map_err(|e| format!("STT_FINALIZE (silero_vad.onnx): {}", e))?;
        Self::emit(&app, "silero-vad", "", "done", 1, 1, "Download complete.");
        Ok("done".to_string())
    }
    pub fn vad_installed() -> bool {
        stt_engine::vad_path().is_file()
    }
}
