use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};
use chrono::Local;
use crate::services::path_resolver::PathResolver;
pub struct AppLogger;
static CURRENT_LOG: OnceLock<RwLock<Option<PathBuf>>> = OnceLock::new();
static ROTATION_SEQ: OnceLock<RwLock<u32>> = OnceLock::new();
static INITIALIZED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static EARLY_BUFFER: OnceLock<Mutex<Vec<String>>> = OnceLock::new();
static LAST_LINE: OnceLock<Mutex<Option<(String, Instant)>>> = OnceLock::new();
const KEEP_FILES: usize = 20;
const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;
fn slot() -> &'static RwLock<Option<PathBuf>> {
    CURRENT_LOG.get_or_init(|| RwLock::new(None))
}
fn rotation_seq() -> &'static RwLock<u32> {
    ROTATION_SEQ.get_or_init(|| RwLock::new(0))
}
fn early_buffer() -> &'static Mutex<Vec<String>> {
    EARLY_BUFFER.get_or_init(|| Mutex::new(Vec::new()))
}
fn last_line() -> &'static Mutex<Option<(String, Instant)>> {
    LAST_LINE.get_or_init(|| Mutex::new(None))
}
fn is_duplicate_line(key: &str) -> bool {
    const WINDOW: Duration = Duration::from_millis(250);
    let now = Instant::now();
    let Ok(mut slot) = last_line().lock() else {
        return false;
    };
    if let Some((previous, at)) = slot.as_ref() {
        if previous == key && now.duration_since(*at) < WINDOW {
            *slot = Some((key.to_string(), now));
            return true;
        }
    }
    *slot = Some((key.to_string(), now));
    false
}
impl AppLogger {
    pub fn dir() -> PathBuf {
        let d = PathResolver::resolve_write("logs");
        let _ = fs::create_dir_all(&d);
        d
    }
    pub fn init() {
        if let Ok(mut s) = rotation_seq().write() {
            *s = 0;
        }
        let dir = Self::dir();
        let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
        let file = dir.join(format!("sow_{}.log", stamp));
        Self::set_current(file);
        INITIALIZED.store(true, std::sync::atomic::Ordering::SeqCst);
        Self::write_line(
            "INFO",
            "root",
            &format!(
                "Logging started (SoW v{}, {}).",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS
            ),
        );
        let early: Vec<String> = early_buffer()
            .lock()
            .map(|mut b| std::mem::take(&mut *b))
            .unwrap_or_default();
        for line in early {
            Self::write_raw(&line);
        }
        Self::prune();
    }
    fn set_current(file: PathBuf) {
        if let Ok(mut s) = slot().write() {
            *s = Some(file);
        }
    }
    pub fn current_file() -> Option<PathBuf> {
        slot().read().ok().and_then(|s| s.clone())
    }
    fn next_file(dir: &std::path::Path) -> PathBuf {
        let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
        let base = format!("sow_{}", stamp);
        let mut candidate = dir.join(format!("{}.log", base));
        let mut n = match rotation_seq().write() {
            Ok(mut g) => {
                *g += 1;
                *g
            }
            Err(_) => 1,
        };
        while candidate.exists() {
            candidate = dir.join(format!("{}_{}.log", base, n));
            n += 1;
        }
        candidate
    }
    fn active_file() -> PathBuf {
        if let Some(f) = Self::current_file() {
            if fs::metadata(&f).map(|m| m.len()).unwrap_or(0) < MAX_FILE_BYTES {
                return f;
            }
        }
        let dir = Self::dir();
        let file = Self::next_file(&dir);
        Self::set_current(file.clone());
        file
    }
    fn write_line(level: &str, target: &str, message: &str) {
        let key = format!("{}|{}|{}", level, target, message);
        if is_duplicate_line(&key) {
            return;
        }
        let ts = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let line = format!("{} [{}] - {}: {}\n", ts, level, target, Self::sanitize_message(message));
        if !INITIALIZED.load(std::sync::atomic::Ordering::SeqCst) {
            if let Ok(mut b) = early_buffer().lock() {
                if b.len() < 500 {
                    b.push(line);
                }
            }
            return;
        }
        Self::write_raw(&line);
    }
    fn write_raw(line: &str) {
        let file = Self::active_file();
        let res = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&file)
            .and_then(|mut f| {
                f.write_all(line.as_bytes())?;
                f.flush()?;
                let _ = f.sync_data();
                Ok(())
            });
        if res.is_err() {
            eprintln!("{}", line.trim_end());
        }
    }
    pub fn sanitize_message(raw: &str) -> String {
        const RULES: &[(&str, &str)] = &[
            (r"sk-[A-Za-z0-9_-]{8,}", "sk-***"),
            (r"(?i)xi-api-key\s*[:=]\s*\S+", "xi-api-key: ***"),
            (r"Bearer\s+[A-Za-z0-9\-._~+/=]+", "Bearer ***"),
            (r#"([?&](?:api[_-]?key|token|secret)=)[^&\s"'}]+"#, "${1}***"),
            (
                r#"(?i)["']?\b(api[_-]?key|api[_-]?token|access[_-]?token|token|secret|password)\b["']?\s*[:=]\s*["']?[^\s&"',}*][^\s&"',}]*"#,
                "$1: ***",
            ),
        ];
        let mut s = raw.to_string();
        for (pat, rep) in RULES {
            let re = regex::Regex::new(pat)
                .unwrap_or_else(|e| panic!("AppLogger scrubber rule {:?} is invalid: {}", pat, e));
            s = re.replace_all(&s, *rep).into_owned();
        }
        const CAP: usize = 2000;
        if s.len() > CAP {
            let mut end = CAP;
            while end > 0 && !s.is_char_boundary(end) {
                end -= 1;
            }
            s.truncate(end);
            s.push_str("…[truncated]");
        }
        s
    }
    fn prune() {
        let dir = Self::dir();
        let active = Self::current_file();
        if !dir.is_dir() {
            return;
        }
        let mut files: Vec<(std::time::SystemTime, PathBuf)> = fs::read_dir(&dir)
            .map(|rd| {
                rd.flatten()
                    .map(|e| e.path())
                    .filter(|p| {
                        p.extension().and_then(|e| e.to_str()) == Some("log")
                            && p.file_name()
                                .and_then(|n| n.to_str())
                                .map(|n| n.starts_with("sow_"))
                                .unwrap_or(false)
                    })
                    .filter_map(|p| {
                        fs::metadata(&p)
                            .and_then(|m| m.modified())
                            .map(|t| (t, p))
                            .ok()
                    })
                    .collect()
            })
            .unwrap_or_default();
        files.sort_by(|a, b| b.0.cmp(&a.0));
        for (_, p) in files.into_iter().skip(KEEP_FILES) {
            if Some(&p) == active.as_ref() {
                continue;
            }
            let _ = fs::remove_file(&p);
        }
    }
    pub fn log(level: &str, target: &str, message: &str) {
        Self::write_line(level, target, message);
    }
    pub fn info(target: &str, message: &str) {
        Self::log("INFO", target, message);
    }
    pub fn warn(target: &str, message: &str) {
        Self::log("WARNING", target, message);
    }
    pub fn error(target: &str, message: &str) {
        Self::log("ERROR", target, message);
    }
    pub fn base_name(path: &str) -> String {
        std::path::Path::new(path)
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.to_string())
            .unwrap_or_else(|| "(invalid path)".to_string())
    }
    pub fn host_of(url: &str) -> String {
        let u = url.trim();
        let after_scheme = u.split("://").nth(1).unwrap_or(u);
        let host = after_scheme.split(['/', '?', '#']).next().unwrap_or("");
        if host.is_empty() {
            "(invalid url)".to_string()
        } else {
            host.to_string()
        }
    }
    pub fn op_end<T, E: std::fmt::Display>(
        target: &str,
        res: &Result<T, E>,
        ok_msg: impl FnOnce(&T) -> String,
    ) {
        match res {
            Ok(v) => Self::info(target, &ok_msg(v)),
            Err(e) => Self::error(target, &format!("Failed ({}).", e)),
        }
    }
    pub fn op_err<T, E: std::fmt::Display>(target: &str, res: &Result<T, E>) {
        if let Err(e) = res {
            Self::error(target, &format!("Failed ({}).", e));
        }
    }
    pub fn tail(max_lines: usize) -> Vec<String> {
        let n = max_lines.clamp(1, 2000);
        let file = match Self::current_file() {
            Some(f) => f,
            None => return Vec::new(),
        };
        let text = fs::read_to_string(&file).unwrap_or_default();
        let lines: Vec<String> = text.lines().map(|l| l.to_string()).collect();
        if lines.len() <= n {
            lines
        } else {
            lines[lines.len() - n..].to_vec()
        }
    }
    pub fn open_dir() -> Result<String, String> {
        let dir = Self::dir();
        #[cfg(target_os = "windows")]
        {
            let _ = std::process::Command::new("explorer")
                .arg(dir.to_string_lossy().to_string())
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        #[cfg(target_os = "macos")]
        {
            let _ = std::process::Command::new("open")
                .arg(dir.to_string_lossy().to_string())
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        #[cfg(target_os = "linux")]
        {
            let _ = std::process::Command::new("xdg-open")
                .arg(dir.to_string_lossy().to_string())
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        Ok(dir.to_string_lossy().to_string())
    }
    pub fn clear() -> Result<String, String> {
        if let Ok(mut s) = slot().write() {
            *s = None;
        }
        let dir = Self::dir();
        if let Ok(rd) = fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                let is_log = p.extension().and_then(|x| x.to_str()) == Some("log")
                    && p.file_name()
                        .and_then(|n| n.to_str())
                        .map(|n| n.starts_with("sow_"))
                        .unwrap_or(false);
                if is_log {
                    let _ = fs::remove_file(&p);
                }
            }
        }
        Self::init();
        Ok(dir.to_string_lossy().to_string())
    }
}
pub fn log_info(target: &str, message: &str) {
    AppLogger::info(target, message);
}
pub fn log_warn(target: &str, message: &str) {
    AppLogger::warn(target, message);
}
pub fn log_error(target: &str, message: &str) {
    AppLogger::error(target, message);
}
