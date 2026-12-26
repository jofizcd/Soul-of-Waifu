use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};
use regex::Regex;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use crate::models::{LocalGgufModelItem, LocalServerStatus, LocalServerLaunchConfig, SystemGpuInfo, SystemHardwareInfo, LOCAL_SERVER_DEFAULT_PORT};
use crate::services::app_logger::AppLogger;
use crate::services::gguf;
use crate::services::path_resolver::PathResolver;
pub const LOCAL_SERVER_STAGE_EVENT: &str = "local-server://stage";
const STDERR_TAIL_LIMIT: usize = 50;
const DEFAULT_STARTUP_STALL_SECS: u64 = 300;
struct LocalServerInternalState {
    status: String,
    pid: Option<u32>,
    port: u16,
    launch_args: Vec<String>,
    active_model_path: Option<String>,
    gpu_layers: u32,
    context_size: u32,
    error_message: Option<String>,
    loading_stage: Option<String>,
    reachable: Option<bool>,
    offloaded_layers: Option<u32>,
    total_layers: Option<u32>,
    warning_message: Option<String>,
    stderr_tail: VecDeque<String>,
    prompt_progress: Option<f32>,
    processed_tokens: Option<u32>,
    last_log_at: Option<Instant>,
    slot_isolation_active: Option<bool>,
    slot_count: Option<u32>,
    child: Option<Child>,
}
fn get_server_state() -> &'static RwLock<LocalServerInternalState> {
    static STATE: OnceLock<RwLock<LocalServerInternalState>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(LocalServerInternalState {
            status: "stopped".to_string(),
            pid: None,
            port: LOCAL_SERVER_DEFAULT_PORT,
            launch_args: Vec::new(),
            active_model_path: None,
            gpu_layers: 33,
            context_size: 8192,
            error_message: None,
            loading_stage: None,
            reachable: None,
            offloaded_layers: None,
            total_layers: None,
            warning_message: None,
            stderr_tail: VecDeque::new(),
            prompt_progress: None,
            processed_tokens: None,
            last_log_at: None,
            slot_isolation_active: None,
            slot_count: None,
            child: None,
        })
    })
}
static GPU_INFO_CACHE: OnceLock<SystemGpuInfo> = OnceLock::new();
static GPU_LIST_CACHE: OnceLock<Vec<SystemGpuInfo>> = OnceLock::new();
static DEVICE_PROBE_CACHE: OnceLock<Mutex<HashMap<String, Vec<String>>>> = OnceLock::new();
static VULKAN_ICD_CACHE: OnceLock<Option<PathBuf>> = OnceLock::new();
const VULKAN_ICD_MANIFESTS: [&str; 6] = [
    "nv-vk64.json",
    "nv-vk32.json",
    "amd-vulkan64.json",
    "amd-vulkan32.json",
    "igvk64.json",
    "igvk32.json",
];
fn find_vulkan_icd_in(dir: &Path) -> Option<PathBuf> {
    let entries = std::fs::read_dir(dir).ok()?;
    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        for manifest in VULKAN_ICD_MANIFESTS {
            let candidate = path.join(manifest);
            if !candidate.is_file() {
                continue;
            }
            let modified = std::fs::metadata(&candidate)
                .and_then(|meta| meta.modified())
                .unwrap_or(std::time::UNIX_EPOCH);
            let replace = best
                .as_ref()
                .map(|(best_time, _)| modified > *best_time)
                .unwrap_or(true);
            if replace {
                best = Some((modified, candidate));
            }
        }
    }
    best.map(|(_, path)| path)
}
fn vulkan_icd_manifest() -> Option<PathBuf> {
    VULKAN_ICD_CACHE
        .get_or_init(|| {
            if std::env::var_os("VK_ICD_FILENAMES").is_some()
                || std::env::var_os("VK_DRIVER_FILES").is_some()
            {
                return None;
            }
            #[cfg(target_os = "windows")]
            {
                find_vulkan_icd_in(Path::new(r"C:\Windows\System32\DriverStore\FileRepository"))
            }
            #[cfg(not(target_os = "windows"))]
            {
                None
            }
        })
        .clone()
}
#[derive(Debug, Clone, Copy, Default)]
pub struct ServerHelpCapabilities {
    pub supports_parallel: bool,
    pub supports_kv_unified: bool,
}
static SERVER_HELP_CACHE: OnceLock<Mutex<HashMap<String, ((u64, Option<std::time::SystemTime>), ServerHelpCapabilities)>>> =
    OnceLock::new();
pub struct LocalServerService;
impl LocalServerService {
    pub fn format_size(bytes: u64) -> String {
        let b = bytes as f64;
        const KB: f64 = 1024.0;
        const MB: f64 = 1024.0 * 1024.0;
        const GB: f64 = 1024.0 * 1024.0 * 1024.0;
        const TB: f64 = 1024.0 * 1024.0 * 1024.0 * 1024.0;
        if b < KB {
            format!("{} B", bytes)
        } else if b < MB {
            format!("{:.2} KB", b / KB)
        } else if b < GB {
            format!("{:.2} MB", b / MB)
        } else if b < TB {
            format!("{:.2} GB", b / GB)
        } else {
            format!("{:.2} TB", b / TB)
        }
    }
    pub fn extract_quantization(file_name: &str) -> String {
        let re = Regex::new(r"(?i)(?:-|\.|\b)(IQ[1-4]_[A-Z0-9_]+|Q[0-9]_[A-Z0-9_]+|Q[0-9]_[0-9]|F16|F32|BF16)(?:\.gguf|\b)").unwrap();
        if let Some(caps) = re.captures(file_name) {
            if let Some(matched) = caps.get(1) {
                return matched.as_str().to_uppercase();
            }
        }
        "UNKNOWN".to_string()
    }
    pub fn normalize_compute_device(raw: &str) -> String {
        match raw.trim().to_uppercase().as_str() {
            "CPU" => "CPU".to_string(),
            _ => "GPU".to_string(),
        }
    }
    pub fn normalize_gpu_backend(raw: &str) -> String {
        let lower = raw.trim().to_lowercase();
        if lower.contains("cuda") || lower.contains("nvidia") {
            "CUDA (NVIDIA)".to_string()
        } else if lower.contains("hip") || lower.contains("rocm") || lower.contains("amd") {
            "HIP (AMD)".to_string()
        } else if lower.contains("sycl") || lower.contains("intel") {
            "SYCL (Intel)".to_string()
        } else {
            "Vulkan".to_string()
        }
    }
    pub fn normalize_chat_template(raw: &str) -> Option<String> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return None;
        }
        let lower = trimmed.to_lowercase();
        if lower == "auto" {
            return None;
        }
        let mapped = match lower.as_str() {
            "chatml" => "chatml",
            "llama-3" | "llama 3" | "llama3" => "llama3",
            "deepseek" => "deepseek",
            "mistral" | "mistral-v1" => "mistral-v1",
            "alpaca" => "vicuna",
            "qwen" | "qwen2" | "qwen3" => "chatml",
            other => other,
        };
        Some(mapped.to_string())
    }
    pub fn resolve_server_executable(compute_device: &str, gpu_backend: &str) -> String {
        let base = "app/utils/ai_clients/backend";
        let exe = Self::server_binary_name();
        let device = Self::normalize_compute_device(compute_device);
        if device == "CPU" {
            return format!("{}/cpu/{}", base, exe);
        }
        match Self::normalize_gpu_backend(gpu_backend).as_str() {
            "Vulkan" => format!("{}/vulkan/{}", base, exe),
            "HIP (AMD)" => format!("{}/hip/{}", base, exe),
            "SYCL (Intel)" => format!("{}/sycl/{}", base, exe),
            _ => format!("{}/cuda/{}", base, exe),
        }
    }
    pub fn server_binary_name() -> &'static str {
        if cfg!(target_os = "windows") {
            "llama-server.exe"
        } else {
            "llama-server"
        }
    }
    pub fn engine_key_for(compute_device: &str, gpu_backend: &str) -> &'static str {
        if Self::normalize_compute_device(compute_device) == "CPU" {
            return "cpu";
        }
        match Self::normalize_gpu_backend(gpu_backend).as_str() {
            "CUDA (NVIDIA)" => "cuda",
            "HIP (AMD)" => "hip",
            "SYCL (Intel)" => "sycl",
            _ => "vulkan",
        }
    }
    const KV_CACHE_TYPES: [&'static str; 9] = ["f32", "f16", "bf16", "q8_0", "q4_0", "q4_1", "iq4_nl", "q5_0", "q5_1"];
    fn normalize_kv_cache_type(raw: &str) -> String {
        let lower = raw.trim().to_lowercase();
        if Self::KV_CACHE_TYPES.contains(&lower.as_str()) {
            lower
        } else {
            "f16".to_string()
        }
    }
    fn managed_flag_key(flag: &str) -> Option<&'static str> {
        let name = flag.split('=').next().unwrap_or(flag);
        match name {
            "-m" | "--model" => Some("model"),
            "-c" | "--ctx-size" => Some("ctx"),
            "--host" => Some("host"),
            "--port" => Some("port"),
            "-np" | "--parallel" => Some("parallel"),
            "-kvu" | "--kv-unified" | "-no-kvu" | "--no-kv-unified" => Some("kv-unified"),
            "-ngl" | "--gpu-layers" | "--n-gpu-layers" => Some("ngl"),
            "-fa" | "--flash-attn" => Some("fa"),
            "-ctk" | "--cache-type-k" => Some("ctk"),
            "-ctv" | "--cache-type-v" => Some("ctv"),
            "-lm" | "--load-mode" => Some("load-mode"),
            "-b" | "--batch-size" => Some("batch"),
            "-ub" | "--ubatch-size" => Some("ubatch"),
            "--moe-cache-mib" => Some("moe-cache-mib"),
            "--moe-cache-cpu-share" => Some("moe-cache-cpu-share"),
            "-ncmoe" | "--n-cpu-moe" => Some("ncmoe"),
            "-t" | "--threads" => Some("threads"),
            "-tb" | "--threads-batch" => Some("threads-batch"),
            "-rea" | "--reasoning" => Some("reasoning"),
            "--reasoning-budget" => Some("reasoning-budget"),
            "--reasoning-format" => Some("reasoning-format"),
            "--chat-template" | "--chat-template-file" => Some("chat-template"),
            "--jinja" | "--no-jinja" => Some("jinja"),
            "--model-draft" | "-md" | "--spec-draft-model" => Some("draft"),
            "--draft-max" | "--spec-draft-n-max" => Some("draft-max"),
            "--draft-min" => Some("draft-min"),
            "--draft-p-min" => Some("draft-p-min"),
            "--spec-type" => Some("spec-type"),
            "--mmproj" => Some("mmproj"),
            "--main-gpu" => Some("main-gpu"),
            "--split-mode" => Some("split-mode"),
            "--tensor-split" => Some("tensor-split"),
            _ => None,
        }
    }
    fn managed_flag_takes_value(key: &str) -> bool {
        !matches!(key, "jinja" | "kv-unified")
    }
    pub fn custom_args_conflict_slot_isolation(raw: &str) -> bool {
        Self::split_custom_args(raw).iter().any(|part| {
            let name = part.split('=').next().unwrap_or(part).to_lowercase();
            matches!(
                name.as_str(),
                "-np" | "--parallel" | "-kvu" | "--kv-unified" | "-no-kvu" | "--no-kv-unified"
            )
        })
    }
    pub fn parse_server_help_capabilities(help: &str) -> ServerHelpCapabilities {
        let lower = help.to_lowercase();
        ServerHelpCapabilities {
            supports_parallel: lower.contains("--parallel"),
            supports_kv_unified: lower.contains("--kv-unified") || lower.contains("-kvu"),
        }
    }
    fn probe_server_help_capabilities(exe_path: &Path) -> ServerHelpCapabilities {
        let key = exe_path.to_string_lossy().to_string();
        let meta = std::fs::metadata(exe_path).ok();
        let stamp = match meta {
            Some(m) => (m.len(), m.modified().ok()),
            None => return ServerHelpCapabilities::default(),
        };
        let cache = SERVER_HELP_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some((cached_stamp, caps)) = guard.get(&key) {
                if *cached_stamp == stamp {
                    return *caps;
                }
            }
        }
        let caps = (|| -> ServerHelpCapabilities {
            let working_dir = exe_path.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| PathBuf::from("."));
            let mut cmd = std::process::Command::new(exe_path);
            cmd.arg("--help").current_dir(&working_dir);
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
            match cmd.output() {
                Ok(out) => {
                    let combined = format!(
                        "{}\n{}",
                        String::from_utf8_lossy(&out.stdout),
                        String::from_utf8_lossy(&out.stderr)
                    );
                    Self::parse_server_help_capabilities(&combined)
                }
                Err(_) => ServerHelpCapabilities::default(),
            }
        })();
        if let Ok(mut guard) = cache.lock() {
            guard.insert(key, (stamp, caps));
        }
        caps
    }
    fn merge_custom_args(mut args: Vec<String>, parts: &[String]) -> Vec<String> {
        let mut i = 0;
        while i < parts.len() {
            let mut flag = parts[i].clone();
            if flag == "--draft-max" || flag.starts_with("--draft-max=") {
                flag = flag.replacen("--draft-max", "--spec-draft-n-max", 1);
            }
            if let Some(key) = Self::managed_flag_key(flag.as_str()) {
                let mut j = 0;
                while j < args.len() {
                    let existing_key = Self::managed_flag_key(&args[j]);
                    if existing_key == Some(key) {
                        let takes_value = Self::managed_flag_takes_value(key) && !args[j].contains('=');
                        let end = if takes_value && j + 1 < args.len() { j + 2 } else { j + 1 };
                        args.drain(j..end);
                        continue;
                    }
                    j += 1;
                }
            }
            let inline = flag.contains('=');
            args.push(flag.clone());
            if !inline {
                if let Some(key) = Self::managed_flag_key(flag.as_str()) {
                    if Self::managed_flag_takes_value(key) && i + 1 < parts.len() {
                        i += 1;
                        args.push(parts[i].clone());
                    }
                }
            }
            i += 1;
        }
        args
    }
    fn display_args(args: &[String]) -> Vec<String> {
        let mut secret = false;
        args.iter().map(|arg| {
            if secret {
                secret = false;
                return "[redacted]".into();
            }
            let name = arg.split('=').next().unwrap_or(arg);
            if matches!(name, "--api-key" | "--hf-token" | "-hft" | "--huggingface-token" | "--rpc-key") {
                if arg.contains('=') {
                    return format!("{name}=[redacted]");
                }
                secret = true;
            }
            arg.clone()
        }).collect()
    }
    pub fn build_llama_server_args(config: &LocalServerLaunchConfig, port: u16) -> Vec<String> {
        let ctx_arg = if config.context_size <= 0 { "0".to_string() } else { config.context_size.to_string() };
        let device = Self::normalize_compute_device(&config.compute_device);
        let backend = Self::normalize_gpu_backend(&config.gpu_backend);
        let is_cpu = device == "CPU";
        let isolate_slots = config.isolate_background_slots;
        let mut args = vec![
            "-m".to_string(), config.model_path.clone(),
            "-c".to_string(), ctx_arg,
            "--host".to_string(), "127.0.0.1".to_string(),
            "--port".to_string(), port.to_string(),
            "--parallel".to_string(), if isolate_slots { "2".to_string() } else { "1".to_string() },
        ];
        if isolate_slots {
            args.push("--kv-unified".to_string());
        }
        if !config.enable_reasoning_mode || config.reasoning_effort.trim().eq_ignore_ascii_case("none") {
            args.extend(["--reasoning-budget".to_string(), "0".to_string(), "--reasoning".to_string(), "off".to_string()]);
        } else {
            let budget: Option<&str> = match config.reasoning_effort.trim().to_lowercase().as_str() {
                "low" => Some("1000"),
                "medium" => Some("4000"),
                "high" => Some("10000"),
                "xhigh" => Some("20000"),
                _ => None,
            };
            if let Some(b) = budget {
                args.extend(["--reasoning-budget".to_string(), b.to_string()]);
            }
            args.extend(["--reasoning-format".to_string(), "auto".to_string()]);
        }
        args.push("--jinja".to_string());
        if let Some(tmpl) = Self::normalize_chat_template(&config.chat_template) {
            args.extend(["--chat-template".to_string(), tmpl]);
        }
        if !config.draft_model.trim().is_empty() {
            let draft = config.draft_model.trim().to_string();
            let spec = if draft.to_lowercase().contains("mtp") { "draft-mtp" } else { "draft-simple" };
            args.extend(["--model-draft".to_string(), draft]);
            args.extend(["--spec-type".to_string(), spec.to_string()]);
            if config.draft_max > 0 {
                args.extend(["--spec-draft-n-max".to_string(), config.draft_max.to_string()]);
            }
        }
        if !config.mmproj_path.trim().is_empty() {
            args.extend(["--mmproj".to_string(), config.mmproj_path.trim().to_string()]);
        }
        let kv_type = Self::normalize_kv_cache_type(&config.kv_cache_type);
        let flash_attention = config.enable_flash_attention;
        let value_type = match config.value_cache_type.as_str() {
            "" | "auto" if !flash_attention || (!is_cpu && backend == "Vulkan") => "f16".into(),
            "" | "auto" => kv_type.clone(),
            raw => Self::normalize_kv_cache_type(raw),
        };
        if !is_cpu {
            let gpu_layers = if config.gpu_layers >= 99 {
                "auto".to_string()
            } else {
                config.gpu_layers.to_string()
            };
            args.extend(["-ngl".to_string(), gpu_layers]);
            args.extend(Self::gpu_placement_args_auto(config.main_gpu, &config.tensor_split));
        }
        if config.cpu_threads > 0 {
            args.extend(["--threads".to_string(), config.cpu_threads.to_string(),
                        "--threads-batch".to_string(), config.cpu_threads.to_string()]);
        }
        args.extend(["-fa".to_string(), if flash_attention { "on" } else { "off" }.to_string()]);
        if config.enable_mlock {
            args.extend(["--load-mode".to_string(), "mmap+mlock".to_string()]);
        }
        args.extend(["--cache-type-k".into(), kv_type, "--cache-type-v".into(), value_type]);
        if config.prompt_batch_size > 0 {
            let micro = if config.micro_batch_size == 0 { 512 } else { config.micro_batch_size };
            args.extend(["--batch-size".into(), config.prompt_batch_size.to_string(),
                         "--ubatch-size".into(), micro.min(config.prompt_batch_size).to_string()]);
        }
        if !is_cpu && config.moe_cache_mib > 0 {
            args.extend(["--moe-cache-mib".to_string(),config.moe_cache_mib.to_string(),"--moe-cache-cpu-share".to_string(),config.moe_cache_cpu_share.clamp(0.0,1.0).to_string()]);
        }
        if !is_cpu && config.cpu_moe_layers > 0 {
            args.extend(["--n-cpu-moe".to_string(), config.cpu_moe_layers.to_string()]);
        }
        let custom = config.custom_args.trim();
        if !custom.is_empty() {
            let parts = Self::split_custom_args(custom);
            args = Self::merge_custom_args(args, &parts);
        }
        args
    }
    pub fn parse_tensor_split(raw: &str) -> Option<String> {
        let parts: Vec<&str> = raw.split(|c: char| c == ',' || c.is_whitespace()).filter(|s| !s.is_empty()).collect();
        if parts.is_empty() || parts.len() > 16 {
            return None;
        }
        let mut nums = Vec::with_capacity(parts.len());
        for p in parts {
            match p.parse::<f32>() {
                Ok(n) if n.is_finite() && n > 0.0 => nums.push(n),
                _ => return None,
            }
        }
        if nums.is_empty() {
            return None;
        }
        Some(nums.iter().map(|n| {
            if n.fract() == 0.0 { format!("{}", *n as i64) } else { format!("{}", n) }
        }).collect::<Vec<_>>().join(","))
    }
    pub fn even_tensor_split(count: usize) -> Option<String> {
        if count < 2 {
            return None;
        }
        let share = 100.0 / count as f64;
        let formatted = if (share.fract() * 10.0).round() == 0.0 {
            format!("{}", share as i64)
        } else {
            format!("{:.1}", share)
        };
        let joined = std::iter::repeat(formatted)
            .take(count)
            .collect::<Vec<_>>()
            .join(",");
        Self::parse_tensor_split(&joined)
    }
    pub fn gpu_placement_args(main_gpu: i32, tensor_split: &str, gpu_count: usize) -> Vec<String> {
        let mut args = Vec::new();
        let split = Self::parse_tensor_split(tensor_split);
        if main_gpu >= 0 {
            args.extend(["--main-gpu".to_string(), main_gpu.to_string()]);
            if let Some(s) = split {
                args.extend(["--tensor-split".to_string(), s]);
            } else {
                args.extend(["--split-mode".to_string(), "none".to_string()]);
            }
        } else if main_gpu == -2 {
            if let Some(s) = split.or_else(|| Self::even_tensor_split(gpu_count)) {
                args.extend(["--tensor-split".to_string(), s]);
            }
        } else if let Some(s) = split {
            args.extend(["--tensor-split".to_string(), s]);
        }
        args
    }
    pub fn gpu_placement_args_auto(main_gpu: i32, tensor_split: &str) -> Vec<String> {
        let needs_count = main_gpu == -2 && Self::parse_tensor_split(tensor_split).is_none();
        let count = if needs_count { Self::detect_system_gpus().len() } else { 0 };
        Self::gpu_placement_args(main_gpu, tensor_split, count)
    }
    pub fn split_custom_args(raw: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut cur = String::new();
        let mut in_single = false;
        let mut in_double = false;
        let mut escaped = false;
        let mut has_cur = false;
        for ch in raw.chars() {
            if escaped {
                cur.push(ch);
                has_cur = true;
                escaped = false;
                continue;
            }
            match ch {
                '\\' if !in_single => {
                    escaped = true;
                }
                '\'' if !in_double => {
                    in_single = !in_single;
                    has_cur = true;
                }
                '"' if !in_single => {
                    in_double = !in_double;
                    has_cur = true;
                }
                c if c.is_whitespace() && !in_single && !in_double => {
                    if has_cur {
                        out.push(std::mem::take(&mut cur));
                        has_cur = false;
                    }
                }
                c => {
                    cur.push(c);
                    has_cur = true;
                }
            }
        }
        if escaped {
            cur.push('\\');
        }
        if has_cur {
            out.push(cur);
        }
        out
    }
    pub fn is_ignored_folder(name: &str) -> bool {
        let lower = name.to_lowercase();
        lower.starts_with('.')
            || lower == "node_modules"
            || lower == "appdata"
            || lower == "application data"
            || lower == "local settings"
            || lower == "$recycle.bin"
            || lower == "system volume information"
            || lower == "windows"
            || lower == "program files"
            || lower == "program files (x86)"
            || lower == "target"
            || lower == "dist"
            || lower == "build"
            || lower == "vendor"
            || lower == "venv"
            || lower == ".venv"
            || lower == "env"
            || lower == "__pycache__"
            || lower == "temp"
            || lower == "tmp"
    }
    pub fn resolve_models_dir(models_dir: Option<&str>) -> PathBuf {
        let dir = match models_dir {
            Some(d) if !d.trim().is_empty() => {
                let clean = d.trim().trim_matches('"').trim_matches('\'');
                let p = PathBuf::from(clean);
                if p.is_absolute() {
                    p
                } else {
                    PathResolver::resolve_write(clean)
                }
            }
            _ => PathResolver::resolve_write("assets/local_llm"),
        };
        let _ = std::fs::create_dir_all(&dir);
        dir
    }
    fn visit_gguf_dir(dir: &Path, out: &mut Vec<PathBuf>, depth: u8) {
        if depth > 10 || out.len() >= 500 {
            return;
        }
        let entries = match std::fs::read_dir(dir) {
            Ok(e) => e,
            Err(_) => return,
        };
        for entry in entries.flatten() {
            if out.len() >= 500 {
                break;
            }
            let path = entry.path();
            let file_type = match entry.file_type() {
                Ok(ft) => ft,
                Err(_) => continue,
            };
            if file_type.is_symlink() {
                if let Ok(meta) = std::fs::metadata(&path) {
                    if meta.is_file() {
                        let is_gguf = path.extension().and_then(|s| s.to_str()).map(|e| e.eq_ignore_ascii_case("gguf")).unwrap_or(false);
                        if is_gguf {
                            out.push(path);
                        }
                    }
                }
                continue;
            }
            if file_type.is_dir() {
                if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                    if Self::is_ignored_folder(name) {
                        continue;
                    }
                }
                Self::visit_gguf_dir(&path, out, depth + 1);
            } else if file_type.is_file() {
                let is_gguf = path.extension().and_then(|s| s.to_str()).map(|e| e.eq_ignore_ascii_case("gguf")).unwrap_or(false);
                if is_gguf {
                    out.push(path);
                }
            }
        }
    }
    fn stem_id(file_name: &str) -> String {
        let stem = if file_name.len() > 5 && file_name[file_name.len() - 5..].eq_ignore_ascii_case(".gguf") {
            &file_name[..file_name.len() - 5]
        } else {
            file_name
        };
        stem.to_lowercase()
    }
    pub fn scan_local_models_in(models_dir: Option<&str>) -> Vec<LocalGgufModelItem> {
        let dir = Self::resolve_models_dir(models_dir);
        let mut paths = Vec::new();
        if dir.is_dir() {
            Self::visit_gguf_dir(&dir, &mut paths, 0);
        }
        let active_model = get_server_state()
            .read()
            .ok()
            .and_then(|s| s.active_model_path.clone());
        let active_norm = active_model.as_deref().map(|p| p.replace('\\', "/"));
        let mut models = Vec::new();
        let mut seen_ids: HashSet<String> = HashSet::new();
        for path in paths {
            let file_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
            let size_bytes = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            let full_path = path.to_string_lossy().replace('\\', "/");
            let mut id = Self::stem_id(&file_name);
            if id.is_empty() {
                id = full_path.to_lowercase();
            }
            let base_id = id.clone();
            let mut n = 2;
            while seen_ids.contains(&id) {
                id = format!("{}-{}", base_id, n);
                n += 1;
            }
            seen_ids.insert(id.clone());
            let gguf_meta = gguf::read_metadata_cached(&path);
            let quantization = gguf_meta
                .as_ref()
                .and_then(|m| m.quantization.clone())
                .unwrap_or_else(|| Self::extract_quantization(&file_name));
            let is_loaded = active_norm.as_deref() == Some(full_path.as_str());
            models.push(LocalGgufModelItem {
                id,
                file_name,
                full_path,
                size_bytes,
                size_formatted: Self::format_size(size_bytes),
                quantization,
                is_loaded,
                gguf: gguf_meta,
            });
        }
        models.sort_by(|a, b| a.file_name.cmp(&b.file_name));
        models
    }
    pub fn scan_local_models() -> Vec<LocalGgufModelItem> {
        Self::scan_local_models_in(None)
    }
    pub fn classify_log_stage(line: &str) -> Option<(&'static str, bool)> {
        let lower = line.to_lowercase();
        if lower.contains("load_model: loading model") {
            Some(("ENGINE_INIT", false))
        } else if lower.contains("load_model: initializing") {
            Some(("ALLOCATING_CONTEXT", false))
        } else if lower.contains("load:") || lower.contains("w load:") {
            Some(("VERIFYING_GGUF", false))
        } else if lower.contains("model loaded") {
            Some(("FINALIZING", false))
        } else if lower.contains("listening on http") || lower.contains("all slots are idle") {
            Some(("ONLINE", true))
        } else if lower.contains("slot launch_slot_") {
            Some(("GENERATING", false))
        } else if lower.contains("slot release:") {
            Some(("ONLINE", false))
        } else {
            None
        }
    }
    fn emit_stage(app: &Option<AppHandle>, stage: &str, message: &str) {
        Self::emit_stage_meta(app, stage, message, None, None, None);
    }
    fn emit_stage_meta(
        app: &Option<AppHandle>,
        stage: &str,
        message: &str,
        progress: Option<f32>,
        processed_tokens: Option<u32>,
        warning: Option<&str>,
    ) {
        if let Some(handle) = app {
            let mut payload = serde_json::json!({
                "stage": stage,
                "message": message,
            });
            if let Some(p) = progress {
                payload["progress"] = serde_json::json!(p);
            }
            if let Some(n) = processed_tokens {
                payload["processedTokens"] = serde_json::json!(n);
            }
            if let Some(w) = warning {
                payload["warning"] = serde_json::json!(w);
            }
            let _ = handle.emit(LOCAL_SERVER_STAGE_EVENT, payload);
        }
    }
    pub fn parse_prompt_progress(line: &str) -> Option<(f32, Option<u32>)> {
        let lower = line.to_lowercase();
        if !lower.contains("prompt processing") {
            return None;
        }
        let progress = lower
            .split("progress")
            .nth(1)
            .and_then(|tail| tail.split(|c: char| c == '=' || c == ',').nth(1))
            .and_then(|v| v.trim().parse::<f32>().ok())
            .map(|v| v.clamp(0.0, 1.0));
        let processed = lower
            .split("n_tokens")
            .nth(1)
            .and_then(|tail| tail.split(|c: char| c == '=' || c == ',').nth(1))
            .and_then(|v| v.trim().parse::<u32>().ok());
        match (progress, processed) {
            (None, None) => None,
            (p, n) => Some((p.unwrap_or(0.0), n)),
        }
    }
    fn push_stderr_tail(st: &mut LocalServerInternalState, line: &str) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return;
        }
        st.stderr_tail.push_back(trimmed.chars().take(500).collect());
        while st.stderr_tail.len() > STDERR_TAIL_LIMIT {
            st.stderr_tail.pop_front();
        }
    }
    fn stderr_tail_string(st: &LocalServerInternalState, max_lines: usize) -> String {
        st.stderr_tail
            .iter()
            .rev()
            .take(max_lines)
            .cloned()
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n")
    }
    pub fn exit_code_hint(code: &str) -> Option<&'static str> {
        let normalized = code.trim().to_lowercase();
        let decimal = normalized.parse::<i64>().ok();
        if matches!(decimal, Some(-1073741515)) || normalized == "c0000135" || normalized == "0xc0000135" || normalized == "3221225781" {
            return Some("a required shared library is missing next to the llama-server binary — re-download this engine in Settings → LLM Settings.");
        }
        if matches!(decimal, Some(-1073741510)) || normalized == "c06d007e" || normalized == "0xc06d007e" || normalized == "3221226558" {
            return Some("a delay-loaded DLL failed (usually a missing CUDA/Vulkan runtime) — re-install this engine or its runtime pack.");
        }
        if matches!(decimal, Some(-1073741819)) || normalized == "c0000005" || normalized == "0xc0000005" || normalized == "3221225477" {
            return Some("the backend crashed (access violation) — try a different backend or update the GPU driver.");
        }
        None
    }
    fn parse_log_line(line: &str, app: &Option<AppHandle>, from_stderr: bool) {
        let lower = line.to_lowercase();
        if let Ok(mut st) = get_server_state().write() {
            st.last_log_at = Some(Instant::now());
            if from_stderr {
                Self::push_stderr_tail(&mut st, line);
            }
        }
        if lower.contains("failed to virtuallock") || lower.contains("failed to mlock") {
            let warning = "MLock is not supported on this system; the model was loaded without locking. Disable MLock to silence this warning.".to_string();
            let first_time = if let Ok(mut st) = get_server_state().write() {
                let first = st.warning_message.is_none();
                st.warning_message = Some(warning.clone());
                first
            } else {
                false
            };
            if first_time {
                Self::emit_stage_meta(app, "MLOCK_WARNING", line.trim(), None, None, Some(&warning));
                AppLogger::warn("llama-server", &warning);
            }
            return;
        }
        if let Some((progress, processed)) = Self::parse_prompt_progress(line) {
            if let Ok(mut st) = get_server_state().write() {
                st.loading_stage = Some("PROMPT_PROCESSING".to_string());
                st.prompt_progress = Some(progress);
                if processed.is_some() {
                    st.processed_tokens = processed;
                }
            }
            Self::emit_stage_meta(app, "PROMPT_PROCESSING", line.trim(), Some(progress), processed, None);
            return;
        }
        if let Some((off, total)) = Self::parse_offload_info(line) {
            if let Ok(mut st) = get_server_state().write() {
                if off.is_some() {
                    st.offloaded_layers = off;
                }
                if total.is_some() {
                    st.total_layers = total;
                }
            }
        }
        if let Some((stage, online)) = Self::classify_log_stage(line) {
            if let Ok(mut st) = get_server_state().write() {
                st.loading_stage = Some(stage.to_string());
                if stage == "GENERATING" {
                    st.prompt_progress = None;
                    st.processed_tokens = None;
                }
                if online {
                    st.status = "running".to_string();
                    st.prompt_progress = None;
                    st.processed_tokens = None;
                }
            }
            Self::emit_stage(app, stage, line.trim());
            let msg = line.trim();
            if stage == "ONLINE" && online {
                AppLogger::info("Local Server", &format!("MODEL ONLINE: {}", msg));
            } else if stage == "ERROR" {
                AppLogger::error("llama-server", msg);
            } else {
                AppLogger::info("llama-server", &format!("[{}] {}", stage, msg));
            }
        } else if lower.contains("error") || lower.contains("failed") || lower.contains("couldn't bind") {
            AppLogger::warn("llama-server", line.trim());
        }
    }
    fn spawn_log_reader<R>(reader: R, app: Option<AppHandle>, from_stderr: bool)
    where
        R: AsyncRead + Unpin + Send + 'static,
    {
        tokio::spawn(async move {
            let mut reader = BufReader::new(reader);
            let mut buf: Vec<u8> = Vec::with_capacity(512);
            let mut consecutive_errors = 0u32;
            loop {
                buf.clear();
                match reader.read_until(b'\n', &mut buf).await {
                    Ok(0) => break,
                    Ok(_) => {
                        consecutive_errors = 0;
                        let line = String::from_utf8_lossy(&buf);
                        let line = line.trim_end_matches(['\r', '\n']);
                        if line.is_empty() {
                            continue;
                        }
                        Self::parse_log_line(line, &app, from_stderr);
                    }
                    Err(e) => {
                        consecutive_errors += 1;
                        AppLogger::warn("llama-server", &format!("log read error ({}): {}", if from_stderr { "stderr" } else { "stdout" }, e));
                        if consecutive_errors >= 5 {
                            break;
                        }
                        tokio::time::sleep(Duration::from_millis(50)).await;
                    }
                }
            }
        });
    }
    pub fn parse_offload_info(line: &str) -> Option<(Option<u32>, Option<u32>)> {
        let lower = line.to_lowercase();
        if let Some(pos) = lower.find("offloaded") {
            let tail = &lower[pos + "offloaded".len()..];
            let mut nums = tail
                .split(|c: char| !c.is_ascii_digit())
                .filter(|s| !s.is_empty())
                .filter_map(|s| s.parse::<u32>().ok());
            if let (Some(x), Some(y)) = (nums.next(), nums.next()) {
                if lower[pos..].contains("layer") {
                    return Some((Some(x), Some(y)));
                }
            }
        }
        if let Some(pos) = lower.find("offloading") {
            let tail = &lower[pos + "offloading".len()..];
            if tail.contains("repeating") && tail.contains("layer") {
                let n = tail
                    .split(|c: char| !c.is_ascii_digit())
                    .filter(|s| !s.is_empty())
                    .filter_map(|s| s.parse::<u32>().ok())
                    .next();
                if let Some(n) = n {
                    return Some((None, Some(n)));
                }
            }
        }
        None
    }
    fn probe_output(program: &str, args: &[&str]) -> std::io::Result<std::process::Output> {
        let mut cmd = std::process::Command::new(program);
        cmd.args(args);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        cmd.output()
    }
    pub fn parse_device_list(output: &str) -> Vec<String> {
        let mut devices = Vec::new();
        let mut in_list = false;
        for line in output.lines() {
            let trimmed = line.trim();
            if trimmed.to_lowercase().starts_with("available devices") {
                in_list = true;
                continue;
            }
            if !in_list || trimmed.is_empty() {
                continue;
            }
            if trimmed.eq_ignore_ascii_case("(none)") {
                continue;
            }
            devices.push(trimmed.to_string());
        }
        devices
    }
    pub fn probe_backend_devices(engine_key: &str) -> Vec<String> {
        let cache = DEVICE_PROBE_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some(hit) = guard.get(engine_key) {
                if !hit.is_empty() {
                    return hit.clone();
                }
            }
        }
        let key = engine_key.trim().to_lowercase();
        if !["cpu", "cuda", "vulkan", "hip", "sycl"].contains(&key.as_str()) {
            return Vec::new();
        }
        let exe_rel = format!("app/utils/ai_clients/backend/{}/{}", key, Self::server_binary_name());
        let exe = PathResolver::resolve_owned(&exe_rel);
        let devices = if exe.is_file() {
            let working_dir = exe.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| PathBuf::from("."));
            let mut cmd = std::process::Command::new(&exe);
            cmd.arg("--list-devices").current_dir(&working_dir);
            if key == "vulkan" {
                if let Some(icd) = vulkan_icd_manifest() {
                    cmd.env("VK_ICD_FILENAMES", &icd);
                }
            }
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
            match cmd.output() {
                Ok(out) => {
                    let combined = format!(
                        "{}\n{}",
                        String::from_utf8_lossy(&out.stdout),
                        String::from_utf8_lossy(&out.stderr)
                    );
                    Self::parse_device_list(&combined)
                }
                Err(e) => {
                    AppLogger::warn("Local Server", &format!("Device probe failed for {}: {}", key, e));
                    Vec::new()
                }
            }
        } else {
            Vec::new()
        };
        if let Ok(mut guard) = cache.lock() {
            guard.insert(key, devices.clone());
        }
        devices
    }
    pub fn port_available(port: u16) -> bool {
        std::net::TcpListener::bind(("127.0.0.1", port)).is_ok()
    }
    async fn wait_port_free(port: u16, timeout: Duration) -> bool {
        let deadline = Instant::now() + timeout;
        loop {
            if Self::port_available(port) {
                return true;
            }
            if Instant::now() >= deadline {
                return false;
            }
            tokio::time::sleep(Duration::from_millis(150)).await;
        }
    }
    pub fn detect_system_gpu_info() -> SystemGpuInfo {
        GPU_INFO_CACHE
            .get_or_init(Self::detect_system_gpu_info_uncached)
            .clone()
    }
    pub fn detect_system_ram() -> (u64, u32) {
        #[cfg(target_os = "windows")]
        {
            use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
            unsafe {
                let mut mem = MEMORYSTATUSEX {
                    dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
                    ..Default::default()
                };
                if GlobalMemoryStatusEx(&mut mem).is_ok() {
                    let bytes = mem.ullTotalPhys;
                    let gb = (bytes as f64 / (1024.0 * 1024.0 * 1024.0)).round() as u32;
                    return (bytes, gb);
                }
            }
        }
        let mut sys = sysinfo::System::new();
        sys.refresh_memory();
        let bytes = sys.total_memory();
        let gb = (bytes as f64 / (1024.0 * 1024.0 * 1024.0)).round() as u32;
        (bytes, gb)
    }
    pub fn detect_system_hardware_info() -> SystemHardwareInfo {
        let (ram_bytes, ram_gb) = Self::detect_system_ram();
        let gpus = Self::detect_system_gpus();
        let primary = Self::detect_system_gpu_info();
        SystemHardwareInfo {
            ram_total_gb: ram_gb,
            ram_total_bytes: ram_bytes,
            primary_gpu_name: primary.gpu_name,
            primary_vram_gb: primary.vram_gb,
            gpus,
        }
    }
    fn detect_system_gpu_info_uncached() -> SystemGpuInfo {
        let gpus = Self::detect_system_gpus_uncached();
        if let Some(best) = gpus.iter().max_by_key(|c| {
            let mut score = c.vram_gb;
            if c.vendor == "NVIDIA" {
                score += 200;
            } else if c.vendor == "AMD" {
                score += 150;
            } else if c.gpu_name.to_lowercase().contains("arc") {
                score += 120;
            }
            score
        }) {
            return best.clone();
        }
        SystemGpuInfo {
            index: 0,
            gpu_name: "Generic Graphics / CPU".to_string(),
            vendor: "Other".to_string(),
            vram_gb: 0,
            is_supported: false,
            compute_backend_recommended: "CPU".to_string(),
        }
    }
    pub fn detect_gpu_vram_gb() -> u32 {
        Self::detect_system_gpu_info().vram_gb
    }
    fn classify_video_controller(name: &str) -> (&'static str, &'static str) {
        let lower = name.to_lowercase();
        if lower.contains("nvidia") || lower.contains("geforce") || lower.contains("quadro") || lower.contains("tesla") {
            ("NVIDIA", "CUDA (NVIDIA)")
        } else if lower.contains("amd") || lower.contains("radeon") {
            ("AMD", "Vulkan")
        } else if lower.contains("intel") || lower.contains("arc") {
            ("Intel", "Vulkan")
        } else {
            ("Other", "Vulkan")
        }
    }
    pub fn parse_nvidia_smi_list(text: &str) -> Vec<SystemGpuInfo> {
        let mut out = Vec::new();
        for line in text.lines() {
            let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
            if parts.len() < 2 || parts[1].is_empty() {
                continue;
            }
            let index = parts[0].parse::<u32>().unwrap_or(out.len() as u32);
            let name = parts[1].to_string();
            let mib = parts.get(2).and_then(|m| m.parse::<u32>().ok()).unwrap_or(0);
            let vram_gb = if mib > 0 { ((mib as f64 / 1024.0).round() as u32).max(1) } else { 0 };
            out.push(SystemGpuInfo {
                index,
                gpu_name: name,
                vendor: "NVIDIA".to_string(),
                vram_gb,
                is_supported: true,
                compute_backend_recommended: "CUDA (NVIDIA)".to_string(),
            });
        }
        out
    }
    pub fn parse_video_controller_list(val: &serde_json::Value) -> Vec<SystemGpuInfo> {
        let items: Vec<&serde_json::Value> = if let Some(arr) = val.as_array() {
            arr.iter().collect()
        } else if val.is_object() {
            vec![val]
        } else {
            vec![]
        };
        let mut out = Vec::new();
        for item in items {
            let name = item.get("Name").and_then(|n| n.as_str()).unwrap_or("").trim().to_string();
            if name.is_empty() || name.to_lowercase().contains("basic display") {
                continue;
            }
            let bytes = item.get("AdapterRAM").and_then(|r| r.as_u64()).unwrap_or(0);
            let vram_gb = (bytes / (1024 * 1024 * 1024)) as u32;
            let (vendor, backend) = Self::classify_video_controller(&name);
            out.push(SystemGpuInfo {
                index: out.len() as u32,
                gpu_name: name,
                vendor: vendor.to_string(),
                vram_gb,
                is_supported: true,
                compute_backend_recommended: backend.to_string(),
            });
        }
        out
    }
    pub fn detect_system_gpus() -> Vec<SystemGpuInfo> {
        GPU_LIST_CACHE
            .get_or_init(Self::detect_system_gpus_uncached)
            .clone()
    }
    fn detect_system_gpus_uncached() -> Vec<SystemGpuInfo> {
        let mut nvidia_gpus: Vec<SystemGpuInfo> = Vec::new();
        if let Ok(out) = Self::probe_output(
            "nvidia-smi",
            &["--query-gpu=index,name,memory.total", "--format=csv,noheader,nounits"],
        ) {
            if out.status.success() {
                nvidia_gpus = Self::parse_nvidia_smi_list(&String::from_utf8_lossy(&out.stdout));
            }
        }
        #[cfg_attr(not(target_os = "windows"), allow(unused_mut))]
        let mut win_gpus: Vec<SystemGpuInfo> = Vec::new();
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            if let Ok(out) = std::process::Command::new("powershell")
                .args(["-NoProfile", "-Command", "Get-CimInstance Win32_VideoController | Select-Object Name, AdapterRAM | ConvertTo-Json"])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if out.status.success() {
                    let text = String::from_utf8_lossy(&out.stdout);
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) {
                        win_gpus = Self::parse_video_controller_list(&val);
                    }
                }
            }
        }
        let mut merged: Vec<SystemGpuInfo> = Vec::new();
        for g in nvidia_gpus {
            merged.push(g);
        }
        for wg in win_gpus {
            let already_present = merged.iter().any(|m| {
                m.gpu_name.eq_ignore_ascii_case(&wg.gpu_name)
                    || (m.vendor == "NVIDIA" && wg.vendor == "NVIDIA")
            });
            if !already_present {
                let idx = merged.len() as u32;
                merged.push(SystemGpuInfo {
                    index: idx,
                    gpu_name: wg.gpu_name,
                    vendor: wg.vendor,
                    vram_gb: wg.vram_gb,
                    is_supported: wg.is_supported,
                    compute_backend_recommended: wg.compute_backend_recommended,
                });
            }
        }
        for (i, g) in merged.iter_mut().enumerate() {
            g.index = i as u32;
        }
        if merged.is_empty() {
            merged.push(SystemGpuInfo {
                index: 0,
                gpu_name: "CPU only (No GPU detected)".to_string(),
                vendor: "CPU".to_string(),
                vram_gb: 0,
                is_supported: true,
                compute_backend_recommended: "CPU (AVX2)".to_string(),
            });
        }
        merged
    }
    pub async fn probe_health(port: u16) -> bool {
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(2))
            .build()
        {
            Ok(c) => c,
            Err(_) => return false,
        };
        let base = format!("http://127.0.0.1:{}", port);
        for path in ["/health", "/v1/models"] {
            match client.get(format!("{}{}", base, path)).send().await {
                Ok(resp) if resp.status().is_success() => return true,
                _ => continue,
            }
        }
        false
    }
    pub fn parse_slots_from_props(props: &serde_json::Value) -> Option<u32> {
        let candidates = [
            props.get("total_slots"),
            props.get("n_slots"),
            props.get("slot_count"),
            props.get("slots_count"),
        ];
        for candidate in candidates.into_iter().flatten() {
            if let Some(n) = candidate.as_u64() {
                if n >= 1 {
                    return Some((n.min(64)) as u32);
                }
            }
        }
        if let Some(arr) = props.get("slots").and_then(|v| v.as_array()) {
            if !arr.is_empty() {
                return Some((arr.len().min(64)) as u32);
            }
        }
        None
    }
    pub async fn probe_server_slots(port: u16) -> Option<u32> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_millis(1500))
            .build()
            .ok()?;
        let resp = client
            .get(format!("http://127.0.0.1:{}/props", port))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let props: serde_json::Value = resp.json().await.ok()?;
        Self::parse_slots_from_props(&props)
    }
    pub async fn check_health(port: Option<u16>) -> bool {
        let p = port.unwrap_or_else(|| {
            get_server_state().read().map(|s| s.port).unwrap_or(LOCAL_SERVER_DEFAULT_PORT)
        });
        Self::probe_health(p).await
    }
    fn spawn_exit_watcher(app: Option<AppHandle>, port: u16) {
        let stall_secs = std::env::var("SOW_LLAMA_START_TIMEOUT_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(DEFAULT_STARTUP_STALL_SECS);
        tokio::spawn(async move {
            let started = Instant::now();
            loop {
                tokio::time::sleep(Duration::from_millis(500)).await;
                enum Next {
                    KeepGoing,
                    Failed(String),
                }
                let next = {
                    let Ok(mut st) = get_server_state().write() else { return; };
                    if st.status == "stopped" {
                        return;
                    }
                    if st.child.is_none() {
                        return;
                    }
                    let status = st.status.clone();
                    match st.child.as_mut().and_then(|child| child.try_wait().ok().flatten()) {
                        Some(exit_status) => {
                            let code = exit_status
                                .code()
                                .map(|c| c.to_string())
                                .unwrap_or_else(|| "signal".to_string());
                            let hint = Self::exit_code_hint(&code)
                                .map(|h| format!(" Hint: {}", h))
                                .unwrap_or_default();
                            let tail = Self::stderr_tail_string(&st, 12);
                            let base = if status == "starting" {
                                format!("SERVER_START_FAILED: llama-server exited during startup (code {}).{}", code, hint)
                            } else {
                                format!("llama-server process exited (code {}).{}", code, hint)
                            };
                            let msg = if tail.is_empty() {
                                format!("{} Check model path, RAM/VRAM (OOM?) and the engine logs.", base)
                            } else {
                                format!("{}\nLast stderr:\n{}", base, tail)
                            };
                            st.status = "error".to_string();
                            st.error_message = Some(msg.clone());
                            st.reachable = Some(false);
                            st.child.take();
                            st.pid = None;
                            Next::Failed(msg)
                        }
                        None => Next::KeepGoing,
                    }
                };
                match next {
                    Next::Failed(msg) => {
                        Self::emit_stage(&app, "ERROR", &msg);
                        AppLogger::error("Local Server", &msg);
                        return;
                    }
                    Next::KeepGoing => {}
                }
                let (status, stalled_for) = {
                    let Ok(st) = get_server_state().read() else { return; };
                    let stalled = st.last_log_at.map(|t| t.elapsed()).unwrap_or_else(|| started.elapsed());
                    (st.status.clone(), stalled)
                };
                if status == "starting" {
                    if Self::probe_health(port).await {
                        let promoted = {
                            let Ok(mut st) = get_server_state().write() else { return; };
                            if st.status == "starting" {
                                st.status = "running".to_string();
                                st.loading_stage = Some("ONLINE".to_string());
                                st.reachable = Some(true);
                                st.prompt_progress = None;
                                st.processed_tokens = None;
                                true
                            } else {
                                false
                            }
                        };
                        if promoted {
                            Self::emit_stage(&app, "ONLINE", "health check passed");
                            AppLogger::info("Local Server", &format!("MODEL ONLINE: health check passed on 127.0.0.1:{}", port));
                        }
                    } else if stalled_for >= Duration::from_secs(stall_secs) {
                        let (msg, child) = {
                            let Ok(mut st) = get_server_state().write() else { return; };
                            if st.status != "starting" {
                                continue;
                            }
                            let tail = Self::stderr_tail_string(&st, 12);
                            let msg = format!(
                                "SERVER_START_FAILED: no output from llama-server for {}s. The backend may be stuck (bad GPU driver, DLL mismatch, or an empty engine folder).\nLast stderr:\n{}",
                                stall_secs, tail
                            );
                            st.status = "error".to_string();
                            st.error_message = Some(msg.clone());
                            st.reachable = Some(false);
                            let child = st.child.take();
                            st.pid = None;
                            (msg, child)
                        };
                        if let Some(mut child) = child {
                            let _ = child.kill().await;
                            let _ = child.wait().await;
                        }
                        Self::emit_stage(&app, "ERROR", &msg);
                        AppLogger::error("Local Server", &msg);
                        return;
                    }
                }
            }
        });
    }
    pub async fn start_server(
        config: &LocalServerLaunchConfig,
        app: Option<AppHandle>,
    ) -> Result<LocalServerStatus, String> {
        let port = config.effective_port();
        let harness = cfg!(test) || std::env::var("SOW_TEST_HARNESS").map(|v| v == "1").unwrap_or(false);
        let device = Self::normalize_compute_device(&config.compute_device);
        let backend = Self::normalize_gpu_backend(&config.gpu_backend);
        let engine_key = Self::engine_key_for(&device, &backend);
        let _ = Self::stop_server().await;
        AppLogger::info(
            "Local Server",
            &format!(
                "start requested: model=\"{}\" port={} ctx={} layers={} device={}/{} engine={}",
                config.model_path,
                port,
                config.context_size,
                config.gpu_layers,
                device,
                backend,
                engine_key
            ),
        );
        let model_path = PathBuf::from(&config.model_path);
        if !model_path.is_file() {
            let resolved = PathResolver::resolve(&config.model_path);
            if !resolved.is_file() {
                let msg = format!(
                    "MODEL_NOT_FOUND: \"{}\". Select an existing .gguf file in Models Hub.",
                    config.model_path
                );
                AppLogger::error("Local Server", &msg);
                {
                    let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                    st.status = "error".to_string();
                    st.error_message = Some(msg.clone());
                    st.active_model_path = Some(config.model_path.clone());
                    st.port = port;
                }
                return Err(msg);
            }
        }
        if !harness {
            let engine = crate::services::engine_updater::EngineUpdaterService::engine_status(engine_key);
            if !engine.installed {
                let missing = if engine.missing.is_empty() {
                    String::new()
                } else {
                    format!(" Missing files: {}.", engine.missing.join(", "))
                };
                let msg = format!(
                    "ENGINE_NOT_INSTALLED: llama.cpp backend \"{}\" is not installed.{}\nOpen Settings → LLM Settings and press \"Update engine\" to download it, or select an installed backend.",
                    engine_key, missing
                );
                AppLogger::error("Local Server", &msg);
                {
                    let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                    st.status = "error".to_string();
                    st.error_message = Some(msg.clone());
                    st.active_model_path = Some(config.model_path.to_string());
                    st.port = port;
                }
                Self::emit_stage(&app, "ERROR", &msg);
                return Err(msg);
            }
        }
        let exe_rel = Self::resolve_server_executable(&config.compute_device, &config.gpu_backend);
        let exe_path = PathResolver::resolve_owned(&exe_rel);
        if !harness && !exe_path.is_file() {
            let msg = format!(
                "LLAMA_SERVER_NOT_FOUND: \"{}\". Pick matching Compute Setup (CPU/GPU + backend) and use Settings → LLM Settings → Update engine, or place binaries under {}.",
                exe_path.to_string_lossy(),
                format!("backend/{}", engine_key)
            );
            AppLogger::error("Local Server", &msg);
            {
                let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                st.status = "error".to_string();
                st.error_message = Some(msg.clone());
                st.active_model_path = Some(config.model_path.to_string());
                st.port = port;
            }
            Self::emit_stage(&app, "ERROR", &msg);
            return Err(msg);
        }
        if !harness && !Self::wait_port_free(port, Duration::from_secs(3)).await {
            let stale = Self::probe_health(port).await;
            let msg = if stale {
                format!(
                    "PORT_IN_USE: another llama-server is already answering on 127.0.0.1:{}. Stop it (Models Hub → stop, or Task Manager) and retry.",
                    port
                )
            } else {
                format!(
                    "PORT_IN_USE: 127.0.0.1:{} is occupied by another application. Free the port or change serverEndpoint in settings.",
                    port
                )
            };
            AppLogger::error("Local Server", &msg);
            {
                let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                st.status = "error".to_string();
                st.error_message = Some(msg.clone());
                st.active_model_path = Some(config.model_path.to_string());
                st.port = port;
            }
            Self::emit_stage(&app, "ERROR", &msg);
            return Err(msg);
        }
        if !config.enable_flash_attention && config.value_cache_type.starts_with('q') {
            return Err("Quantized V cache requires Flash Attention. Select Auto or F16.".into());
        }
        let requested_slot_isolation = config.isolate_background_slots;
        let custom_slot_conflict = requested_slot_isolation
            && Self::custom_args_conflict_slot_isolation(&config.custom_args);
        let mut slot_isolation_active = false;
        if requested_slot_isolation && !custom_slot_conflict {
            let probe_path = exe_path.clone();
            let caps = if harness {
                ServerHelpCapabilities { supports_parallel: true, supports_kv_unified: true }
            } else {
                match tokio::time::timeout(
                    Duration::from_secs(6),
                    tokio::task::spawn_blocking(move || Self::probe_server_help_capabilities(&probe_path)),
                )
                .await
                {
                    Ok(Ok(c)) => c,
                    _ => ServerHelpCapabilities::default(),
                }
            };
            slot_isolation_active = caps.supports_parallel && caps.supports_kv_unified;
            if !slot_isolation_active {
                AppLogger::warn(
                    "Local Server",
                    "Background slot isolation requested, but llama-server does not report both --parallel and --kv-unified in --help; using single-slot mode.",
                );
            }
        } else if custom_slot_conflict {
            AppLogger::warn(
                "Local Server",
                "Background slot isolation skipped: custom_args already configure --parallel/--kv-unified.",
            );
        }
        let mut effective_config = config.clone();
        effective_config.isolate_background_slots = slot_isolation_active;
        let args = Self::build_llama_server_args(&effective_config, port);
        let display_args = Self::display_args(&args);
        if !harness && device == "GPU" {
            let devices = Self::probe_backend_devices(engine_key);
            if devices.is_empty() {
                let warning = format!(
                    "{} reports no usable GPU devices; llama-server will run on the CPU. Install/repair the {} driver/runtime or choose another backend.",
                    engine_key, backend
                );
                AppLogger::warn("Local Server", &warning);
                if let Ok(mut st) = get_server_state().write() {
                    st.warning_message = Some(warning.clone());
                }
                Self::emit_stage_meta(&app, "WARNING", &warning, None, None, Some(&warning));
            }
        }
        if device == "GPU" {
            let placement = Self::gpu_placement_args_auto(config.main_gpu, &config.tensor_split);
            AppLogger::info(
                "Local Server",
                &format!(
                    "GPU layout: ngl={} device={} placement=[{}] flash-attn={}",
                    config.gpu_layers,
                    config.main_gpu,
                    if placement.is_empty() { "auto".to_string() } else { placement.join(" ") },
                    config.enable_flash_attention,
                ),
            );
        }
        if harness && !exe_path.exists() {
            let pid = std::process::id();
            {
                let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                st.pid = Some(pid);
                st.status = "running".to_string();
                st.launch_args = display_args.clone();
                st.active_model_path = Some(config.model_path.to_string());
                st.gpu_layers = config.gpu_layers;
                st.context_size = config.context_size.max(0) as u32;
                st.port = port;
                st.error_message = None;
                st.loading_stage = Some("ONLINE".to_string());
                st.reachable = Some(false);
                st.warning_message = None;
                st.stderr_tail.clear();
                st.prompt_progress = None;
                st.processed_tokens = None;
                st.slot_isolation_active = Some(slot_isolation_active);
                st.slot_count = None;
            }
            Self::emit_stage(&app, "ONLINE", "test-harness fallback (no llama-server binary)");
            return Ok(LocalServerStatus {
                status: "running".to_string(),
                pid: Some(pid),
                port,
                launch_args: display_args.clone(),
                active_model_path: Some(config.model_path.to_string()),
                gpu_layers: config.gpu_layers,
                context_size: config.context_size.max(0) as u32,
                error_message: None,
                loading_stage: Some("ONLINE".to_string()),
                reachable: Some(false),
                offloaded_layers: None,
                total_layers: None,
                warning_message: None,
                prompt_progress: None,
                processed_tokens: None,
                stderr_tail: None,
                slot_isolation_active: Some(slot_isolation_active),
                slot_count: None,
            });
        }
        let working_dir = exe_path.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| PathBuf::from("."));
        AppLogger::info(
            "Local Server",
            &format!("exec: {} {}", exe_path.to_string_lossy(), display_args.join(" ")),
        );
        let mut spawn_cmd = Command::new(&exe_path);
        spawn_cmd
            .args(&args)
            .current_dir(&working_dir)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if engine_key == "vulkan" {
            if let Some(icd) = vulkan_icd_manifest() {
                spawn_cmd.env("VK_ICD_FILENAMES", &icd);
                AppLogger::info(
                    "Local Server",
                    &format!("Vulkan ICD auto-detected: {}", icd.to_string_lossy()),
                );
            }
        }
        #[cfg(target_os = "windows")]
        spawn_cmd.creation_flags(0x08000000);
        let mut child = match spawn_cmd.spawn()
        {
            Ok(child) => child,
            Err(err) => {
                let msg = format!("Failed to spawn llama-server ({}): {}", exe_path.to_string_lossy(), err);
                AppLogger::error("Local Server", &msg);
                {
                    let mut st = get_server_state().write().map_err(|e| e.to_string())?;
                    st.status = "error".to_string();
                    st.error_message = Some(msg.clone());
                    st.active_model_path = Some(config.model_path.to_string());
                    st.port = port;
                }
                Self::emit_stage(&app, "ERROR", &msg);
                return Err(msg);
            }
        };
        let pid = child.id().unwrap_or(std::process::id());
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        {
            let mut st = get_server_state().write().map_err(|e| e.to_string())?;
            st.child = Some(child);
            st.pid = Some(pid);
            st.status = "starting".to_string();
            st.launch_args = display_args.clone();
            st.active_model_path = Some(config.model_path.to_string());
            st.gpu_layers = config.gpu_layers;
            st.context_size = config.context_size.max(0) as u32;
            st.port = port;
            st.error_message = None;
            st.loading_stage = None;
            st.reachable = Some(false);
            st.offloaded_layers = None;
            st.total_layers = None;
            st.stderr_tail.clear();
            st.prompt_progress = None;
            st.processed_tokens = None;
            st.last_log_at = None;
            st.slot_isolation_active = Some(slot_isolation_active);
            st.slot_count = None;
        }
        Self::emit_stage(&app, "STARTING", &format!("llama-server starting on port {} (pid {})", port, pid));
        if let Some(stdout) = stdout {
            Self::spawn_log_reader(stdout, app.clone(), false);
        }
        if let Some(stderr) = stderr {
            Self::spawn_log_reader(stderr, app.clone(), true);
        }
        tokio::time::sleep(Duration::from_secs(1)).await;
        {
            let mut st = get_server_state().write().map_err(|e| e.to_string())?;
            if let Some(child) = st.child.as_mut() {
                match child.try_wait() {
                    Ok(Some(exit_status)) if !exit_status.success() => {
                        let code = exit_status.code().map(|c| c.to_string()).unwrap_or_else(|| "signal".to_string());
                        let hint = Self::exit_code_hint(&code)
                            .map(|h| format!(" Hint: {}", h))
                            .unwrap_or_default();
                        let tail = Self::stderr_tail_string(&st, 12);
                        let msg = if tail.is_empty() {
                            format!(
                                "SERVER_START_FAILED: llama-server exited immediately (code {}).{} Check \"{}\" args, model file and free RAM/VRAM.",
                                code, hint, exe_path.to_string_lossy()
                            )
                        } else {
                            format!(
                                "SERVER_START_FAILED: llama-server exited immediately (code {}).{}\nLast stderr:\n{}",
                                code, hint, tail
                            )
                        };
                        AppLogger::error("Local Server", &msg);
                        st.status = "error".to_string();
                        st.error_message = Some(msg.clone());
                        st.reachable = Some(false);
                        st.child.take();
                        st.pid = None;
                        Self::emit_stage(&app, "ERROR", &msg);
                        return Err(msg);
                    }
                    Ok(_) => {}
                    Err(e) => {
                        let msg = format!("Failed to poll fresh llama-server process: {}", e);
                        st.status = "error".to_string();
                        st.error_message = Some(msg.clone());
                        Self::emit_stage(&app, "ERROR", &msg);
                        return Err(msg);
                    }
                }
            }
        }
        Self::spawn_exit_watcher(app, port);
        let st = get_server_state().read().map_err(|e| e.to_string())?;
        Ok(LocalServerStatus {
            status: "starting".to_string(),
            pid: Some(pid),
            port,
            launch_args: display_args.clone(),
            active_model_path: Some(config.model_path.to_string()),
            gpu_layers: config.gpu_layers,
            context_size: config.context_size.max(0) as u32,
            error_message: None,
            loading_stage: st.loading_stage.clone(),
            reachable: Some(false),
            offloaded_layers: None,
            total_layers: None,
            warning_message: st.warning_message.clone(),
            prompt_progress: st.prompt_progress,
            processed_tokens: st.processed_tokens,
            stderr_tail: None,
            slot_isolation_active: Some(slot_isolation_active),
            slot_count: None,
        })
    }
    pub async fn stop_server() -> Result<(), String> {
        let child_opt = {
            let mut st = get_server_state().write().map_err(|e| e.to_string())?;
            st.status = "stopped".to_string();
            st.pid = None;
            st.active_model_path = None;
            st.launch_args.clear();
            st.loading_stage = None;
            st.reachable = None;
            st.error_message = None;
            st.offloaded_layers = None;
            st.total_layers = None;
            st.warning_message = None;
            st.stderr_tail.clear();
            st.prompt_progress = None;
            st.processed_tokens = None;
            st.slot_isolation_active = None;
            st.slot_count = None;
            st.child.take()
        };
        if let Some(mut child) = child_opt {
            let _ = child.kill().await;
            let _ = child.wait().await;
            AppLogger::info("Local Server", "server stopped.");
        }
        Ok(())
    }
    pub fn get_status() -> Result<LocalServerStatus, String> {
        let st = get_server_state().read().map_err(|e| e.to_string())?;
        Ok(LocalServerStatus {
            status: st.status.clone(),
            pid: st.pid,
            port: st.port,
            launch_args: st.launch_args.clone(),
            active_model_path: st.active_model_path.clone(),
            gpu_layers: st.gpu_layers,
            context_size: st.context_size,
            error_message: st.error_message.clone(),
            loading_stage: st.loading_stage.clone(),
            reachable: st.reachable,
            offloaded_layers: st.offloaded_layers,
            total_layers: st.total_layers,
            warning_message: st.warning_message.clone(),
            prompt_progress: st.prompt_progress,
            processed_tokens: st.processed_tokens,
            stderr_tail: if st.stderr_tail.is_empty() { None } else { Some(Self::stderr_tail_string(&st, 20)) },
            slot_isolation_active: st.slot_isolation_active,
            slot_count: st.slot_count,
        })
    }
    pub async fn get_status_probed() -> Result<LocalServerStatus, String> {
        let snapshot = Self::get_status()?;
        if snapshot.status == "starting" || snapshot.status == "running" {
            let reachable = Self::probe_health(snapshot.port).await;
            let slots = if reachable && snapshot.slot_count.is_none() {
                Self::probe_server_slots(snapshot.port).await
            } else {
                None
            };
            if let Ok(mut st) = get_server_state().write() {
                st.reachable = Some(reachable);
                if let Some(n) = slots {
                    st.slot_count = Some(n);
                }
                if reachable && st.status == "starting" && st.child.is_some() {
                    st.status = "running".to_string();
                    st.loading_stage = Some("ONLINE".to_string());
                    st.prompt_progress = None;
                    st.processed_tokens = None;
                }
            }
            let mut out = Self::get_status()?;
            out.reachable = Some(reachable);
            return Ok(out);
        }
        Ok(snapshot)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn has_pair(args: &[String], flag: &str, value: &str) -> bool {
        args.windows(2).any(|w| w[0] == flag && w[1] == value)
    }

    #[test]
    fn build_args_keep_single_slot_by_default() {
        let config = LocalServerLaunchConfig::test_config("C:/models/test.gguf", 99, 8192);
        let args = LocalServerService::build_llama_server_args(&config, 48596);
        assert!(has_pair(&args, "--parallel", "1"));
        assert!(!args.iter().any(|a| a == "--kv-unified"));
    }

    #[test]
    fn build_args_enable_two_slots_with_unified_kv_when_requested() {
        let mut config = LocalServerLaunchConfig::test_config("C:/models/test.gguf", 99, 8192);
        config.isolate_background_slots = true;
        let args = LocalServerService::build_llama_server_args(&config, 48596);
        assert!(has_pair(&args, "--parallel", "2"));
        assert_eq!(args.iter().filter(|a| a.as_str() == "--parallel").count(), 1);
        assert_eq!(args.iter().filter(|a| a.as_str() == "--kv-unified").count(), 1);
    }

    #[test]
    fn detects_slot_flags_in_help_output() {
        let caps = LocalServerService::parse_server_help_capabilities(
            "  -np, --parallel N   number of slots\n  -kvu, --kv-unified   unified kv buffer\n",
        );
        assert!(caps.supports_parallel);
        assert!(caps.supports_kv_unified);
        let old = LocalServerService::parse_server_help_capabilities("  -np, --parallel N\n");
        assert!(old.supports_parallel);
        assert!(!old.supports_kv_unified);
    }

    #[test]
    fn parses_slots_from_props_payloads() {
        let two = serde_json::json!({ "total_slots": 2 });
        assert_eq!(LocalServerService::parse_slots_from_props(&two), Some(2));
        let arr = serde_json::json!({ "slots": [{}, {}, {}] });
        assert_eq!(LocalServerService::parse_slots_from_props(&arr), Some(3));
        let legacy = serde_json::json!({ "n_slots": 4 });
        assert_eq!(LocalServerService::parse_slots_from_props(&legacy), Some(4));
        let none = serde_json::json!({});
        assert_eq!(LocalServerService::parse_slots_from_props(&none), None);
    }

    #[test]
    fn detects_custom_args_conflicts() {
        assert!(LocalServerService::custom_args_conflict_slot_isolation("--temp 0.8 --parallel 4"));
        assert!(LocalServerService::custom_args_conflict_slot_isolation("--no-kv-unified"));
        assert!(!LocalServerService::custom_args_conflict_slot_isolation("--temp 0.8 --threads 4"));
    }

    #[test]
    fn finds_vulkan_icd_manifest_in_driver_store_layout() {
        let dir = std::env::temp_dir().join(format!("sow_vulkan_icd_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("nv_dispi.inf_amd64_test")).unwrap();
        std::fs::create_dir_all(dir.join("unrelated_driver")).unwrap();
        std::fs::write(dir.join("unrelated_driver").join("notes.txt"), "x").unwrap();
        assert!(find_vulkan_icd_in(&dir).is_none());
        let manifest = dir.join("nv_dispi.inf_amd64_test").join("nv-vk64.json");
        std::fs::write(&manifest, "{}").unwrap();
        let found = find_vulkan_icd_in(&dir).expect("icd manifest should be found");
        assert_eq!(found, manifest);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(find_vulkan_icd_in(&dir).is_none());
    }

    #[test]
    fn scan_handles_corrupt_gguf_without_failing() {
        let dir = std::env::temp_dir().join(format!("sow_scan_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("broken-Q4_K_M.gguf");
        std::fs::write(&path, b"not a gguf").unwrap();
        let models = LocalServerService::scan_local_models_in(dir.to_str());
        assert_eq!(models.len(), 1);
        assert!(models[0].gguf.is_none());
        assert_eq!(models[0].quantization, "Q4_K_M");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn scan_attaches_gguf_metadata() {
        let dir = std::env::temp_dir().join(format!("sow_scan_meta_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("model.gguf");
        let push_str = |out: &mut Vec<u8>, value: &str| {
            out.extend_from_slice(&(value.len() as u64).to_le_bytes());
            out.extend_from_slice(value.as_bytes());
        };
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"GGUF");
        bytes.extend_from_slice(&3u32.to_le_bytes());
        bytes.extend_from_slice(&0u64.to_le_bytes());
        bytes.extend_from_slice(&2u64.to_le_bytes());
        push_str(&mut bytes, "general.architecture");
        bytes.extend_from_slice(&8u32.to_le_bytes());
        push_str(&mut bytes, "llama");
        push_str(&mut bytes, "llama.context_length");
        bytes.extend_from_slice(&10u32.to_le_bytes());
        bytes.extend_from_slice(&32768u64.to_le_bytes());
        std::fs::write(&path, &bytes).unwrap();
        let models = LocalServerService::scan_local_models_in(dir.to_str());
        assert_eq!(models.len(), 1);
        let meta = models[0].gguf.as_ref().expect("gguf metadata should be attached");
        assert_eq!(meta.architecture.as_deref(), Some("llama"));
        assert_eq!(meta.context_length, Some(32768));
        assert_eq!(meta.gguf_version, 3);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
