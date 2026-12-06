use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use crate::services::app_logger::AppLogger;
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LaunchTarget {
    Executable,
    AppUserModelId,
    Protocol,
    Folder,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CatalogEntry {
    pub id: String,
    pub name: String,
    pub kind: LaunchTarget,
    pub target: String,
    #[serde(default)]
    pub args: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    pub is_game: bool,
}
#[derive(Debug, Clone, Default)]
pub struct AppCatalog {
    pub entries: Vec<CatalogEntry>,
    index: HashMap<String, usize>,
    ambiguous: HashSet<String>,
}
impl AppCatalog {
    pub fn build(mut entries: Vec<CatalogEntry>) -> Self {
        entries.sort_by(|a, b| {
            target_rank(a.kind)
                .cmp(&target_rank(b.kind))
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        entries.dedup_by(|a, b| a.name.eq_ignore_ascii_case(&b.name));
        let mut index: HashMap<String, usize> = HashMap::new();
        let mut ambiguous: HashSet<String> = HashSet::new();
        let mut names: HashSet<String> = HashSet::new();
        for (i, e) in entries.iter().enumerate() {
            index.insert(normalize(&e.name), i);
            names.insert(normalize(&e.name));
        }
        for (i, e) in entries.iter().enumerate() {
            for a in &e.aliases {
                let k = normalize(a);
                if k.is_empty() {
                    continue;
                }
                match index.get(&k).copied() {
                    Some(prev) if prev != i => {
                        if names.contains(&k) {
                            continue;
                        }
                        index.remove(&k);
                        ambiguous.insert(k);
                    }
                    Some(_) => {}
                    None => {
                        if !ambiguous.contains(&k) {
                            index.insert(k, i);
                        }
                    }
                }
            }
        }
        Self {
            entries,
            index,
            ambiguous,
        }
    }
    pub fn len(&self) -> usize {
        self.entries.len()
    }
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
    pub fn ambiguous_keys(&self) -> Vec<&str> {
        self.ambiguous.iter().map(|s| s.as_str()).collect()
    }
    pub fn by_id(&self, id: &str) -> Option<&CatalogEntry> {
        let key = id.trim();
        if key.is_empty() {
            return None;
        }
        self.entries
            .iter()
            .find(|e| e.id.eq_ignore_ascii_case(key))
    }
    pub fn resolve(&self, needle: &str) -> Option<&CatalogEntry> {
        let key = normalize(needle);
        if key.is_empty() || self.ambiguous.contains(&key) {
            return None;
        }
        self.index.get(&key).map(|&i| &self.entries[i])
    }
    pub fn search(&self, needle: &str, limit: usize) -> Vec<&CatalogEntry> {
        let key = normalize(needle);
        if key.is_empty() {
            return Vec::new();
        }
        let mut scored: Vec<(u32, &CatalogEntry)> = Vec::new();
        for e in &self.entries {
            if let Some(s) = score(&key, e) {
                scored.push((s, e));
            }
        }
        scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.name.cmp(&b.1.name)));
        scored.into_iter().take(limit).map(|(_, e)| e).collect()
    }
}
fn target_rank(k: LaunchTarget) -> u8 {
    match k {
        LaunchTarget::Executable => 0,
        LaunchTarget::AppUserModelId => 1,
        LaunchTarget::Protocol => 2,
        LaunchTarget::Folder => 3,
    }
}
fn normalize(s: &str) -> String {
    fold(s)
}
fn fold(s: &str) -> String {
    s.trim().to_lowercase().replace('ё', "е").replace('Ё', "е")
}
fn translit(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        let rep: &str = match c {
            'а' => "a", 'б' => "b", 'в' => "v", 'г' => "g", 'д' => "d",
            'е' => "e", 'ё' => "e", 'ж' => "zh", 'з' => "z", 'и' => "i",
            'й' => "y", 'к' => "ck", 'л' => "l", 'м' => "m", 'н' => "n",
            'о' => "o", 'п' => "p", 'р' => "r", 'с' => "s", 'т' => "t",
            'у' => "u", 'ф' => "f", 'х' => "h", 'ц' => "ts", 'ч' => "ch",
            'ш' => "sh", 'щ' => "shch", 'ъ' => "", 'ы' => "y", 'ь' => "",
            'э' => "e", 'ю' => "u", 'я' => "a",
            'А' => "a", 'Б' => "b", 'В' => "v", 'Г' => "g", 'Д' => "d",
            'Е' => "e", 'Ё' => "e", 'Ж' => "zh", 'З' => "z", 'И' => "i",
            'Й' => "y", 'К' => "ck", 'Л' => "l", 'М' => "m", 'Н' => "n",
            'О' => "o", 'П' => "p", 'Р' => "r", 'С' => "s", 'Т' => "t",
            'У' => "u", 'Ф' => "f", 'Х' => "h", 'Ц' => "ts", 'Ч' => "ch",
            'Ш' => "sh", 'Щ' => "shch", 'Ъ' => "", 'Ы' => "y", 'Ь' => "",
            'Э' => "e", 'Ю' => "u", 'Я' => "a",
            _ => {
                out.push(c);
                continue;
            }
        };
        out.push_str(rep);
    }
    out
}
fn match_one(hay: &str, key: &str) -> Option<u32> {
    if hay == key {
        return Some(1000);
    }
    if hay.starts_with(key) {
        return Some(700 - (hay.len() as u32).min(99));
    }
    if hay.contains(key) {
        return Some(500 - (hay.len() as u32).min(99));
    }
    let kt: Vec<&str> = key.split_whitespace().collect();
    if !kt.is_empty() {
        let nt: Vec<&str> = hay.split_whitespace().collect();
        let hits = kt.iter().filter(|t| nt.iter().any(|n| n.contains(*t))).count();
        if hits > 0 {
            return Some(300 + (hits as u32) * 100 - (nt.len() as u32).min(50));
        }
    }
    None
}
fn skeleton(s: &str) -> String {
    s.chars()
        .filter(|c| !"aeiouyAEIOUY".contains(*c))
        .collect()
}
fn score(key: &str, e: &CatalogEntry) -> Option<u32> {
    let key = fold(key);
    if key.is_empty() {
        return None;
    }
    let key_t = translit(&key);
    let mut best = None::<u32>;
    let mut consider = |s: Option<u32>, penalty: u32| {
        if let Some(s) = s {
            let v = s.saturating_sub(penalty);
            best = Some(best.map_or(v, |b: u32| b.max(v)));
        }
    };
    let name = fold(&e.name);
    consider(match_one(&name, &key), 0);
    if key_t != key {
        consider(match_one(&name, &key_t), 20);
        let sk = skeleton(&key_t);
        if sk.len() >= 2 {
            consider(match_one(&skeleton(&name), &sk), 60);
        }
    }
    let name_t = translit(&name);
    if name_t != name {
        consider(match_one(&name_t, &key), 20);
        consider(match_one(&name, &key_t), 20);
        consider(match_one(&name_t, &key_t), 30);
    }
    for a in &e.aliases {
        let al = fold(a);
        if al == key {
            consider(Some(900), 0);
        } else if al.starts_with(&key) {
            consider(Some(650), 0);
        } else if al.contains(&key) {
            consider(Some(450), 0);
        }
        let al_t = translit(&al);
        if al_t != al {
            if al_t == key || al_t == key_t {
                consider(Some(880), 0);
            } else if al_t.starts_with(&key) || al_t.starts_with(&key_t) {
                consider(Some(630), 0);
            } else if al_t.contains(&key) || al_t.contains(&key_t) {
                consider(Some(430), 0);
            }
        }
    }
    best
}
const CATALOG_TTL: Duration = Duration::from_secs(300);
struct Cache {
    catalog: AppCatalog,
    at: Instant,
}
static CACHE: OnceLock<Mutex<Cache>> = OnceLock::new();
static REFRESH_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static GENERATION: AtomicU64 = AtomicU64::new(0);
fn cache() -> &'static Mutex<Cache> {
    CACHE.get_or_init(|| {
        Mutex::new(Cache {
            catalog: AppCatalog::default(),
            at: Instant::now() - CATALOG_TTL - Duration::from_secs(1),
        })
    })
}
pub fn catalog() -> AppCatalog {
    let c = cache().lock().unwrap_or_else(|e| e.into_inner());
    if c.at.elapsed() < CATALOG_TTL {
        return c.catalog.clone();
    }
    drop(c);
    refresh()
}
pub fn refresh() -> AppCatalog {
    let _guard = REFRESH_LOCK.get_or_init(|| Mutex::new(())).lock().unwrap_or_else(|e| e.into_inner());
    let built = scan();
    let mut c = cache().lock().unwrap_or_else(|e| e.into_inner());
    c.catalog = built.clone();
    c.at = Instant::now();
    GENERATION.fetch_add(1, Ordering::Relaxed);
    AppLogger::info(
        "app_catalog",
        &format!("catalog rebuilt: {} entries", built.len()),
    );
    built
}
pub fn generation() -> u64 {
    GENERATION.load(Ordering::Relaxed)
}
fn scan() -> AppCatalog {
    let mut entries: Vec<CatalogEntry> = Vec::new();
    entries.extend(scan_start_menu());
    entries.extend(scan_desktop());
    entries.extend(scan_uninstall_registry());
    entries.extend(scan_steam());
    entries.extend(scan_epic_manifests());
    entries.extend(scan_gog_games_dir());
    #[cfg(target_os = "linux")]
    entries.extend(scan_xdg_applications());
    #[cfg(target_os = "macos")]
    entries.extend(scan_applications_dir());
    entries.extend(crate::services::manual_apps::list());
    AppCatalog::build(entries)
}
#[cfg(target_os = "linux")]
fn resolve_on_path(name: &str) -> Option<PathBuf> {
    if name.contains('/') {
        let p = PathBuf::from(name);
        return if p.is_file() { Some(p) } else { None };
    }
    std::env::var_os("PATH").and_then(|paths| {
        std::env::split_paths(&paths)
            .map(|d| d.join(name))
            .find(|p| p.is_file())
    })
}
#[cfg(target_os = "linux")]
fn scan_xdg_applications() -> Vec<CatalogEntry> {
    let mut dirs = Vec::new();
    if let Ok(home) = std::env::var("HOME") {
        let h = PathBuf::from(home);
        dirs.push(h.join(".local/share/applications"));
        dirs.push(h.join(".local/share/flatpak/exports/share/applications"));
    }
    for d in ["/usr/share/applications", "/usr/local/share/applications", "/var/lib/flatpak/exports/share/applications"] {
        dirs.push(PathBuf::from(d));
    }
    let mut out = Vec::new();
    let mut budget = 4000usize;
    for dir in dirs {
        let Ok(rd) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in rd.flatten() {
            if budget == 0 {
                break;
            }
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("desktop")) != Some(true) {
                continue;
            }
            budget -= 1;
            if let Some(e) = desktop_entry(&path) {
                out.push(e);
            }
        }
    }
    out
}
#[cfg(target_os = "linux")]
fn desktop_entry(file: &Path) -> Option<CatalogEntry> {
    const FIELD_CODES: [&str; 13] = ["%f", "%F", "%u", "%U", "%d", "%D", "%n", "%N", "%i", "%c", "%k", "%v", "%m"];
    let text = std::fs::read_to_string(file).ok()?;
    let mut in_app = false;
    let mut name: Option<String> = None;
    let mut exec: Option<String> = None;
    let mut is_game = false;
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with('[') {
            in_app = t == "[Desktop Entry]";
            continue;
        }
        if !in_app {
            continue;
        }
        if t == "NoDisplay=true" || t == "Hidden=true" {
            return None;
        }
        if t.starts_with("Type=") && t != "Type=Application" {
            return None;
        }
        if let Some(v) = t.strip_prefix("Name=") {
            if name.is_none() && !v.trim().is_empty() {
                name = Some(v.trim().to_string());
            }
        } else if let Some(v) = t.strip_prefix("Exec=") {
            if exec.is_none() {
                exec = Some(v.trim().to_string());
            }
        } else if t.starts_with("Categories=") && t.contains("Game") {
            is_game = true;
        }
    }
    let name = name?;
    let raw_exec = exec?;
    let mut cleaned = raw_exec;
    for code in FIELD_CODES {
        cleaned = cleaned.replace(code, "");
    }
    let mut parts = cleaned.split_whitespace();
    let bin = parts.next()?.to_string();
    let args = parts.collect::<Vec<_>>().join(" ");
    if bin.is_empty() {
        return None;
    }
    let target = if bin.contains('/') {
        let p = PathBuf::from(&bin);
        if !p.is_file() {
            return None;
        }
        p.to_string_lossy().to_string()
    } else {
        resolve_on_path(&bin)?.to_string_lossy().to_string()
    };
    Some(CatalogEntry {
        id: format!("app:{}", normalize(&name)),
        name,
        kind: LaunchTarget::Executable,
        target,
        args,
        aliases: Vec::new(),
        is_game,
    })
}
#[cfg(target_os = "macos")]
fn scan_applications_dir() -> Vec<CatalogEntry> {
    let mut roots = vec![PathBuf::from("/Applications")];
    if let Ok(home) = std::env::var("HOME") {
        roots.push(PathBuf::from(home).join("Applications"));
    }
    let mut out = Vec::new();
    let mut budget = 2000usize;
    for root in roots {
        let Ok(rd) = std::fs::read_dir(&root) else {
            continue;
        };
        for entry in rd.flatten() {
            if budget == 0 {
                break;
            }
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("app")) != Some(true) {
                continue;
            }
            budget -= 1;
            let name = path.file_stem().and_then(|s| s.to_str()).unwrap_or("app").to_string();
            out.push(CatalogEntry {
                id: format!("app:{}", normalize(&name)),
                name,
                kind: LaunchTarget::Executable,
                target: path.to_string_lossy().to_string(),
                args: String::new(),
                aliases: Vec::new(),
                is_game: false,
            });
        }
    }
    out
}
fn start_menu_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let program_data = std::env::var("ProgramData")
        .unwrap_or_else(|_| "C:\\ProgramData".to_string());
    dirs.push(PathBuf::from(program_data).join("Microsoft/Windows/Start Menu/Programs"));
    if let Ok(appdata) = std::env::var("APPDATA") {
        dirs.push(PathBuf::from(appdata).join("Microsoft/Windows/Start Menu/Programs"));
    }
    dirs
}
fn scan_start_menu() -> Vec<CatalogEntry> {
    let mut out = Vec::new();
    let mut budget = 4000usize;
    for dir in start_menu_dirs() {
        walk_shortcuts(&dir, 0, &mut budget, &mut out);
    }
    out
}
fn walk_shortcuts(dir: &Path, depth: usize, budget: &mut usize, out: &mut Vec<CatalogEntry>) {
    if depth > 4 || *budget == 0 {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        if *budget == 0 {
            return;
        }
        let path = entry.path();
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_dir() {
            walk_shortcuts(&path, depth + 1, budget, out);
            continue;
        }
        if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("lnk")) != Some(true) {
            continue;
        }
        *budget -= 1;
        if let Some(e) = shortcut_entry(&path) {
            out.push(e);
        }
    }
}
#[cfg(windows)]
fn shortcut_entry(lnk: &Path) -> Option<CatalogEntry> {
    let resolved = crate::services::shell_link::resolve(lnk)?;
    let name = resolved
        .name
        .filter(|n| !n.trim().is_empty())
        .or_else(|| {
            lnk.file_stem()
                .and_then(|s| s.to_str())
                .map(|s| s.trim_end_matches(".lnk").to_string())
        })?;
    let (kind, target) = if let Some(aumid) = resolved
        .target
        .strip_prefix("shell:AppsFolder")
        .or_else(|| resolved.target.strip_prefix("shell:::{A5A4CFBB-7B5A-436D-B6FF-3F51F732776F}"))
        .map(|s| s.trim().trim_start_matches('\\').to_string())
        .filter(|s| !s.is_empty())
    {
        (LaunchTarget::AppUserModelId, aumid)
    } else if let Some(scheme) = scheme_of(&resolved.target) {
        (LaunchTarget::Protocol, format!("{scheme}:"))
    } else if resolved.target.is_empty() {
        return None;
    } else {
        (LaunchTarget::Executable, resolved.target.clone())
    };
    let is_game = is_game_shortcut(&name, &resolved.target, lnk);
    let id = format!(
        "{}:{}",
        match kind {
            LaunchTarget::Executable => "app",
            LaunchTarget::AppUserModelId => "uwp",
            LaunchTarget::Protocol => "proto",
            LaunchTarget::Folder => "dir",
        },
        normalize(&name)
    );
    let aliases = aliases_for(&name, lnk);
    Some(CatalogEntry {
        id,
        name,
        kind,
        target,
        args: resolved.args.unwrap_or_default(),
        aliases,
        is_game,
    })
}
#[cfg(not(windows))]
fn shortcut_entry(_lnk: &Path) -> Option<CatalogEntry> {
    None
}
#[cfg(windows)]
fn scheme_of(path: &str) -> Option<String> {
    let (scheme, rest) = path.split_once(':')?;
    let rest = rest.trim_start_matches('/');
    if scheme.is_empty() || rest.is_empty() {
        return None;
    }
    if scheme.len() == 1 {
        return None;
    }
    if !scheme.chars().all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '-' || c == '.') {
        return None;
    }
    Some(scheme.to_lowercase())
}
fn aliases_for(name: &str, lnk: &Path) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut push = |s: String| {
        let t = s.trim().to_string();
        if !t.is_empty() && !out.iter().any(|x| x.eq_ignore_ascii_case(&t)) {
            out.push(t);
        }
    };
    let compact: String = name
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    if compact.len() >= 3 && !compact.eq_ignore_ascii_case(name) {
        push(compact);
    }
    if let Some(target) = lnk.file_stem() {
        let t = target.to_string_lossy();
        let stem = t.trim_end_matches(".lnk");
        if stem.len() >= 3 {
            push(stem.to_string());
        }
    }
    if let Some(first) = name.split_whitespace().next() {
        if first.len() >= 4 {
            push(first.to_string());
        }
    }
    out
}
#[cfg(windows)]
fn is_launcher_game_target(target: &str) -> bool {
    let t = target.to_lowercase();
    t.contains("steam://run/")
        || t.contains("steam://rungameid/")
        || t.contains("steamappid")
        || t.starts_with("com.epicgames.launcher://")
        || t.starts_with("gog://")
        || t.starts_with("goggalaxy://")
        || t.starts_with("origin://")
        || t.starts_with("uplay://")
        || t.starts_with("ubisoft://")
        || t.starts_with("battlenet://")
        || t.starts_with("battle.net://")
        || t.starts_with("xbox://")
        || t.starts_with("ms-xbl-")
}
#[cfg(windows)]
fn is_game_shortcut(name: &str, target: &str, lnk: &Path) -> bool {
    if is_launcher_game_target(target) {
        return true;
    }
    let tl = target.to_lowercase().replace('\\', "/");
    if tl.contains("steamapps/common/") {
        return true;
    }
    let lp = lnk.to_string_lossy().to_lowercase().replace('\\', "/");
    if lp.contains("steamapps/common/") {
        return true;
    }
    let _ = name;
    false
}
#[cfg(windows)]
const UNINSTALL_PATH: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
#[cfg(windows)]
const UNINSTALL_PATH_WOW64: &str =
    "Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
#[cfg(windows)]
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}
#[cfg(windows)]
fn scan_uninstall_registry() -> Vec<CatalogEntry> {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ,
        KEY_WOW64_32KEY, KEY_WOW64_64KEY,
    };
    let mut out = Vec::new();
    let roots: [(HKEY, &str); 3] = [
        (HKEY_CURRENT_USER, UNINSTALL_PATH),
        (HKEY_LOCAL_MACHINE, UNINSTALL_PATH),
        (HKEY_LOCAL_MACHINE, UNINSTALL_PATH_WOW64),
    ];
    for (root, sub) in roots {
        for extra in [None, Some(KEY_WOW64_64KEY), Some(KEY_WOW64_32KEY)] {
            let mut hkey = HKEY::default();
            let flags = match extra {
                Some(f) => KEY_READ | f,
                None => KEY_READ,
            };
            let st = unsafe {
                RegOpenKeyExW(root, windows::core::PCWSTR(wide(sub).as_ptr()), None, flags, &mut hkey)
            };
            if st != ERROR_SUCCESS {
                continue;
            }
            for name in reg_enum_names(&hkey) {
                let full = format!("{sub}\\{name}");
                let mut subkey = HKEY::default();
                let st = unsafe {
                    RegOpenKeyExW(
                        root,
                        windows::core::PCWSTR(wide(&full).as_ptr()),
                        None,
                        flags,
                        &mut subkey,
                    )
                };
                if st != ERROR_SUCCESS {
                    continue;
                }
                let display = reg_get_string(&subkey, "DisplayName");
                let loc = reg_get_string(&subkey, "InstallLocation");
                unsafe { let _ = RegCloseKey(subkey); }
                let display = display.or_else(|| {
                    let n = name.trim();
                    (!n.is_empty()).then(|| n.to_string())
                });
                let Some(display) = display else { continue };
                if display.trim().is_empty() {
                    continue;
                }
                let Some(exe) = loc.as_deref().and_then(first_exe_in) else {
                    continue;
                };
                out.push(builtin_entry(&display, &exe));
            }
            unsafe { let _ = RegCloseKey(hkey); }
        }
    }
    out
}
#[cfg(not(windows))]
fn scan_uninstall_registry() -> Vec<CatalogEntry> {
    Vec::new()
}
#[cfg(windows)]
fn reg_enum_names(hkey: &windows::Win32::System::Registry::HKEY) -> Vec<String> {
    use windows::Win32::Foundation::{ERROR_MORE_DATA, ERROR_NO_MORE_ITEMS, ERROR_SUCCESS};
    use windows::Win32::System::Registry::RegEnumKeyW;
    let mut names = Vec::new();
    for i in 0..3000u32 {
        let mut buf = vec![0u16; 1024];
        let written = unsafe { RegEnumKeyW(*hkey, i, Some(&mut buf)) };
        if written == ERROR_NO_MORE_ITEMS {
            break;
        }
        if written != ERROR_SUCCESS {
            if written == ERROR_MORE_DATA {
                continue;
            }
            break;
        }
        let len = written.0 as usize;
        if len > buf.len() {
            continue;
        }
        let s = String::from_utf16_lossy(&buf[..len]);
        if !s.trim().is_empty() {
            names.push(s);
        }
    }
    names
}
#[cfg(windows)]
fn reg_get_string(
    hkey: &windows::Win32::System::Registry::HKEY,
    value: &str,
) -> Option<String> {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegGetValueW, RRF_RT_REG_EXPAND_SZ, RRF_RT_REG_SZ, REG_ROUTINE_FLAGS,
    };
    const TYPES: REG_ROUTINE_FLAGS =
        REG_ROUTINE_FLAGS(RRF_RT_REG_SZ.0 | RRF_RT_REG_EXPAND_SZ.0);
    let name = wide(value);
    let empty = wide("");
    let mut size: u32 = 0;
    let st = unsafe {
        RegGetValueW(
            *hkey,
            windows::core::PCWSTR(empty.as_ptr()),
            windows::core::PCWSTR(name.as_ptr()),
            TYPES,
            None,
            None,
            Some(&mut size),
        )
    };
    if st != ERROR_SUCCESS || size == 0 {
        return None;
    }
    let cap = (size as usize / 2) + 2;
    let mut buf = vec![0u16; cap];
    let mut size2 = size;
    let st = unsafe {
        RegGetValueW(
            *hkey,
            windows::core::PCWSTR(empty.as_ptr()),
            windows::core::PCWSTR(name.as_ptr()),
            TYPES,
            None,
            Some(buf.as_mut_ptr() as *mut std::ffi::c_void),
            Some(&mut size2),
        )
    };
    if st != ERROR_SUCCESS {
        return None;
    }
    let used = (size2 as usize / 2).saturating_sub(1).min(buf.len());
    let s = String::from_utf16_lossy(&buf[..used]).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(expand_env(&s))
    }
}
fn expand_env(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let bytes: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == '%' {
            if let Some(end) = bytes[i + 1..].iter().position(|c| *c == '%') {
                let name: String = bytes[i + 1..i + 1 + end].iter().collect();
                if !name.is_empty() {
                    if let Ok(v) = std::env::var(&name) {
                        out.push_str(&v);
                        i = i + end + 2;
                        continue;
                    }
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    out
}
#[cfg(windows)]
fn first_exe_in(dir: &str) -> Option<String> {
    let d = PathBuf::from(expand_env(dir));
    if !d.is_dir() {
        return None;
    }
    let mut best: Option<(u8, PathBuf)> = None;
    let rd = std::fs::read_dir(&d).ok()?;
    for e in rd.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()).map(|x| x.eq_ignore_ascii_case("exe")) != Some(true) {
            continue;
        }
        let stem = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let rank = match stem.as_str() {
            s if s == "launcher" || s == "launch" || s == "start" || s == "run" || s == "app" => 0,
            s if !s.contains('-') && !s.contains('_') => 2,
            s if s.contains("launcher") || s.contains("launch") => 1,
            _ => 3,
        };
        if best.as_ref().map(|(r, _)| rank < *r).unwrap_or(true) {
            best = Some((rank, p));
        }
    }
    best.map(|(_, p)| p.to_string_lossy().to_string())
}
#[cfg(not(windows))]
fn first_exe_in(_dir: &str) -> Option<String> {
    None
}
#[cfg(windows)]
fn builtin_entry(name: &str, exe: &str) -> CatalogEntry {
    let stem = Path::new(exe)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let mut aliases = aliases_for(name, Path::new(&format!("{stem}.lnk")));
    if !stem.is_empty() {
        aliases.push(stem);
    }
    let el = exe.to_lowercase().replace('\\', "/");
    let is_game = el.contains("steamapps/common/")
        || el.contains("/gog galaxy/games/")
        || el.contains("/epic games/");
    CatalogEntry {
        id: format!("app:{}", normalize(name)),
        name: name.to_string(),
        kind: LaunchTarget::Executable,
        target: exe.to_string(),
        args: String::new(),
        aliases,
        is_game,
    }
}
pub fn steam_roots_for_check() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    for client in steam_client_dirs() {
        let vdf = client.join("steamapps/libraryfolders.vdf");
        if let Ok(text) = std::fs::read_to_string(&vdf) {
            for line in text.lines() {
                let line = line.trim();
                if let Some((_k, v)) = line.split_once('"') {
                    if let Some((_k2, val)) = v.split_once('"') {
                        let p = expand_env(&val.replace("\\\\", "\\"));
                        if !p.is_empty() {
                            roots.push(PathBuf::from(p));
                        }
                    }
                }
            }
        }
        roots.push(client.join("steamapps"));
    }
    roots
}
fn scan_steam() -> Vec<CatalogEntry> {
    let mut out = Vec::new();
    let mut roots = Vec::new();
    for client in steam_client_dirs() {
        let vdf = client.join("steamapps/libraryfolders.vdf");
        if let Ok(text) = std::fs::read_to_string(&vdf) {
            for line in text.lines() {
                let line = line.trim();
                if let Some((_k, v)) = line.split_once('"') {
                    if let Some((_k2, val)) = v.split_once('"') {
                        let p = expand_env(&val.replace("\\\\", "\\"));
                        if !p.is_empty() {
                            roots.push(PathBuf::from(p));
                        }
                    }
                }
            }
        }
        roots.push(client.join("steamapps"));
    }
    let mut seen = std::collections::HashSet::new();
    for root in roots {
        if !seen.insert(root.clone()) {
            continue;
        }
        let Ok(rd) = std::fs::read_dir(&root) else {
            continue;
        };
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str()).map(|x| x.eq_ignore_ascii_case("acf")) != Some(true) {
                continue;
            }
            let Ok(text) = std::fs::read_to_string(&p) else {
                continue;
            };
            let appid = acf_value(&text, "appid");
            let Some(appid) = appid else { continue };
            let Some(name) = acf_value(&text, "name") else { continue };
            if name.trim().is_empty() {
                continue;
            }
            out.push(CatalogEntry {
                id: format!("game:{appid}"),
                name,
                kind: LaunchTarget::Protocol,
                target: format!("steam://run/{appid}"),
                args: String::new(),
                aliases: vec![appid.clone(), format!("steam {appid}")],
                is_game: true,
            });
        }
    }
    out
}
fn scan_desktop() -> Vec<CatalogEntry> {
    let mut out = Vec::new();
    let mut dirs = Vec::new();
    if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        dirs.push(PathBuf::from(&home).join("Desktop"));
        dirs.push(PathBuf::from(&home).join("OneDrive/Desktop"));
    }
    if let Ok(pubdir) = std::env::var("PUBLIC") {
        dirs.push(PathBuf::from(pubdir).join("Desktop"));
    } else {
        dirs.push(PathBuf::from("C:/Users/Public/Desktop"));
    }
    let mut budget = 400usize;
    for dir in dirs {
        walk_shortcuts(&dir, 1, &mut budget, &mut out);
    }
    out
}
fn scan_epic_manifests() -> Vec<CatalogEntry> {
    let mut out = Vec::new();
    let base = std::env::var("ProgramData")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("C:/ProgramData"));
    let dir = base.join("Epic/EpicGamesLauncher/Data/Manifests");
    let Ok(rd) = std::fs::read_dir(&dir) else {
        return out;
    };
    for e in rd.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()).map(|x| x.eq_ignore_ascii_case("item")) != Some(true) {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(&p) else {
            continue;
        };
        let name = json_str(&text, "DisplayName");
        let loc = json_str(&text, "InstallLocation");
        let exe = json_str(&text, "LaunchExecutable");
        let (Some(name), Some(loc), Some(exe)) = (name, loc, exe) else {
            continue;
        };
        if name.trim().is_empty() {
            continue;
        }
        let full = PathBuf::from(&loc).join(&exe);
        let target = full.to_string_lossy().to_string();
        let mut aliases = aliases_for(&name, Path::new(&format!("{name}.lnk")));
        if let Some(app) = json_str(&text, "CatalogNamespace").or_else(|| json_str(&text, "AppName")) {
            if app.trim().len() >= 2 {
                aliases.push(app.trim().to_string());
            }
        }
        out.push(CatalogEntry {
            id: format!("game:epic:{}", fold(&name)),
            name: name.clone(),
            kind: LaunchTarget::Executable,
            target,
            args: String::new(),
            aliases,
            is_game: true,
        });
    }
    out
}
fn json_str(text: &str, key: &str) -> Option<String> {
    let pat = format!("\"{key}\"");
    let i = text.find(&pat)?;
    let rest = text[i + pat.len()..].trim_start();
    let rest = rest.strip_prefix(':')?.trim_start();
    let rest = rest.strip_prefix('"')?;
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}
fn scan_gog_games_dir() -> Vec<CatalogEntry> {
    let mut out = Vec::new();
    let candidates: Vec<PathBuf> = [
        std::env::var("ProgramFiles(x86)").ok().map(|b| PathBuf::from(b).join("GOG Galaxy/Games")),
        std::env::var("ProgramFiles").ok().map(|b| PathBuf::from(b).join("GOG Galaxy/Games")),
    ]
    .into_iter()
    .flatten()
    .collect();
    for root in candidates {
        let Ok(rd) = std::fs::read_dir(&root) else {
            continue;
        };
        for e in rd.flatten().take(300) {
            let p = e.path();
            if !p.is_dir() {
                continue;
            }
            let Some(exe) = first_exe_in(&p.to_string_lossy()) else {
                continue;
            };
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.trim().is_empty() {
                continue;
            }
            out.push(CatalogEntry {
                id: format!("game:gog:{}", fold(&name)),
                name: name.clone(),
                kind: LaunchTarget::Executable,
                target: exe,
                args: String::new(),
                aliases: aliases_for(&name, Path::new(&format!("{name}.lnk"))),
                is_game: true,
            });
        }
    }
    out
}
fn steam_client_dirs() -> Vec<PathBuf> {
    let mut out = Vec::new();
    let bases: Vec<PathBuf> = [
        std::env::var("ProgramFiles(x86)").ok().map(PathBuf::from),
        std::env::var("ProgramFiles").ok().map(PathBuf::from),
        std::env::var("LOCALAPPDATA").ok().map(PathBuf::from),
    ]
    .into_iter()
    .flatten()
    .collect();
    for b in bases {
        for leaf in ["Steam", "SteamLibrary"] {
            let p = b.join(leaf);
            if p.join("steamapps").is_dir() {
                out.push(p);
            }
        }
    }
    #[cfg(windows)]
    {
        for root in [hkcu_steam_path(), hklm_steam_path()] {
            if let Some(p) = root {
                if p.join("steamapps").is_dir() && !out.contains(&p) {
                    out.push(p);
                }
            }
        }
    }
    out
}
#[cfg(windows)]
fn hkcu_steam_path() -> Option<PathBuf> {
    reg_steam_path(
        windows::Win32::System::Registry::HKEY_CURRENT_USER,
        "Software\\Valve\\Steam",
    )
}
#[cfg(windows)]
fn hklm_steam_path() -> Option<PathBuf> {
    reg_steam_path(
        windows::Win32::System::Registry::HKEY_LOCAL_MACHINE,
        "Software\\Valve\\Steam",
    )
        .or_else(|| {
            reg_steam_path(
                windows::Win32::System::Registry::HKEY_LOCAL_MACHINE,
                "Software\\WOW6432Node\\Valve\\Steam",
            )
        })
}
#[cfg(windows)]
fn reg_steam_path(
    root: windows::Win32::System::Registry::HKEY,
    sub: &str,
) -> Option<PathBuf> {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, HKEY, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY,
    };
    for extra in [None, Some(KEY_WOW64_64KEY), Some(KEY_WOW64_32KEY)] {
        let mut hkey = HKEY::default();
        let flags = match extra {
            Some(f) => KEY_READ | f,
            None => KEY_READ,
        };
        let st = unsafe {
            RegOpenKeyExW(
                root,
                windows::core::PCWSTR(wide(sub).as_ptr()),
                None,
                flags,
                &mut hkey,
            )
        };
        if st != ERROR_SUCCESS {
            continue;
        }
        let v = reg_get_string(&hkey, "SteamPath").or_else(|| reg_get_string(&hkey, "InstallPath"));
        unsafe { let _ = RegCloseKey(hkey); }
        if let Some(v) = v {
            let p = PathBuf::from(expand_env(&v));
            if p.join("steamapps").is_dir() {
                return Some(p);
            }
        }
    }
    None
}
fn acf_value(text: &str, key: &str) -> Option<String> {
    for line in text.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix('"') else {
            continue;
        };
        let Some(end) = rest.find('"') else { continue };
        let k = &rest[..end];
        if !k.eq_ignore_ascii_case(key) {
            continue;
        }
        let after = rest[end + 1..].trim();
        if let Some(after) = after.strip_prefix('"') {
            if let Some(ve) = after.find('"') {
                return Some(after[..ve].to_string());
            }
        }
        let after = after.strip_prefix('"').unwrap_or(after);
        let cleaned = after.trim_end_matches('"').trim();
        if cleaned.is_empty() {
            return None;
        }
        return Some(cleaned.to_string());
    }
    None
}
