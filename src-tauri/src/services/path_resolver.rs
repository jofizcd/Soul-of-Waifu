use std::path::{Path, PathBuf};
use std::sync::OnceLock;
static APP_DATA_DIR: OnceLock<PathBuf> = OnceLock::new();
static RESOURCE_DIR: OnceLock<PathBuf> = OnceLock::new();
static PORTABLE_HOME: OnceLock<Option<PathBuf>> = OnceLock::new();
static DATA_ROOT_OVERRIDE: OnceLock<PathBuf> = OnceLock::new();
pub struct PathResolver;
impl PathResolver {
    pub fn init(app_data_dir: Option<PathBuf>, resource_dir: Option<PathBuf>) {
        if let Some(d) = app_data_dir {
            let _ = APP_DATA_DIR.set(d);
        }
        if let Some(r) = resource_dir {
            let _ = RESOURCE_DIR.set(Self::normalize_resource_dir(r));
        }
    }
    fn normalize_resource_dir(dir: PathBuf) -> PathBuf {
        let up = dir.join("_up_");
        if up.is_dir() && (up.join("app").is_dir() || up.join("docs").is_dir()) {
            return up;
        }
        dir
    }
    pub fn is_desktop_managed() -> bool {
        APP_DATA_DIR.get().is_some()
    }
    pub fn app_data_dir() -> Option<PathBuf> {
        APP_DATA_DIR.get().cloned()
    }
    pub fn data_root_override() -> Option<PathBuf> {
        DATA_ROOT_OVERRIDE.get().cloned()
    }
    pub fn set_data_root_override(root: Option<PathBuf>) {
        match root {
            Some(r) => {
                let _ = DATA_ROOT_OVERRIDE.set(r);
            }
            None => {
            }
        }
    }
    fn env_data_root() -> Option<PathBuf> {
        let raw = std::env::var("SOW_DATA_ROOT").ok()?;
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return None;
        }
        Some(PathBuf::from(trimmed))
    }
    pub fn portable_mode() -> bool {
        if let Ok(v) = std::env::var("SOW_PORTABLE") {
            let v = v.trim().to_lowercase();
            if v == "1" || v == "true" || v == "yes" {
                return true;
            }
        }
        if let Some(home) = Self::portable_home() {
            if home.join(".sow-portable").is_file() {
                return true;
            }
        }
        false
    }
    pub fn sanitize_file_component(name: &str) -> String {
        let mut mapped = String::with_capacity(name.len());
        let mut last_underscore = false;
        for c in name.chars() {
            let keep = c.is_alphanumeric() || c == '-' || c == '_';
            if keep {
                mapped.push(c);
                last_underscore = false;
            } else if !last_underscore {
                mapped.push('_');
                last_underscore = true;
            }
        }
        let trimmed = mapped.trim_matches('_');
        let cut: String = trimmed.chars().take(80).collect();
        let cut = cut.trim_matches('_');
        if cut.is_empty() {
            "character".to_string()
        } else {
            cut.to_string()
        }
    }
    pub fn unique_stem(name: &str) -> String {
        let safe = Self::sanitize_file_component(name);
        let hash = Self::short_hash(name);
        if safe == "character" && !name.chars().all(|c| !c.is_ascii_alphanumeric() && c != '_' && c != '-') {
            format!("character_{}", hash)
        } else {
            format!("{}_{}", safe, hash)
        }
    }
    pub fn short_hash(input: &str) -> String {
        use md5::{Digest, Md5};
        let digest = format!("{:x}", Md5::digest(input.as_bytes()));
        digest[..8.min(digest.len())].to_string()
    }
    fn looks_like_app_tree(dir: &Path) -> bool {
        dir.join("app/configuration").is_dir() || dir.join("app/data").is_dir()
    }
    fn is_build_output(dir: &Path) -> bool {
        let normalized = dir.to_string_lossy().replace('\\', "/").to_lowercase();
        normalized.contains("/target/debug") || normalized.contains("/target/release")
    }
    fn find_app_tree(start: &Path) -> Option<PathBuf> {
        let mut current = Some(start.to_path_buf());
        for _ in 0..8 {
            let dir = current?;
            if !Self::is_build_output(&dir) && Self::looks_like_app_tree(&dir) {
                return Some(dir);
            }
            current = dir.parent().map(|p| p.to_path_buf());
        }
        None
    }
    fn find_portable_marker(start: &Path) -> Option<PathBuf> {
        let mut current = Some(start.to_path_buf());
        for _ in 0..8 {
            let dir = current?;
            if dir.join(".sow-portable").is_file() {
                return Some(dir);
            }
            current = dir.parent().map(|p| p.to_path_buf());
        }
        None
    }
    fn portable_home() -> Option<PathBuf> {
        PORTABLE_HOME
            .get_or_init(|| {
                let exe_dir = std::env::current_exe()
                    .ok()
                    .and_then(|exe| exe.parent().map(|p| p.to_path_buf()));
                let cwd = std::env::current_dir().ok();
                let env_portable = std::env::var("SOW_PORTABLE")
                    .map(|v| {
                        let v = v.trim().to_lowercase();
                        v == "1" || v == "true" || v == "yes"
                    })
                    .unwrap_or(false);
                if env_portable {
                    if let Some(dir) = cwd.as_deref().and_then(Self::find_app_tree) {
                        return Some(dir);
                    }
                    if let Some(dir) = exe_dir.as_deref().and_then(Self::find_app_tree) {
                        return Some(dir);
                    }
                    return cwd.or(exe_dir).or_else(|| {
                        std::env::current_exe()
                            .ok()
                            .and_then(|exe| exe.parent().map(|p| p.to_path_buf()))
                    });
                }
                if let Ok(appimage) = std::env::var("APPIMAGE") {
                    if let Some(dir) = Path::new(&appimage).parent() {
                        if dir.join(".sow-portable").is_file()
                            || Self::looks_like_app_tree(dir)
                        {
                            return Some(dir.to_path_buf());
                        }
                    }
                }
                if let Some(dir) = cwd.as_deref().and_then(Self::find_app_tree) {
                    return Some(dir);
                }
                if let Some(dir) = exe_dir.as_deref().and_then(Self::find_app_tree) {
                    return Some(dir);
                }
                if let Some(dir) = cwd.as_deref().and_then(Self::find_portable_marker) {
                    return Some(dir);
                }
                if let Some(dir) = exe_dir.as_deref().and_then(Self::find_portable_marker) {
                    return Some(dir);
                }
                None
            })
            .clone()
    }
    fn is_writable_dir(dir: &Path) -> bool {
        if !dir.is_dir() {
            return false;
        }
        let probe = dir.join(format!(".sow-write-test-{}", std::process::id()));
        match std::fs::write(&probe, b"") {
            Ok(()) => {
                let _ = std::fs::remove_file(&probe);
                true
            }
            Err(_) => false,
        }
    }
    pub fn portable_data_root() -> Option<PathBuf> {
        let home = Self::portable_home()?;
        let data = home.join("app-data");
        if data.is_dir() {
            return Self::is_writable_dir(&data).then_some(data);
        }
        if Self::is_writable_dir(&home) {
            Some(data)
        } else {
            None
        }
    }
    pub fn legacy_data_root() -> Option<PathBuf> {
        let exe = std::env::current_exe().ok()?;
        let home = exe.parent()?;
        let data = home.join("app-data");
        if data.is_dir() && Self::is_writable_dir(&data) {
            Some(data)
        } else {
            None
        }
    }
    pub fn install_data_root() -> Option<PathBuf> {
        let exe = std::env::current_exe().ok()?;
        let home = exe.parent()?;
        if !home.join("_up_/app").is_dir() {
            return None;
        }
        let data = home.join("app-data");
        if data.is_dir() {
            return Self::is_writable_dir(&data).then_some(data);
        }
        Self::is_writable_dir(home).then_some(data)
    }
    pub fn preferred_data_root() -> Option<PathBuf> {
        Self::portable_data_root()
            .or_else(Self::install_data_root)
            .or_else(Self::legacy_data_root)
    }
    pub fn install_root() -> Option<PathBuf> {
        if let Some(r) = RESOURCE_DIR.get() {
            if r.join("_up_").join("app").is_dir() {
                return Some(r.join("_up_"));
            }
            return Some(r.clone());
        }
        if let Some(home) = Self::portable_home() {
            return Some(home);
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir.join("app").is_dir() {
                    return Some(dir.to_path_buf());
                }
            }
        }
        if let Ok(cwd) = std::env::current_dir() {
            if cwd.join("app").is_dir() {
                return Some(cwd);
            }
        }
        None
    }
    pub fn expand_portable(raw: &str) -> PathBuf {
        let trimmed = raw.trim();
        if let Some(rest) = trimmed.strip_prefix("{app}") {
            let rel = rest.trim_start_matches('/').trim_start_matches('\\');
            if let Some(root) = Self::install_root() {
                return root.join(rel);
            }
            return PathBuf::from(rel);
        }
        PathBuf::from(trimmed)
    }
    pub fn resolve(rel_path: &str) -> PathBuf {
        let raw = rel_path.trim();
        if let Some(rest) = raw.strip_prefix("{app}") {
            let rel = rest.trim_start_matches(['/', '\\']);
            if let Some(root) = Self::install_root() {
                let cand = root.join(rel);
                if !cand.exists() {
                    if let Some(data) = APP_DATA_DIR.get() {
                        let legacy = data.join(rel);
                        if legacy.exists() {
                            return legacy;
                        }
                    }
                }
                return cand;
            }
            return PathBuf::from(rel);
        }
        let direct = PathBuf::from(raw);
        if direct.is_absolute() {
            return direct;
        }
        let clean = raw.trim_start_matches(['/', '\\']);
        let p = PathBuf::from(clean);
        if p.is_absolute() {
            return p;
        }
        let override_root = Self::data_root_override().or_else(Self::env_data_root);
        if let Some(root) = override_root.as_ref() {
            let cand = root.join(&clean);
            if cand.exists() {
                return cand;
            }
        }
        let portable = if override_root.is_some() {
            None
        } else {
            Self::portable_home()
        };
        if Self::is_desktop_managed() {
            if let Some(home) = portable.as_ref() {
                let cand = home.join(&clean);
                if cand.exists() {
                    return cand;
                }
            }
            if let Some(r) = RESOURCE_DIR.get() {
                let up = r.join("_up_");
                for base in [r, &up] {
                    let cand = base.join(&clean);
                    if cand.exists() {
                        return cand;
                    }
                }
            }
            if Self::portable_mode() {
                if let Some(home) = portable {
                    return home.join(&clean);
                }
            }
            if let Some(data) = APP_DATA_DIR.get() {
                return data.join(&clean);
            }
        } else if let Ok(cwd) = std::env::current_dir() {
            let p1 = cwd.join(&clean);
            if p1.exists() {
                return p1;
            }
            let p2 = cwd.join("..").join(&clean);
            if p2.exists() {
                return p2;
            }
            let p3 = cwd.join("..").join("..").join(&clean);
            if p3.exists() {
                return p3;
            }
        }
        if let Some(home) = portable {
            return home.join(&clean);
        }
        if let Ok(cwd) = std::env::current_dir() {
            if cwd.join("app").is_dir() {
                return cwd.join(&clean);
            }
            if cwd.join("..").join("app").is_dir() {
                return cwd.join("..").join(&clean);
            }
            if cwd.join("..").join("..").join("app").is_dir() {
                return cwd.join("..").join("..").join(&clean);
            }
            return cwd.join(&clean);
        }
        if let Some(data) = APP_DATA_DIR.get() {
            return data.join(&clean);
        }
        PathBuf::from(clean)
    }
    pub fn resolve_write(rel_path: &str) -> PathBuf {
        let raw = rel_path.trim();
        if let Some(rest) = raw.strip_prefix("{app}") {
            let rel = rest.trim_start_matches(['/', '\\']);
            if let Some(root) = Self::install_root() {
                return root.join(rel);
            }
            return PathBuf::from(rel);
        }
        let direct = PathBuf::from(raw);
        if direct.is_absolute() {
            return direct;
        }
        let clean = raw.trim_start_matches(['/', '\\']);
        let p = PathBuf::from(clean);
        if p.is_absolute() {
            return p;
        }
        if let Some(root) = Self::data_root_override().or_else(Self::env_data_root) {
            return root.join(&clean);
        }
        let portable = Self::portable_home();
        if Self::is_desktop_managed() {
            if Self::portable_mode() {
                if let Some(home) = portable.as_ref() {
                    return home.join(&clean);
                }
            }
            if let Some(data) = APP_DATA_DIR.get() {
                return data.join(&clean);
            }
        }
        if let Some(home) = portable {
            return home.join(&clean);
        }
        if let Ok(cwd) = std::env::current_dir() {
            return cwd.join(&clean);
        }
        if let Some(data) = APP_DATA_DIR.get() {
            return data.join(&clean);
        }
        PathBuf::from(clean)
    }
    pub fn get_app_root() -> PathBuf {
        if let Some(root) = Self::data_root_override().or_else(Self::env_data_root) {
            return root;
        }
        if Self::is_desktop_managed() {
            if Self::portable_mode() {
                if let Some(home) = Self::portable_home() {
                    return home;
                }
            }
            if let Some(data) = APP_DATA_DIR.get() {
                return data.clone();
            }
        }
        if let Ok(cwd) = std::env::current_dir() {
            if cwd.join("app").is_dir() {
                return cwd;
            }
            if cwd.join("..").join("app").is_dir() {
                if let Ok(p) = cwd.join("..").canonicalize() {
                    return p;
                }
                return cwd.join("..");
            }
            if cwd.join("..").join("..").join("app").is_dir() {
                if let Ok(p) = cwd.join("..").join("..").canonicalize() {
                    return p;
                }
                return cwd.join("..").join("..");
            }
        }
        PathBuf::from(".")
    }
    pub fn resolve_owned(rel_path: &str) -> PathBuf {
        let raw = rel_path.trim();
        let direct = PathBuf::from(raw);
        if direct.is_absolute() {
            return direct;
        }
        let clean = raw.trim_start_matches(['/', '\\']);
        let p = PathBuf::from(clean);
        if p.is_absolute() {
            return p;
        }
        let owned = Self::resolve_write(rel_path);
        if owned.exists() {
            return owned;
        }
        Self::resolve(rel_path)
    }
    pub fn ensure_parent_dir(path: &Path) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            if !parent.exists() {
                std::fs::create_dir_all(parent)?;
            }
        }
        Ok(())
    }
}
