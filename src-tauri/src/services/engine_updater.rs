use std::collections::HashMap;
use std::path::PathBuf;
use std::time::Duration;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use crate::services::path_resolver::PathResolver;
pub const ENGINE_PROGRESS_EVENT: &str = "engine://progress";
const GITHUB_API_LATEST: &str = "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest";
const GITHUB_API_RELEASES: &str = "https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=100";
pub const ENGINE_KEYS: [&str; 5] = ["cpu", "cuda", "vulkan", "hip", "sycl"];
pub const CUDA_VARIANTS: [&str; 2] = ["12.4", "13.5"];
pub const DEFAULT_CUDA_VARIANT: &str = "12.4";
#[derive(Debug, Clone)]
struct ReleaseAsset {
    name: String,
    url: String,
}
#[derive(Debug, Clone)]
struct ReleaseInfo {
    tag: String,
    html_url: String,
    assets: Vec<ReleaseAsset>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineUpdateInfo {
    pub backend: String,
    pub current: String,
    pub latest: String,
    pub update_available: bool,
    pub asset_name: Option<String>,
    pub asset_url: Option<String>,
    pub release_url: Option<String>,
    pub note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub companion_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub companion_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cuda_variant: Option<String>,
    #[serde(default)]
    pub installed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub installed_variant: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub missing_files: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub backend: String,
    pub version: String,
    pub installed: bool,
    pub missing: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cuda_variant: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineProgress {
    pub backend: String,
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub message: String,
}
pub struct EngineUpdaterService;
impl EngineUpdaterService {
    fn version_file() -> PathBuf {
        PathResolver::resolve_write("app/utils/ai_clients/backend/version.json")
    }
    fn version_file_read() -> PathBuf {
        PathResolver::resolve_owned("app/utils/ai_clients/backend/version.json")
    }
    fn backend_dir(key: &str) -> PathBuf {
        PathResolver::resolve_write(&format!("app/utils/ai_clients/backend/{}", key))
    }
    pub fn parse_version_entry(value: Option<&serde_json::Value>) -> (String, Option<String>) {
        match value {
            Some(serde_json::Value::String(s)) => (s.clone(), None),
            Some(obj) => {
                let tag = obj.get("tag").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let variant = obj.get("variant").and_then(|v| v.as_str()).map(|v| v.to_string());
                (tag, variant)
            }
            None => (String::new(), None),
        }
    }
    pub fn read_versions() -> HashMap<String, String> {
        let mut map: HashMap<String, String> = HashMap::new();
        for k in ENGINE_KEYS {
            map.insert(k.to_string(), String::new());
        }
        let path = Self::version_file_read();
        if let Ok(text) = std::fs::read_to_string(&path) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
                for k in ENGINE_KEYS {
                    let (tag, _) = Self::parse_version_entry(json.get(k));
                    map.insert(k.to_string(), tag);
                }
            }
        }
        map
    }
    pub fn read_cuda_variant() -> Option<String> {
        let text = std::fs::read_to_string(Self::version_file_read()).ok()?;
        let json: serde_json::Value = serde_json::from_str(&text).ok()?;
        let (_, variant) = Self::parse_version_entry(json.get("cuda"));
        variant
    }
    fn write_version(key: &str, tag: &str, cuda_variant: Option<&str>) -> Result<(), String> {
        let path = Self::version_file();
        let mut json: serde_json::Value = std::fs::read_to_string(&path)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_else(|| serde_json::json!({}));
        if key == "cuda" {
            let variant = Self::normalize_cuda_variant(cuda_variant.unwrap_or(DEFAULT_CUDA_VARIANT));
            json[key] = serde_json::json!({ "tag": tag, "variant": variant });
        } else {
            json[key] = serde_json::Value::String(tag.to_string());
        }
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(&path, serde_json::to_string_pretty(&json).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())
    }
    pub fn server_binary_name() -> &'static str {
        if cfg!(target_os = "windows") {
            "llama-server.exe"
        } else {
            "llama-server"
        }
    }
    pub fn bench_binary_name() -> &'static str {
        if cfg!(target_os = "windows") {
            "llama-bench.exe"
        } else {
            "llama-bench"
        }
    }
    fn lib_ext() -> &'static str {
        if cfg!(target_os = "windows") {
            "dll"
        } else if cfg!(target_os = "macos") {
            "dylib"
        } else {
            "so"
        }
    }
    fn lib_prefix() -> &'static str {
        if cfg!(target_os = "windows") {
            ""
        } else {
            "lib"
        }
    }
    #[cfg(target_os = "windows")]
    const COMMON_ENGINE_FILES: [&'static str; 6] = [
        "llama-server.exe",
        "llama.dll",
        "llama-common.dll",
        "llama-server-impl.dll",
        "ggml.dll",
        "ggml-base.dll",
    ];
    #[cfg(target_os = "macos")]
    const COMMON_ENGINE_FILES: [&'static str; 4] = [
        "llama-server",
        "libllama.dylib",
        "libggml.dylib",
        "libggml-base.dylib",
    ];
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    const COMMON_ENGINE_FILES: [&'static str; 4] = [
        "llama-server",
        "libllama.so",
        "libggml.so",
        "libggml-base.so",
    ];
    fn check_files_present(dir: &std::path::Path, files: &[&str]) -> Vec<String> {
        files
            .iter()
            .filter(|f| !dir.join(f).is_file())
            .map(|f| f.to_string())
            .collect()
    }
    fn has_any_file(dir: &std::path::Path, prefix: &str, suffix: &str) -> bool {
        std::fs::read_dir(dir)
            .map(|entries| {
                entries.flatten().any(|e| {
                    e.file_name()
                        .to_str()
                        .map(|n| n.to_lowercase().starts_with(prefix) && n.to_lowercase().ends_with(suffix))
                        .unwrap_or(false)
                })
            })
            .unwrap_or(false)
    }
    fn backend_specific_missing(key: &str, dir: &std::path::Path) -> Vec<String> {
        let mut missing = Vec::new();
        let ext = Self::lib_ext();
        let pre = Self::lib_prefix();
        match key {
            "cuda" => {
                let want = format!("{}ggml-cuda.{}", pre, ext);
                missing.extend(Self::check_files_present(dir, &[want.as_str()]));
                #[cfg(target_os = "windows")]
                {
                    if !Self::has_any_file(dir, "cudart64_", ".dll") {
                        missing.push("cudart64_*.dll".to_string());
                    }
                    if !Self::has_any_file(dir, "cublas64_", ".dll") {
                        missing.push("cublas64_*.dll".to_string());
                    }
                }
                #[cfg(target_os = "linux")]
                {
                    if ![".12", ".13", ""].iter().any(|suffix| {
                        ["libcudart", "libcublas", "libcublasLt"].iter()
                            .all(|lib| dir.join(format!("{lib}.so{suffix}")).is_file())
                    }) {
                        missing.push("Matching libcudart, libcublas and libcublasLt (.so.12 or .so.13)".to_string());
                    }
                }
                #[cfg(not(any(target_os = "windows", target_os = "linux")))]
                {
                    if !Self::has_any_file(dir, "libcudart", ".so") && !Self::has_any_file(dir, "libcudart", ".dylib") {
                        missing.push("libcudart.*".to_string());
                    }
                    if !Self::has_any_file(dir, "libcublas", ".so") && !Self::has_any_file(dir, "libcublas", ".dylib") {
                        missing.push("libcublas.*".to_string());
                    }
                }
            }
            "vulkan" => {
                let want = format!("{}ggml-vulkan.{}", pre, ext);
                missing.extend(Self::check_files_present(dir, &[want.as_str()]));
            }
            "hip" => {
                if !Self::has_any_file(dir, &format!("{}ggml-hip", pre), &format!(".{}", ext))
                    && !Self::has_any_file(dir, &format!("{}ggml-rocm", pre), &format!(".{}", ext))
                {
                    missing.push(format!("{}ggml-hip*.{}", pre, ext));
                }
            }
            "sycl" => {
                if !Self::has_any_file(dir, &format!("{}ggml-sycl", pre), &format!(".{}", ext)) {
                    missing.push(format!("{}ggml-sycl*.{}", pre, ext));
                }
            }
            _ => {}
        }
        missing
    }
    fn engine_dir(key: &str) -> PathBuf {
        let exe = PathResolver::resolve_owned(&format!("app/utils/ai_clients/backend/{}/{}", key, Self::server_binary_name()));
        exe.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| Self::backend_dir(key))
    }
    fn missing_engine_files(key: &str, dir: &std::path::Path) -> Vec<String> {
        let mut missing = Self::check_files_present(dir, &Self::COMMON_ENGINE_FILES);
        missing.extend(Self::backend_specific_missing(key, dir));
        missing
    }
    pub fn engine_status(key: &str) -> EngineStatus {
        let key = key.trim().to_lowercase();
        if !ENGINE_KEYS.contains(&key.as_str()) {
            return EngineStatus {
                backend: key,
                version: String::new(),
                installed: false,
                missing: vec!["unknown backend".to_string()],
                cuda_variant: None,
            };
        }
        let dir = Self::engine_dir(&key);
        let missing = Self::missing_engine_files(&key, &dir);
        let versions = Self::read_versions();
        let version = versions.get(&key).cloned().unwrap_or_default();
        let cuda_variant = if key == "cuda" { Self::read_cuda_variant() } else { None };
        EngineStatus {
            backend: key,
            version,
            installed: missing.is_empty(),
            missing,
            cuda_variant,
        }
    }
    pub fn engine_statuses() -> HashMap<String, EngineStatus> {
        ENGINE_KEYS
            .iter()
            .map(|k| (k.to_string(), Self::engine_status(k)))
            .collect()
    }
    pub fn engine_ready(key: &str) -> (bool, Vec<String>) {
        let status = Self::engine_status(key);
        (status.installed, status.missing)
    }
    pub fn bench_ready(key: &str) -> (bool, Vec<String>) {
        let dir = Self::engine_dir(key);
        let mut missing = Self::missing_engine_files(key, &dir);
        let bench = Self::bench_binary_name();
        if !dir.join(bench).is_file() {
            missing.push(bench.to_string());
        }
        (missing.is_empty(), missing)
    }
    pub fn build_number(tag: &str) -> Option<u64> {
        let t = tag.trim();
        if let Some(rest) = t.strip_prefix('b').or_else(|| t.strip_prefix('B')) {
            if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
                return rest.parse::<u64>().ok();
            }
            return None;
        }
        None
    }
    pub fn is_newer(current: &str, latest: &str) -> bool {
        match (Self::build_number(current), Self::build_number(latest)) {
            (Some(c), Some(l)) => l > c,
            _ => !current.eq_ignore_ascii_case(latest),
        }
    }
    pub fn asset_flavor(engine_key: &str) -> Option<&'static str> {
        match engine_key {
            "cpu" => Some("cpu"),
            "cuda" => Some("cuda-12.4"),
            "vulkan" => Some("vulkan"),
            "hip" => Some("rocm-10.0"),
            "sycl" => Some("sycl"),
            _ => None,
        }
    }
    pub fn cuda_flavor(variant: &str) -> &'static str {
        match Self::normalize_cuda_variant(variant) {
            "13.5" => "cuda-13.5",
            _ => "cuda-12.4",
        }
    }
    pub fn normalize_cuda_variant(variant: &str) -> &'static str {
        let v = variant.trim();
        if v.starts_with("13.") {
            "13.5"
        } else {
            "12.4"
        }
    }
    pub fn linux_cuda_runtime(variant: &str) -> &'static str {
        match Self::normalize_cuda_variant(variant) {
            "13.5" => "13.5",
            _ => "12.8",
        }
    }
    pub fn asset_os() -> &'static str {
        if cfg!(target_os = "windows") {
            "win"
        } else if cfg!(target_os = "macos") {
            "macos"
        } else {
            "ubuntu"
        }
    }
    pub fn asset_arch() -> &'static str {
        if cfg!(target_arch = "aarch64") {
            "arm64"
        } else {
            "x64"
        }
    }
    pub fn asset_name(tag: &str, engine_key: &str) -> Option<String> {
        let os = Self::asset_os();
        let arch = Self::asset_arch();
        if os == "macos" {
            return if engine_key == "cpu" {
                Some(format!("llama-{}-bin-macos-{}.tar.gz", tag, arch))
            } else {
                None
            };
        }
        if os == "ubuntu" && engine_key == "cpu" {
            return Some(format!("llama-{}-bin-ubuntu-{}.tar.gz", tag, arch));
        }
        let ext = if os == "win" { "zip" } else { "tar.gz" };
        let flavor: Option<String> = match os {
            "win" => Self::asset_flavor(engine_key).map(|s| s.to_string()),
            "ubuntu" => match engine_key {
                "cpu" => Some("cpu".to_string()),
                "cuda" => Some(format!("cuda-{}", Self::linux_cuda_runtime(DEFAULT_CUDA_VARIANT))),
                "vulkan" => Some("vulkan".to_string()),
                "hip" => Some("rocm-10.0".to_string()),
                "sycl" => Some("sycl-fp16".to_string()),
                _ => None,
            },
            _ => None,
        };
        flavor.map(|f| format!("llama-{}-bin-{}-{}-{}.{}", tag, os, f, arch, ext))
    }
    pub fn asset_url(tag: &str, engine_key: &str) -> Option<String> {
        Self::asset_name(tag, engine_key)
            .map(|name| format!("https://github.com/ggml-org/llama.cpp/releases/download/{}/{}", tag, name))
    }
    pub fn cudart_asset_name(tag: &str, cuda_variant: &str) -> Option<String> {
        let arch = Self::asset_arch();
        if cfg!(target_os = "windows") {
            let v = Self::normalize_cuda_variant(cuda_variant);
            Some(format!("cudart-llama-bin-win-cuda-{}-{}.zip", v, arch))
        } else if cfg!(target_os = "linux") {
            let v = Self::linux_cuda_runtime(cuda_variant);
            Some(format!("cudart-llama-{}-bin-ubuntu-cuda-{}-{}.tar.gz", tag, v, arch))
        } else {
            None
        }
    }
    pub fn cudart_asset_url(tag: &str, cuda_variant: &str) -> Option<String> {
        Self::cudart_asset_name(tag, cuda_variant)
            .map(|name| format!("https://github.com/ggml-org/llama.cpp/releases/download/{}/{}", tag, name))
    }
    pub fn asset_name_with_variant(tag: &str, engine_key: &str, cuda_variant: Option<&str>) -> Option<String> {
        if engine_key.trim().to_lowercase() == "cuda" {
            if cfg!(target_os = "macos") {
                return None;
            }
            let v = Self::normalize_cuda_variant(cuda_variant.unwrap_or(DEFAULT_CUDA_VARIANT));
            let flavor = if cfg!(target_os = "linux") {
                match v {
                    "13.5" => "cuda-13.5",
                    _ => "cuda-12.8",
                }
            } else {
                Self::cuda_flavor(v)
            };
            let ext = if cfg!(target_os = "windows") { "zip" } else { "tar.gz" };
            Some(format!("llama-{}-bin-{}-{}-{}.{}", tag, Self::asset_os(), flavor, Self::asset_arch(), ext))
        } else {
            Self::asset_name(tag, engine_key)
        }
    }
    fn engine_asset_patterns(engine_key: &str, os: &str, arch: &str) -> Vec<String> {
        let arch = regex::escape(arch);
        match os {
            "win" => match engine_key {
                "cuda" => vec![format!(r"^llama-.+-bin-win-cuda-([0-9]+\.[0-9]+)-{}\.zip$", arch)],
                "vulkan" => vec![format!(r"^llama-.+-bin-win-vulkan-{}\.zip$", arch)],
                "hip" => vec![format!(r"^llama-.+-bin-win-(?:rocm|hip)(?:-[0-9.]+)?-{}\.zip$", arch)],
                "sycl" => vec![format!(r"^llama-.+-bin-win-sycl(?:-(?:fp16|fp32))?-{}\.zip$", arch)],
                _ => vec![format!(r"^llama-.+-bin-win-cpu-{}\.zip$", arch)],
            },
            "macos" => vec![format!(r"^llama-.+-bin-macos-{}\.(?:zip|tar\.gz)$", arch)],
            _ => match engine_key {
                "cuda" => vec![format!(
                    r"^llama-.+-bin-(?:ubuntu|linux)(?:-[a-z0-9.]+)?-cuda-([0-9]+\.[0-9]+)-{}\.tar\.gz$",
                    arch
                )],
                "vulkan" => vec![format!(
                    r"^llama-.+-bin-(?:ubuntu|linux)(?:-[a-z0-9.]+)?-vulkan-{}\.tar\.gz$",
                    arch
                )],
                "hip" => vec![format!(
                    r"^llama-.+-bin-(?:ubuntu|linux)(?:-[a-z0-9.]+)?-(?:rocm|hip)(?:-[0-9.]+)?-{}\.tar\.gz$",
                    arch
                )],
                "sycl" => vec![format!(
                    r"^llama-.+-bin-(?:ubuntu|linux)(?:-[a-z0-9.]+)?-sycl(?:-(?:fp16|fp32))?-{}\.tar\.gz$",
                    arch
                )],
                _ => vec![
                    format!(r"^llama-.+-bin-(?:ubuntu|linux)-cpu(?:-[a-z0-9.]+)?-{}\.tar\.gz$", arch),
                    format!(r"^llama-.+-bin-(?:ubuntu|linux)-{}\.tar\.gz$", arch),
                ],
            },
        }
    }
    fn cudart_asset_pattern(os: &str, arch: &str) -> Option<String> {
        let arch = regex::escape(arch);
        if os == "win" {
            Some(format!(r"^cudart-llama-bin-win-cuda-([0-9]+\.[0-9]+)-{}\.zip$", arch))
        } else if os != "macos" {
            Some(format!(
                r"^cudart-llama-.+-bin-(?:ubuntu|linux)(?:-[a-z0-9.]+)?-cuda-([0-9]+\.[0-9]+)-{}\.tar\.gz$",
                arch
            ))
        } else {
            None
        }
    }
    fn variant_key(v: &str) -> (u64, u64) {
        let mut it = v.split('.');
        (
            it.next().and_then(|x| x.parse().ok()).unwrap_or(0),
            it.next().and_then(|x| x.parse().ok()).unwrap_or(0),
        )
    }
    fn pick_versioned_asset<'a>(release: &'a ReleaseInfo, pattern: &str, requested: &str) -> Option<&'a ReleaseAsset> {
        let re = regex::Regex::new(pattern).ok()?;
        let mut candidates: Vec<(&ReleaseAsset, String)> = release
            .assets
            .iter()
            .filter_map(|asset| {
                re.captures(&asset.name)
                    .and_then(|caps| caps.get(1))
                    .map(|m| (asset, m.as_str().to_string()))
            })
            .collect();
        if candidates.is_empty() {
            return None;
        }
        let want = Self::normalize_cuda_variant(requested);
        if let Some((asset, _)) = candidates.iter().find(|(_, v)| v == want) {
            return Some(*asset);
        }
        let major = Self::variant_key(want).0;
        candidates.retain(|(_, v)| Self::variant_key(v).0 == major);
        candidates.sort_by_key(|(_, v)| Self::variant_key(v));
        candidates.last().map(|(asset, _)| *asset)
    }
    fn pick_engine_asset_for<'a>(
        release: &'a ReleaseInfo,
        engine_key: &str,
        cuda_variant: Option<&str>,
        os: &str,
        arch: &str,
    ) -> Option<&'a ReleaseAsset> {
        let patterns = Self::engine_asset_patterns(engine_key, os, arch);
        if engine_key == "cuda" {
            if os == "macos" {
                return None;
            }
            let requested = cuda_variant.unwrap_or(DEFAULT_CUDA_VARIANT);
            return Self::pick_versioned_asset(release, patterns.first()?, requested);
        }
        for pattern in patterns {
            if let Ok(re) = regex::Regex::new(&pattern) {
                if let Some(asset) = release.assets.iter().find(|a| re.is_match(&a.name)) {
                    return Some(asset);
                }
            }
        }
        None
    }
    fn pick_cudart_asset_for<'a>(
        release: &'a ReleaseInfo,
        cuda_variant: &str,
        os: &str,
        arch: &str,
    ) -> Option<&'a ReleaseAsset> {
        let pattern = Self::cudart_asset_pattern(os, arch)?;
        Self::pick_versioned_asset(release, &pattern, cuda_variant)
    }
    fn available_cuda_variants_for(release: &ReleaseInfo, os: &str, arch: &str) -> Vec<String> {
        if os == "macos" {
            return Vec::new();
        }
        let Some(pattern) = Self::engine_asset_patterns("cuda", os, arch).into_iter().next() else {
            return Vec::new();
        };
        let Ok(re) = regex::Regex::new(&pattern) else {
            return Vec::new();
        };
        let mut variants: Vec<String> = release
            .assets
            .iter()
            .filter_map(|a| {
                re.captures(&a.name)
                    .and_then(|c| c.get(1))
                    .map(|m| m.as_str().to_string())
            })
            .collect();
        variants.sort_by_key(|v| Self::variant_key(v));
        variants.dedup();
        variants
    }
    fn github_client() -> Result<reqwest::Client, String> {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .user_agent(concat!("Soul-of-Waifu-Updater/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| format!("HTTP client init failed: {}", e))
    }
    fn parse_release(json: &serde_json::Value) -> Option<ReleaseInfo> {
        let tag = json.get("tag_name").and_then(|v| v.as_str())?.to_string();
        let html_url = json.get("html_url").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let assets = json
            .get("assets")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|a| {
                        Some(ReleaseAsset {
                            name: a.get("name")?.as_str()?.to_string(),
                            url: a.get("browser_download_url")?.as_str()?.to_string(),
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();
        Some(ReleaseInfo { tag, html_url, assets })
    }
    async fn fetch_latest_release(client: &reqwest::Client) -> Result<ReleaseInfo, String> {
        if let Ok(resp) = client.get(GITHUB_API_LATEST).send().await {
            if resp.status().is_success() {
                if let Ok(json) = resp.json::<serde_json::Value>().await {
                    if let Some(release) = Self::parse_release(&json) {
                        if Self::build_number(&release.tag).is_some() {
                            return Ok(release);
                        }
                    }
                }
            }
        }
        let resp = client
            .get(GITHUB_API_RELEASES)
            .send()
            .await
            .map_err(|e| format!("GitHub API unreachable: {}. Check internet connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("GitHub API returned HTTP {}", resp.status()));
        }
        let list: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("GitHub API parse error: {}", e))?;
        let mut best: Option<(u64, ReleaseInfo)> = None;
        let mut stable: Option<(String, ReleaseInfo)> = None;
        if let Some(arr) = list.as_array() {
            for rel in arr {
                let Some(release) = Self::parse_release(rel) else {
                    continue;
                };
                if let Some(n) = Self::build_number(&release.tag) {
                    if best.as_ref().map(|(b, _)| n > *b).unwrap_or(true) {
                        best = Some((n, release));
                    }
                } else if stable.is_none()
                    && !rel.get("prerelease").and_then(|v| v.as_bool()).unwrap_or(false)
                    && !rel.get("draft").and_then(|v| v.as_bool()).unwrap_or(false)
                    && release.tag.starts_with('v')
                {
                    stable = Some((release.tag.clone(), release));
                }
            }
        }
        best.map(|(_, release)| release)
            .or_else(|| stable.map(|(_, release)| release))
            .ok_or_else(|| "No nightly (bXXXX) or stable release found in recent GitHub releases.".to_string())
    }
    pub fn get_versions() -> HashMap<String, String> {
        Self::read_versions()
    }
    pub async fn check_update(engine_key: &str) -> Result<EngineUpdateInfo, String> {
        Self::check_update_with_variant(engine_key, None).await
    }
    pub async fn check_update_with_variant(
        engine_key: &str,
        cuda_variant: Option<&str>,
    ) -> Result<EngineUpdateInfo, String> {
        let key = engine_key.trim().to_lowercase();
        if !ENGINE_KEYS.contains(&key.as_str()) {
            return Err(format!("Unknown engine backend \"{}\". Expected one of: {}.", engine_key, ENGINE_KEYS.join(", ")));
        }
        let variant = if key == "cuda" {
            Some(Self::normalize_cuda_variant(cuda_variant.unwrap_or(DEFAULT_CUDA_VARIANT)).to_string())
        } else {
            None
        };
        let versions = Self::read_versions();
        let current = versions.get(&key).cloned().unwrap_or_default();
        let client = Self::github_client()?;
        let release = Self::fetch_latest_release(&client).await?;
        let latest = release.tag.clone();
        let release_url = release.html_url.clone();
        let os = Self::asset_os();
        let arch = Self::asset_arch();
        let asset = Self::pick_engine_asset_for(&release, &key, variant.as_deref(), os, arch);
        let asset_name = asset.map(|a| a.name.clone());
        let asset_url = asset.map(|a| a.url.clone());
        let companion = if key == "cuda" {
            let v = variant.clone().unwrap_or_else(|| DEFAULT_CUDA_VARIANT.to_string());
            Self::pick_cudart_asset_for(&release, &v, os, arch)
        } else {
            None
        };
        let companion_name = companion.map(|a| a.name.clone());
        let companion_url = companion.map(|a| a.url.clone());
        let note = if asset_name.is_none() {
            if key == "cuda" {
                let available = Self::available_cuda_variants_for(&release, os, arch);
                if !available.is_empty() {
                    Some(format!(
                        "CUDA {} is not published for {} {} in {}. Available CUDA runtimes: {}.",
                        variant.as_deref().unwrap_or(DEFAULT_CUDA_VARIANT),
                        os,
                        arch,
                        latest,
                        available.join(", ")
                    ))
                } else {
                    Some(format!("Upstream publishes no CUDA asset for {} {} in {}.", os, arch, latest))
                }
            } else {
                Some(format!("Upstream publishes no {} {} asset for backend \"{}\" in {}.", os, arch, key, latest))
            }
        } else if key == "cuda" && companion_name.is_none() {
            Some(format!(
                "CUDA {} runtime archive (cudart) is not published for {} {} in {}. Pick another CUDA variant.",
                variant.as_deref().unwrap_or(DEFAULT_CUDA_VARIANT),
                os,
                arch,
                latest
            ))
        } else {
            None
        };
        let status = Self::engine_status(&key);
        let installed = status.installed;
        let installed_variant = status.cuda_variant.clone();
        let variant_changed = key == "cuda"
            && match (&installed_variant, &variant) {
                (Some(have), Some(want)) => have != want,
                (None, _) => true,
                (Some(_), None) => false,
            };
        let update_available = note.is_none()
            && (!installed || current.is_empty() || Self::is_newer(&current, &latest) || variant_changed);
        Ok(EngineUpdateInfo {
            backend: key,
            current,
            latest,
            update_available,
            asset_name,
            asset_url,
            release_url: Some(release_url),
            note,
            companion_name,
            companion_url,
            cuda_variant: variant,
            installed,
            installed_variant,
            missing_files: status.missing,
        })
    }
    fn emit(app: &Option<AppHandle>, backend: &str, stage: &str, downloaded: u64, total: u64, message: &str) {
        if let Some(handle) = app {
            let percent = if total > 0 {
                ((downloaded as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as u8
            } else {
                0
            };
            let _ = handle.emit(ENGINE_PROGRESS_EVENT, EngineProgress {
                backend: backend.to_string(),
                stage: stage.to_string(),
                downloaded,
                total,
                percent,
                message: message.to_string(),
            });
        }
    }
    pub async fn update_engine(engine_key: &str, app: Option<AppHandle>) -> Result<String, String> {
        Self::update_engine_with_variant(engine_key, None, app).await
    }
    pub async fn update_engine_with_variant(
        engine_key: &str,
        cuda_variant: Option<&str>,
        app: Option<AppHandle>,
    ) -> Result<String, String> {
        let key = engine_key.trim().to_lowercase();
        if !ENGINE_KEYS.contains(&key.as_str()) {
            return Err(format!("Unknown engine backend \"{}\".", engine_key));
        }
        let variant = if key == "cuda" {
            Self::normalize_cuda_variant(cuda_variant.unwrap_or(DEFAULT_CUDA_VARIANT)).to_string()
        } else {
            DEFAULT_CUDA_VARIANT.to_string()
        };
        {
            use crate::services::local_server::LocalServerService;
            let st = LocalServerService::get_status().map_err(|e| e.to_string())?;
            if st.status == "running" || st.status == "starting" {
                return Err("Stop the llama.cpp server before updating the engine (Models Hub → stop).".to_string());
            }
        }
        let info = Self::check_update_with_variant(&key, Some(&variant)).await?;
        let tag = info.latest.clone();
        let asset_name = info.asset_name.clone().ok_or_else(|| {
            info.note.clone().unwrap_or_else(|| "No downloadable asset for this backend.".to_string())
        })?;
        let asset_url = info.asset_url.clone().unwrap_or_else(|| {
            format!("https://github.com/ggml-org/llama.cpp/releases/download/{}/{}", tag, asset_name)
        });
        let effective_variant = if key == "cuda" {
            info.cuda_variant.clone().unwrap_or_else(|| variant.clone())
        } else {
            variant.clone()
        };
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3600))
            .user_agent(concat!("Soul-of-Waifu-Updater/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| format!("HTTP client init failed: {}", e))?;
        let mut jobs: Vec<(String, String)> = Vec::new();
        if key == "cuda" {
            let cn = info.companion_name.clone();
            let cu = info.companion_url.clone();
            match (cn, cu) {
                (Some(cn), Some(cu)) => jobs.push((cn, cu)),
                _ => {
                    return Err(format!(
                        "CUDA runtime (cudart) archive for CUDA {} is not published upstream. Pick another CUDA variant.",
                        effective_variant
                    ))
                }
            }
        }
        jobs.push((asset_name.clone(), asset_url.clone()));
        let mut staged_roots: Vec<PathBuf> = Vec::new();
        let mut grand_total: u64 = 0;
        for (idx, (name, url)) in jobs.iter().enumerate() {
            Self::emit(&app, &key, "downloading", 0, 0, &format!("Downloading {} ({}/{}) …", name, idx + 1, jobs.len()));
            let ext = if name.to_lowercase().ends_with(".tar.gz") { "tar.gz" } else { "zip" };
            let tmp_archive = std::env::temp_dir().join(format!("sow-llama-{}-{}-{}.{}", key, tag, idx, ext));
            let total = Self::download_to_file(&client, url, &tmp_archive, &app, &key, name).await?;
            grand_total += total;
            Self::emit(&app, &key, "extracting", total, total, &format!("Extracting {} …", name));
            let staging = std::env::temp_dir().join(format!("sow-llama-{}-{}-stage-{}", key, tag, idx));
            if staging.exists() {
                std::fs::remove_dir_all(&staging).map_err(|e| e.to_string())?;
            }
            std::fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
            Self::extract_archive(&tmp_archive, &staging)?;
            let source_dir = if key == "cuda" && idx == 0 {
                let nested = staging.join(name.trim_end_matches(".tar.gz"));
                if cfg!(target_os = "linux") && nested.is_dir() {
                    nested
                } else {
                    staging.clone()
                }
            } else {
                Self::locate_binaries_root(&staging).ok_or_else(|| {
                    format!("Downloaded archive has no {} at root or up to three levels deep. Keeping current engine.", Self::server_binary_name())
                })?
            };
            staged_roots.push(source_dir);
            let _ = std::fs::remove_file(&tmp_archive);
        }
        let target = Self::backend_dir(&key);
        let backup = target.with_extension("bak");
        if backup.exists() {
            std::fs::remove_dir_all(&backup).map_err(|e| e.to_string())?;
        }
        if target.exists() {
            std::fs::rename(&target, &backup).map_err(|e| format!("Cannot back up current engine: {}", e))?;
        }
        let install_res = (|| -> Result<(), String> {
            std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
            for root in &staged_roots {
                Self::merge_tree(root, &target)?;
            }
            if cfg!(target_os = "linux") && key == "cuda" {
                let missing = Self::missing_engine_files(&key, &target);
                if !missing.is_empty() {
                    return Err(format!("Incomplete Linux CUDA backend: {}", missing.join(", ")));
                }
            }
            if !target.join(Self::server_binary_name()).is_file() {
                return Err(format!("Installed backend has no {} after merge. Keeping current engine.", Self::server_binary_name()));
            }
            Ok(())
        })();
        for (idx, _) in jobs.iter().enumerate() {
            let staging = std::env::temp_dir().join(format!("sow-llama-{}-{}-stage-{}", key, tag, idx));
            let _ = std::fs::remove_dir_all(&staging);
        }
        match install_res {
            Ok(_) => {
                let _ = std::fs::remove_dir_all(&backup);
            }
            Err(e) => {
                let _ = std::fs::remove_dir_all(&target);
                if backup.exists() {
                    let _ = std::fs::rename(&backup, &target);
                }
                return Err(format!("Cannot install engine binaries: {}", e));
            }
        }
        Self::write_version(&key, &tag, if key == "cuda" { Some(&effective_variant) } else { None })?;
        Self::emit(&app, &key, "done", grand_total, grand_total, &format!("Engine {} installed ({}).", key, tag));
        Ok(tag)
    }
    async fn download_to_file(
        client: &reqwest::Client,
        url: &str,
        dest: &PathBuf,
        app: &Option<AppHandle>,
        backend: &str,
        label: &str,
    ) -> Result<u64, String> {
        let mut resp = client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("Engine download failed: {}. Check internet connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Engine download returned HTTP {} for {}", resp.status(), label));
        }
        let total = resp.content_length().unwrap_or(0);
        let mut file = tokio::fs::File::create(dest)
            .await
            .map_err(|e| format!("Cannot write temp file: {}", e))?;
        {
            use tokio::io::AsyncWriteExt;
            let mut downloaded: u64 = 0;
            let mut last_emit = std::time::Instant::now();
            loop {
                match resp.chunk().await {
                    Ok(Some(bytes)) => {
                        file.write_all(&bytes).await.map_err(|e| format!("Temp write failed: {}", e))?;
                        downloaded += bytes.len() as u64;
                        if last_emit.elapsed() >= Duration::from_millis(400) {
                            last_emit = std::time::Instant::now();
                            Self::emit(app, backend, "downloading", downloaded, total,
                                &format!("Downloading {} …", label));
                        }
                    }
                    Ok(None) => break,
                    Err(e) => return Err(format!("Download interrupted: {}", e)),
                }
            }
            file.flush().await.map_err(|e| e.to_string())?;
            Self::emit(app, backend, "downloading", downloaded, total, "Download complete, extracting …");
        }
        Ok(total)
    }
    fn merge_tree(src: &PathBuf, dst: &PathBuf) -> Result<(), String> {
        let mut stack: Vec<PathBuf> = vec![src.clone()];
        while let Some(dir) = stack.pop() {
            let entries = std::fs::read_dir(&dir).map_err(|e| e.to_string())?;
            for entry in entries.flatten() {
                let p = entry.path();
                let rel = p.strip_prefix(src).map_err(|e| e.to_string())?;
                let out = dst.join(rel);
                if p.is_dir() {
                    std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
                    stack.push(p);
                } else {
                    if let Some(parent) = out.parent() {
                        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                    }
                    std::fs::copy(&p, &out).map_err(|e| e.to_string())?;
                }
            }
        }
        Ok(())
    }
    fn extract_zip(zip_path: &PathBuf, dest: &PathBuf) -> Result<(), String> {
        let file = std::fs::File::open(zip_path).map_err(|e| format!("Cannot open archive: {}", e))?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("Bad zip archive: {}", e))?;
        archive.extract(dest).map_err(|e| format!("Zip extract failed: {}", e))?;
        Ok(())
    }
    fn extract_tar_gz(archive_path: &PathBuf, dest: &PathBuf) -> Result<(), String> {
        let file = std::fs::File::open(archive_path).map_err(|e| format!("Cannot open archive: {}", e))?;
        let decoder = flate2::read::GzDecoder::new(file);
        let mut archive = tar::Archive::new(decoder);
        archive.unpack(dest).map_err(|e| format!("Tar extract failed: {}", e))?;
        Ok(())
    }
    fn extract_archive(archive_path: &PathBuf, dest: &PathBuf) -> Result<(), String> {
        let name = archive_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_lowercase();
        if name.ends_with(".zip") {
            Self::extract_zip(archive_path, dest)
        } else if name.ends_with(".tar.gz") || name.ends_with(".tgz") {
            Self::extract_tar_gz(archive_path, dest)
        } else {
            Err(format!("Unsupported archive format: {}", name))
        }
    }
    fn find_server_binary(dir: &std::path::Path, depth: i32) -> Option<PathBuf> {
        if depth < 0 {
            return None;
        }
        if dir.join(Self::server_binary_name()).is_file() {
            return Some(dir.to_path_buf());
        }
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    if let Some(found) = Self::find_server_binary(&p, depth - 1) {
                        return Some(found);
                    }
                }
            }
        }
        None
    }
    fn locate_binaries_root(staging: &PathBuf) -> Option<PathBuf> {
        Self::find_server_binary(staging, 3)
    }
}
