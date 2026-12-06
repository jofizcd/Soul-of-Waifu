use std::path::PathBuf;
use std::sync::{OnceLock, RwLock};
use crate::models::VrmServerStatus;
use crate::services::path_resolver::PathResolver;
pub const FORBIDDEN_PREFIXES: &[&str] = &[
    "/app/configuration",
    "/app/data/soul_memory",
    "/app/data/soul_stage",
    "/app/data/discord",
    "/.soul",
    "/.soul_stage",
    "/logs",
    "/.git",
    "/.env",
    "/requirements.txt",
    "/main.py",
    "/patch.bat",
    "/start.bat",
    "/installer.bat",
    "/.agents",
    "/src-tauri",
];
pub const ALLOWED_EXTENSIONS: &[&str] = &[
    ".vrm", ".fbx", ".gltf", ".glb",
    ".js", ".html", ".css", ".png", ".jpg", ".jpeg", ".webp", ".json", ".wasm",
];
pub const FALLBACK_PORTS: &[u16] = &[8001, 8002, 8003, 8004, 8005, 8081, 8082];
struct VrmServerState {
    is_running: bool,
    host: String,
    port: u16,
}
fn get_vrm_state() -> &'static RwLock<VrmServerState> {
    static STATE: OnceLock<RwLock<VrmServerState>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(VrmServerState {
            is_running: false,
            host: "127.0.0.1".to_string(),
            port: 8001,
        })
    })
}
pub struct VrmServerService;
impl VrmServerService {
    pub fn validate_path(req_path: &str) -> Result<PathBuf, String> {
        let normalized = req_path.replace('\\', "/");
        if normalized.contains("../")
            || normalized.contains("/..")
            || normalized.contains("%2e%2e")
            || normalized.contains('\0')
            || normalized.contains("%00")
            || normalized.starts_with("..")
            || normalized == ".."
        {
            return Err("403 Forbidden: Path traversal attempt detected".to_string());
        }
        let clean_path = if normalized.starts_with('/') {
            normalized.clone()
        } else {
            format!("/{}", normalized)
        };
        let clean_lower = clean_path.to_lowercase();
        for prefix in FORBIDDEN_PREFIXES {
            if clean_lower.starts_with(prefix) {
                return Err(format!("403 Forbidden: Access to '{}' is denied", prefix));
            }
        }
        let has_allowed_ext = ALLOWED_EXTENSIONS.iter().any(|ext| clean_lower.ends_with(ext));
        if !has_allowed_ext {
            return Err("403 Forbidden: File extension not allowed".to_string());
        }
        let rel = normalized.trim_start_matches('/');
        let resolved = PathResolver::resolve(rel);
        if resolved.is_dir() {
            return Err("403 Forbidden: Directory listing disabled".to_string());
        }
        Ok(resolved)
    }
    pub fn start_server(preferred_port: Option<u16>) -> Result<VrmServerStatus, String> {
        let mut state = get_vrm_state().write().map_err(|e| e.to_string())?;
        let port = preferred_port.unwrap_or(8001);
        state.is_running = true;
        state.host = "127.0.0.1".to_string();
        state.port = port;
        Ok(VrmServerStatus {
            is_running: true,
            host: state.host.clone(),
            port: state.port,
            url: format!("http://{}:{}/", state.host, state.port),
        })
    }
    pub fn stop_server() -> Result<(), String> {
        let mut state = get_vrm_state().write().map_err(|e| e.to_string())?;
        state.is_running = false;
        Ok(())
    }
    pub fn get_status() -> Result<VrmServerStatus, String> {
        let state = get_vrm_state().read().map_err(|e| e.to_string())?;
        Ok(VrmServerStatus {
            is_running: state.is_running,
            host: state.host.clone(),
            port: state.port,
            url: format!("http://{}:{}/", state.host, state.port),
        })
    }
    pub fn get_model_url(model_rel_path: &str) -> Result<String, String> {
        let _ = Self::validate_path(model_rel_path)?;
        let state = get_vrm_state().read().map_err(|e| e.to_string())?;
        let clean = model_rel_path.replace('\\', "/").trim_start_matches('/').to_string();
        Ok(format!("http://{}:{}/{}", state.host, state.port, clean))
    }
}
