use crate::models::{
    SharedLorebookEntry, SharedLorebooksResult, SharedSceneEntry, SharedScenesResult,
    SoulRegistryEntry, SoulRegistryResult,
};
use crate::services::path_resolver::PathResolver;
use md5::{Digest, Md5};
pub const SOUL_REGISTRY_URL: &str =
    "https://raw.githubusercontent.com/jofizcd/sow-data/main/soul_registry.json";
pub const LOREBOOKS_REGISTRY_URL: &str =
    "https://raw.githubusercontent.com/jofizcd/sow-data/main/lorebooks_registry.json";
pub const SCENES_REGISTRY_URL: &str =
    "https://raw.githubusercontent.com/jofizcd/sow-data/main/stages_registry.json";
const REGISTRY_TTL_SECS: u64 = 3600;
const MAX_DOWNLOAD_BYTES: usize = 50 * 1024 * 1024;
pub struct GatewayService;
impl GatewayService {
    fn http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(timeout_secs))
            .build()
            .map_err(|e| e.to_string())
    }
    fn cache_path(rel: &str) -> std::path::PathBuf {
        PathResolver::resolve_write(&format!("app/data/cache/gateway/{}", rel))
    }
    fn cache_fresh(path: &std::path::Path) -> bool {
        let meta = match std::fs::metadata(path) {
            Ok(m) => m,
            Err(_) => return false,
        };
        let modified = match meta.modified() {
            Ok(t) => t,
            Err(_) => return false,
        };
        let age = std::time::SystemTime::now()
            .duration_since(modified)
            .map(|d| d.as_secs())
            .unwrap_or(u64::MAX);
        age < REGISTRY_TTL_SECS
    }
    async fn fetch_registry_text(
        url: &str,
        cache_rel: &str,
        force_refresh: bool,
    ) -> Result<(String, bool), String> {
        let path = Self::cache_path(cache_rel);
        if !force_refresh && Self::cache_fresh(&path) {
            if let Ok(text) = std::fs::read_to_string(&path) {
                return Ok((text, true));
            }
        }
        let client = Self::http_client(10)?;
        match client
            .get(url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => {
                let text = resp
                    .text()
                    .await
                    .map_err(|e| format!("Registry download failed: {}", e))?;
                if let Ok(()) = PathResolver::ensure_parent_dir(&path) {
                    let _ = std::fs::write(&path, &text);
                }
                Ok((text, false))
            }
            Ok(resp) => {
                if let Ok(text) = std::fs::read_to_string(&path) {
                    return Ok((text, true));
                }
                Err(format!("Registry returned HTTP {}.", resp.status()))
            }
            Err(e) => {
                if let Ok(text) = std::fs::read_to_string(&path) {
                    return Ok((text, true));
                }
                Err(format!(
                    "Registry download failed: {}. Check connection (offline cache unavailable).",
                    e
                ))
            }
        }
    }
    fn str_field(v: &serde_json::Value, key: &str) -> String {
        v.get(key).and_then(|x| x.as_str()).unwrap_or("").to_string()
    }
    pub async fn get_soul_registry(force_refresh: bool) -> Result<SoulRegistryResult, String> {
        let (text, from_cache) =
            Self::fetch_registry_text(SOUL_REGISTRY_URL, "soul_registry.json", force_refresh).await?;
        let json: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| format!("Registry parse failed: {}", e))?;
        let arr = json
            .get("characters")
            .and_then(|c| c.as_array())
            .cloned()
            .unwrap_or_default();
        let characters = arr
            .iter()
            .filter_map(|c| {
                let name = Self::str_field(c, "name");
                let download_url = Self::str_field(c, "download_url");
                if name.is_empty() || download_url.is_empty() {
                    return None;
                }
                Some(SoulRegistryEntry {
                    name,
                    author: Self::str_field(c, "author"),
                    description: Self::str_field(c, "description"),
                    download_url,
                })
            })
            .collect();
        Ok(SoulRegistryResult {
            characters,
            from_cache,
        })
    }
    pub async fn get_lorebooks_registry(
        force_refresh: bool,
    ) -> Result<SharedLorebooksResult, String> {
        let (text, from_cache) = Self::fetch_registry_text(
            LOREBOOKS_REGISTRY_URL,
            "lorebooks_registry.json",
            force_refresh,
        )
        .await?;
        let json: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| format!("Registry parse failed: {}", e))?;
        let arr = json
            .get("lorebooks")
            .and_then(|c| c.as_array())
            .cloned()
            .unwrap_or_default();
        let lorebooks = arr
            .iter()
            .filter_map(|c| {
                let name = Self::str_field(c, "name");
                let download_url = Self::str_field(c, "download_url");
                if name.is_empty() || download_url.is_empty() {
                    return None;
                }
                Some(SharedLorebookEntry {
                    name,
                    author: Self::str_field(c, "author"),
                    description: Self::str_field(c, "description"),
                    entry_count: c.get("entry_count").and_then(|x| x.as_u64()).unwrap_or(0),
                    download_url,
                })
            })
            .collect();
        Ok(SharedLorebooksResult {
            lorebooks,
            from_cache,
        })
    }
    pub async fn get_scenes_registry(force_refresh: bool) -> Result<SharedScenesResult, String> {
        let (text, from_cache) =
            Self::fetch_registry_text(SCENES_REGISTRY_URL, "stages_registry.json", force_refresh)
                .await?;
        let json: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| format!("Registry parse failed: {}", e))?;
        let arr = json
            .get("scenes")
            .and_then(|c| c.as_array())
            .cloned()
            .unwrap_or_default();
        let scenes = arr
            .iter()
            .filter_map(|c| {
                let title = Self::str_field(c, "title");
                let download_url = Self::str_field(c, "download_url");
                if title.is_empty() || download_url.is_empty() {
                    return None;
                }
                Some(SharedSceneEntry {
                    title,
                    author: Self::str_field(c, "author"),
                    description: Self::str_field(c, "description"),
                    starting_location: Self::str_field(c, "starting_location"),
                    download_url,
                })
            })
            .collect();
        Ok(SharedScenesResult { scenes, from_cache })
    }
    fn file_cache_path(url: &str) -> std::path::PathBuf {
        let mut hasher = Md5::new();
        hasher.update(url.trim().as_bytes());
        let digest = format!("{:x}", hasher.finalize());
        Self::cache_path(&format!("files/{}.bin", digest))
    }
    fn read_file_cache(path: &std::path::Path) -> Option<Vec<u8>> {
        let bytes = std::fs::read(path).ok()?;
        if bytes.is_empty() || bytes.len() > MAX_DOWNLOAD_BYTES {
            return None;
        }
        Some(bytes)
    }
    pub async fn download_gateway_bytes(url: &str) -> Result<Vec<u8>, String> {
        let t = url.trim();
        if !(t.starts_with("http://") || t.starts_with("https://")) {
            return Err("GATEWAY_URL_INVALID: expected an http(s) download_url.".to_string());
        }
        let cache_path = Self::file_cache_path(t);
        if let Some(cached) = Self::read_file_cache(&cache_path) {
            return Ok(cached);
        }
        let client = Self::http_client(30)?;
        let net_result = async {
            let resp = client
                .get(t)
                .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
                .send()
                .await
                .map_err(|e| format!("Gateway download failed: {}. Check connection.", e))?;
            if !resp.status().is_success() {
                return Err(format!("Gateway download returned HTTP {}.", resp.status()));
            }
            let bytes = resp
                .bytes()
                .await
                .map_err(|e| format!("Gateway download failed: {}", e))?;
            if bytes.len() > MAX_DOWNLOAD_BYTES {
                return Err("GATEWAY_FILE_TOO_LARGE: refusing files over 50 MB.".to_string());
            }
            Ok(bytes.to_vec())
        }
        .await;
        match net_result {
            Ok(bytes) => {
                if PathResolver::ensure_parent_dir(&cache_path).is_ok() {
                    let tmp = cache_path.with_extension("tmp");
                    if std::fs::write(&tmp, &bytes).is_ok() {
                        let _ = std::fs::rename(&tmp, &cache_path);
                    }
                }
                Ok(bytes)
            }
            Err(e) => {
                if let Some(cached) = Self::read_file_cache(&cache_path) {
                    return Ok(cached);
                }
                Err(e)
            }
        }
    }
}
