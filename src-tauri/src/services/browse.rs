use std::collections::HashMap;
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use crate::services::{AppLogger, PathResolver};
const BROWSE_MAX_BYTES: usize = 2 * 1024 * 1024;
const BROWSE_DOWNLOAD_MAX: usize = 50 * 1024 * 1024;
const BROWSE_TIMEOUT: Duration = Duration::from_secs(30);
const BROWSE_MAX_TEXT: usize = 60_000;
const MAX_PAGE_LINKS: usize = 200;
const SESSION_TTL: Duration = Duration::from_secs(15 * 60);
const MAX_SESSIONS: usize = 8;
const MAX_SESSION_STEPS: u32 = 40;
const DEFAULT_SESSION_ID: &str = "default";
struct BrowseSession {
    client: reqwest::Client,
    current_url: Option<String>,
    last_page: Option<BrowseResult>,
    steps: u32,
    last_used: Instant,
}
impl BrowseSession {
    fn new() -> Self {
        let client = reqwest::Client::builder()
            .cookie_store(true)
            .redirect(reqwest::redirect::Policy::limited(10))
            .timeout(BROWSE_TIMEOUT)
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) SoulOfWaifu/3.0 BrowseTool")
            .build()
            .expect("static browse client");
        Self {
            client,
            current_url: None,
            last_page: None,
            steps: 0,
            last_used: Instant::now(),
        }
    }
    fn idle_for(&self) -> Duration {
        self.last_used.elapsed()
    }
}
struct Registry {
    sessions: HashMap<String, BrowseSession>,
}
static REGISTRY: std::sync::OnceLock<tokio::sync::Mutex<Registry>> = std::sync::OnceLock::new();
fn registry() -> &'static tokio::sync::Mutex<Registry> {
    REGISTRY.get_or_init(|| {
        tokio::sync::Mutex::new(Registry {
            sessions: HashMap::new(),
        })
    })
}
fn sanitize_session_id(raw: Option<&str>) -> String {
    let cleaned: String = raw
        .unwrap_or("")
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(48)
        .collect();
    if cleaned.is_empty() {
        DEFAULT_SESSION_ID.to_string()
    } else {
        cleaned
    }
}
#[derive(Clone)]
struct SessionSnapshot {
    client: reqwest::Client,
    current_url: Option<String>,
    last_page: Option<BrowseResult>,
    step: u32,
}
fn prepare_sessions(reg: &mut Registry, id: &str) -> Result<u32, String> {
    reg.sessions.retain(|_, s| s.idle_for() < SESSION_TTL);
    if reg.sessions.len() >= MAX_SESSIONS && !reg.sessions.contains_key(id) {
        if let Some(victim) = reg
            .sessions
            .iter()
            .min_by_key(|(_, s)| s.last_used)
            .map(|(k, _)| k.clone())
        {
            reg.sessions.remove(&victim);
            AppLogger::info("browse", &format!("evicted least recently used session {victim}"));
        }
    }
    let session = reg
        .sessions
        .entry(id.to_string())
        .or_insert_with(BrowseSession::new);
    if session.steps >= MAX_SESSION_STEPS {
        return Err(format!(
            "BROWSE_STEP_LIMIT: session {id} used all {MAX_SESSION_STEPS} steps; start a new session_id"
        ));
    }
    session.steps += 1;
    session.last_used = Instant::now();
    Ok(session.steps)
}
async fn snapshot_session(id: &str) -> Result<SessionSnapshot, String> {
    let mut guard = registry().lock().await;
    let step = prepare_sessions(&mut guard, id)?;
    let session = guard
        .sessions
        .get_mut(id)
        .ok_or_else(|| "BROWSE_SESSION_LOST".to_string())?;
    session.last_used = Instant::now();
    Ok(SessionSnapshot {
        client: session.client.clone(),
        current_url: session.current_url.clone(),
        last_page: session.last_page.clone(),
        step,
    })
}
async fn commit_step(id: &str, result: &BrowseResult, navigates: bool) {
    let mut guard = registry().lock().await;
    if let Some(session) = guard.sessions.get_mut(id) {
        session.last_used = Instant::now();
        if navigates {
            session.current_url = Some(result.final_url.clone());
            session.last_page = Some(result.clone());
        }
    }
}
pub async fn drop_session(raw_id: Option<&str>) {
    let id = sanitize_session_id(raw_id);
    let mut guard = registry().lock().await;
    if guard.sessions.remove(&id).is_some() {
        AppLogger::info("browse", &format!("dropped session {id}"));
    }
}
pub async fn session_report() -> Vec<(String, u32)> {
    let guard = registry().lock().await;
    let mut out: Vec<(String, u32)> = guard
        .sessions
        .iter()
        .map(|(k, s)| (k.clone(), s.steps))
        .collect();
    out.sort();
    out
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebLink {
    pub index: usize,
    pub href: String,
    pub text: String,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WebField {
    pub name: String,
    pub value: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebForm {
    pub index: usize,
    pub action: String,
    pub method: String,
    pub inputs: Vec<WebInput>,
    pub hidden: Vec<WebField>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebInput {
    pub name: String,
    pub itype: String,
    pub value: String,
    pub placeholder: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowseResult {
    pub url: String,
    pub final_url: String,
    pub status: u16,
    pub title: String,
    pub description: String,
    pub text: String,
    pub links: Vec<WebLink>,
    pub forms: Vec<WebForm>,
    pub images_without_alt: usize,
    pub truncated: bool,
    pub bytes: usize,
    pub action: String,
    pub step: u32,
    pub mime: String,
    pub downloaded_path: Option<String>,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum BrowseAction {
    Open,
    Follow,
    Submit,
    Download,
}
impl BrowseAction {
    fn parse(raw: Option<&str>) -> Result<Self, String> {
        match raw.map(|s| s.trim().to_ascii_lowercase()).as_deref() {
            None | Some("") | Some("open") => Ok(BrowseAction::Open),
            Some("follow") | Some("click") => Ok(BrowseAction::Follow),
            Some("submit") => Ok(BrowseAction::Submit),
            Some("download") => Ok(BrowseAction::Download),
            Some(other) => Err(format!(
                "BROWSE_BAD_ACTION: {other:?} (use open | follow | submit | download)"
            )),
        }
    }
    fn label(self) -> &'static str {
        match self {
            BrowseAction::Open => "open",
            BrowseAction::Follow => "follow",
            BrowseAction::Submit => "submit",
            BrowseAction::Download => "download",
        }
    }
}
#[derive(Debug, Clone, PartialEq)]
struct RequestPlan {
    url: reqwest::Url,
    method: String,
    body: Option<String>,
}
#[allow(clippy::too_many_arguments)]
fn plan_request(
    action: BrowseAction,
    url_arg: Option<&str>,
    link_index: Option<usize>,
    form_index: Option<usize>,
    method_arg: Option<&str>,
    fields: Option<&std::collections::HashMap<String, String>>,
    session_url: Option<&str>,
    last_page: Option<&BrowseResult>,
) -> Result<RequestPlan, String> {
    let (raw_target, method, mut pairs) = match action {
        BrowseAction::Follow => match link_index {
            Some(i) => (
                link_at(last_page, i)?.href.clone(),
                "GET".to_string(),
                Vec::new(),
            ),
            None => (url_arg.unwrap_or("").to_string(), "GET".to_string(), Vec::new()),
        },
        BrowseAction::Submit => match form_index {
            Some(i) => {
                let form = form_at(last_page, i)?;
                let method = method_arg
                    .map(|m| m.trim().to_ascii_uppercase())
                    .filter(|m| !m.is_empty())
                    .unwrap_or_else(|| form.method.clone());
                let mut pairs = form.hidden.clone();
                for input in &form.inputs {
                    if !input.value.is_empty() {
                        pairs.push(WebField {
                            name: input.name.clone(),
                            value: input.value.clone(),
                        });
                    }
                }
                (form.action.clone(), method, pairs)
            }
            None => (
                url_arg.unwrap_or("").to_string(),
                method_arg
                    .map(|m| m.trim().to_ascii_uppercase())
                    .filter(|m| !m.is_empty())
                    .unwrap_or_else(|| "GET".to_string()),
                Vec::new(),
            ),
        },
        BrowseAction::Open | BrowseAction::Download => {
            (url_arg.unwrap_or("").to_string(), "GET".to_string(), Vec::new())
        }
    };
    if let Some(extra) = fields {
        for (name, value) in extra {
            match pairs.iter_mut().find(|p| &p.name == name) {
                Some(existing) => existing.value = value.clone(),
                None => pairs.push(WebField {
                    name: name.clone(),
                    value: value.clone(),
                }),
            }
        }
    }
    let mut url = resolve_target(session_url, &raw_target)?;
    let body = match method.as_str() {
        "GET" => {
            if !pairs.is_empty() {
                let qs = encode_form(&pairs);
                let mut s = url.to_string();
                if !(s.ends_with('?') || s.ends_with('&')) {
                    s.push(if s.contains('?') { '&' } else { '?' });
                }
                s.push_str(&qs);
                url = reqwest::Url::parse(&s).map_err(|e| format!("BROWSE_BAD_URL: {e}"))?;
            }
            None
        }
        "POST" => Some(encode_form(&pairs)),
        other => {
            return Err(format!(
                "BROWSE_BAD_METHOD: {other} is not supported (use GET or POST)"
            ))
        }
    };
    Ok(RequestPlan {
        url,
        method,
        body,
    })
}
fn resolve_target(session_url: Option<&str>, raw: &str) -> Result<reqwest::Url, String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err(
            "BROWSE_URL_REQUIRED: pass url, or link_index/form_index from the previous page"
                .to_string(),
        );
    }
    let joined = match session_url {
        Some(base) => {
            let base =
                reqwest::Url::parse(base).map_err(|e| format!("BROWSE_BAD_SESSION_URL: {e}"))?;
            match reqwest::Url::parse(raw) {
                Ok(absolute) => absolute,
                Err(_) => base.join(raw).map_err(|e| format!("BROWSE_BAD_URL: {e}"))?,
            }
        }
        None => reqwest::Url::parse(raw)
            .map_err(|_| "BROWSE_URL_RELATIVE: no open page to resolve this against yet".to_string())?,
    };
    if !matches!(joined.scheme(), "http" | "https") {
        return Err(format!(
            "BROWSE_SCHEME_REJECTED: only http(s) is allowed, got {}",
            joined.scheme()
        ));
    }
    Ok(joined)
}
fn link_at<'a>(page: Option<&'a BrowseResult>, index: usize) -> Result<&'a WebLink, String> {
    page.and_then(|p| p.links.get(index)).ok_or_else(|| {
        format!("BROWSE_LINK_NOT_FOUND: no link #{index} on the current page (open it first)")
    })
}
fn form_at<'a>(page: Option<&'a BrowseResult>, index: usize) -> Result<&'a WebForm, String> {
    page.and_then(|p| p.forms.get(index)).ok_or_else(|| {
        format!("BROWSE_FORM_NOT_FOUND: no form #{index} on the current page (open it first)")
    })
}
fn encode_form(pairs: &[WebField]) -> String {
    pairs
        .iter()
        .map(|p| {
            format!(
                "{}={}",
                crate::services::search::encode_query(&p.name),
                crate::services::search::encode_query(&p.value)
            )
        })
        .collect::<Vec<_>>()
        .join("&")
}
#[allow(clippy::too_many_arguments)]
pub async fn run_browse(
    url: Option<String>,
    task: Option<String>,
    action: Option<String>,
    link_index: Option<usize>,
    form_index: Option<usize>,
    fields: Option<std::collections::HashMap<String, String>>,
    method: Option<String>,
    session_id: Option<String>,
) -> Result<BrowseResult, String> {
    let action = BrowseAction::parse(action.as_deref())?;
    let id = sanitize_session_id(session_id.as_deref());
    let snapshot = snapshot_session(&id).await?;
    let plan = plan_request(
        action,
        url.as_deref(),
        link_index,
        form_index,
        method.as_deref(),
        fields.as_ref(),
        snapshot.current_url.as_deref(),
        snapshot.last_page.as_ref(),
    )?;
    AppLogger::info(
        "browse",
        &format!(
            "step {} [{}] {} {} (task: {})",
            snapshot.step,
            id,
            action.label(),
            AppLogger::host_of(&plan.url.to_string()),
            task.as_deref().unwrap_or("-")
        ),
    );
    let result = match action {
        BrowseAction::Download => download_file(&snapshot.client, &plan, snapshot.step).await?,
        _ => fetch_page(&snapshot.client, &plan, action, snapshot.step).await?,
    };
    commit_step(&id, &result, action != BrowseAction::Download).await;
    Ok(result)
}
async fn send(plan: &RequestPlan, client: &reqwest::Client) -> Result<reqwest::Response, String> {
    let req = match plan.method.as_str() {
        "POST" => client
            .post(plan.url.clone())
            .header(reqwest::header::CONTENT_TYPE, "application/x-www-form-urlencoded")
            .body(plan.body.clone().unwrap_or_default()),
        _ => client.get(plan.url.clone()),
    };
    req.send().await.map_err(|e| format!("BROWSE_UNREACHABLE: {e}"))
}
async fn read_body(mut resp: reqwest::Response, cap: usize) -> Result<(Vec<u8>, bool), String> {
    let declared = resp.content_length().unwrap_or(0) as usize;
    let mut truncated = declared > cap;
    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("BROWSE_READ_FAILED: {e}"))?
    {
        if buf.len() + chunk.len() > cap {
            let room = cap - buf.len();
            buf.extend_from_slice(&chunk[..room]);
            truncated = true;
            break;
        }
        buf.extend_from_slice(&chunk);
    }
    Ok((buf, truncated))
}
fn mime_of(resp: &reqwest::Response) -> String {
    resp.headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase()
}
async fn fetch_page(
    client: &reqwest::Client,
    plan: &RequestPlan,
    action: BrowseAction,
    step: u32,
) -> Result<BrowseResult, String> {
    let resp = send(plan, client).await?;
    let status = resp.status().as_u16();
    let final_url = resp.url().to_string();
    if !status_is_success(status) {
        return Err(format!("BROWSE_HTTP_{status}: {final_url}"));
    }
    let mime = mime_of(&resp);
    let (buf, truncated) = read_body(resp, BROWSE_MAX_BYTES).await?;
    let requested = plan.url.to_string();
    if mime.starts_with("application/json") || (!mime.contains("html") && !mime.is_empty()) {
        let body = String::from_utf8_lossy(&buf);
        return Ok(BrowseResult {
            url: requested,
            final_url,
            status,
            title: String::new(),
            description: mime.clone(),
            text: truncate_text(&body),
            links: Vec::new(),
            forms: Vec::new(),
            images_without_alt: 0,
            truncated,
            bytes: buf.len(),
            action: action.label().to_string(),
            step,
            mime,
            downloaded_path: None,
        });
    }
    let html = String::from_utf8_lossy(&buf).to_string();
    let mut parsed = parse_page(&requested, &final_url, status, &html, truncated, buf.len());
    parsed.action = action.label().to_string();
    parsed.step = step;
    parsed.mime = mime;
    Ok(parsed)
}
async fn download_file(
    client: &reqwest::Client,
    plan: &RequestPlan,
    step: u32,
) -> Result<BrowseResult, String> {
    let resp = send(plan, client).await?;
    let status = resp.status().as_u16();
    let final_url = resp.url().to_string();
    if !status_is_success(status) {
        return Err(format!("BROWSE_HTTP_{status}: {final_url}"));
    }
    let mime = mime_of(&resp);
    let disposition = resp
        .headers()
        .get(reqwest::header::CONTENT_DISPOSITION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let (buf, _) = read_body(resp, BROWSE_DOWNLOAD_MAX + 1).await?;
    if buf.len() > BROWSE_DOWNLOAD_MAX {
        return Err(format!(
            "BROWSE_DOWNLOAD_TOO_LARGE: over {} MB ({})",
            BROWSE_DOWNLOAD_MAX / (1024 * 1024),
            AppLogger::host_of(&final_url)
        ));
    }
    let filename = download_filename(&disposition, &final_url, &mime);
    let (raw_stem, raw_ext) = split_filename(&filename);
    let stem = truncate_stem(&download_sanitize_stem(&raw_stem));
    let ext = sanitize_extension(&raw_ext);
    let filename = if ext.is_empty() {
        stem.clone()
    } else {
        format!("{stem}.{ext}")
    };
    let dir = PathResolver::resolve_write("app/downloads/browse");
    std::fs::create_dir_all(&dir).map_err(|e| format!("BROWSE_SANDBOX_FAILED: {e}"))?;
    let dest = crate::commands::tools::unique_file_path(&dir, &stem, &ext);
    std::fs::write(&dest, &buf).map_err(|e| format!("BROWSE_WRITE_FAILED: {e}"))?;
    let path = dest.to_string_lossy().to_string();
    AppLogger::info(
        "browse",
        &format!("download {filename} -> {path} ({} bytes)", buf.len()),
    );
    Ok(BrowseResult {
        url: plan.url.to_string(),
        final_url,
        status,
        title: filename,
        description: format!("downloaded {mime}"),
        text: String::new(),
        links: Vec::new(),
        forms: Vec::new(),
        images_without_alt: 0,
        truncated: false,
        bytes: buf.len(),
        action: "download".to_string(),
        step,
        mime,
        downloaded_path: Some(path),
    })
}
fn download_filename(disposition: &str, url: &str, mime: &str) -> String {
    let from_star = disposition
        .split(';')
        .map(|p| p.trim())
        .find_map(|p| p.strip_prefix("filename*="))
        .map(|v| v.trim().trim_matches('"').trim_matches('\''))
        .filter(|v| !v.is_empty())
        .map(|v| {
            let encoded = v.split("''").last().unwrap_or(v);
            percent_decode(encoded)
        })
        .filter(|v| !v.trim().is_empty());
    let from_quoted = {
        let mut last: Option<String> = None;
        let mut rest = disposition;
        while let Some(pos) = rest.find("filename=\"") {
            let after = &rest[pos + "filename=\"".len()..];
            if let Some(end) = after.find('"') {
                let v = after[..end].trim().to_string();
                if !v.is_empty() {
                    last = Some(v);
                }
                rest = &after[end + 1..];
            } else {
                break;
            }
        }
        last
    };
    let from_header = from_quoted.or_else(|| {
        disposition
            .split(';')
            .map(|p| p.trim())
            .find_map(|p| p.strip_prefix("filename="))
            .map(|v| v.trim().trim_matches('"').trim_matches('\''))
            .filter(|v| !v.is_empty())
            .map(|v| v.to_string())
    });
    let from_url = reqwest::Url::parse(url)
        .ok()
        .and_then(|u| u.path_segments().and_then(|s| s.last()).map(|s| s.to_string()))
        .map(|s| percent_decode(&s))
        .filter(|s| !s.is_empty() && s != "/" && s != "index.html");
    let name = from_star
        .or(from_header)
        .or(from_url)
        .unwrap_or_else(|| format!("download{}", extension_for_mime(mime)));
    if name.contains('.') && !name.starts_with('.') {
        name
    } else {
        let ext = extension_for_mime(mime);
        if ext.is_empty() {
            name
        } else {
            format!("{name}{ext}")
        }
    }
}
fn split_filename(name: &str) -> (String, String) {
    match name.rfind('.') {
        Some(i) if i > 0 && i + 1 < name.len() => (name[..i].to_string(), name[i + 1..].to_string()),
        _ => (name.to_string(), String::new()),
    }
}
fn sanitize_extension(ext: &str) -> String {
    ext.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(10)
        .collect::<String>()
        .to_ascii_lowercase()
}
fn download_sanitize_stem(name: &str) -> String {
    let mapped: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '_' || c == '-' || c == ' ' {
                if c == ' ' { '_' } else { c }
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = mapped.trim_matches(|c| c == '_' || c == '.' || c == ' ').trim();
    if trimmed.is_empty() {
        "download".to_string()
    } else {
        trimmed.to_string()
    }
}
fn truncate_stem(stem: &str) -> String {
    if stem.chars().count() <= 80 {
        stem.to_string()
    } else {
        stem.chars().take(80).collect()
    }
}
fn extension_for_mime(mime: &str) -> &'static str {
    match mime {
        "text/html" => ".html",
        "text/plain" => ".txt",
        "text/css" => ".css",
        "application/json" => ".json",
        "application/pdf" => ".pdf",
        "application/zip" => ".zip",
        "image/png" => ".png",
        "image/jpeg" => ".jpg",
        "image/gif" => ".gif",
        "image/webp" => ".webp",
        "application/octet-stream" => ".bin",
        _ => "",
    }
}
fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(byte) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(byte);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}
fn status_is_success(code: u16) -> bool {
    (200..400).contains(&code)
}
fn truncate_text(s: &str) -> String {
    if s.chars().count() <= BROWSE_MAX_TEXT {
        s.to_string()
    } else {
        let cut: String = s.chars().take(BROWSE_MAX_TEXT).collect();
        format!("{cut}\n…[truncated at {BROWSE_MAX_TEXT} chars]")
    }
}
fn parse_page(
    request_url: &str,
    final_url: &str,
    status: u16,
    html: &str,
    truncated: bool,
    bytes: usize,
) -> BrowseResult {
    let re_script = regex::Regex::new(
        r#"(?is)<script\b[^>]*>.*?</script\s*>|<style\b[^>]*>.*?</style\s*>|<noscript\b[^>]*>.*?</noscript\s*>|<template\b[^>]*>.*?</template\s*>"#,
    )
    .expect("static regex");
    let re_title = regex::Regex::new(r"(?is)<title[^>]*>(.*?)</title>").expect("static regex");
    let re_meta_desc = regex::Regex::new(
        r#"(?is)<meta\b[^>]*\bname\s*=\s*["']?description["']?[^>]*\bcontent\s*=\s*["']([^"']*)["']"#,
    )
    .expect("static regex");
    let re_meta_desc2 = regex::Regex::new(
        r#"(?is)<meta\b[^>]*\bcontent\s*=\s*["']([^"']*)["'][^>]*\bname\s*=\s*["']?description["']?"#,
    )
    .expect("static regex");
    let re_href = regex::Regex::new(r#"(?is)<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>(.*?)</a>"#)
        .expect("static regex");
    let re_form = regex::Regex::new(r"(?is)<form\b([^>]*)>(.*?)</form\s*>").expect("static regex");
    let re_attr = regex::Regex::new(r#"(?is)\b([a-zA-Z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))"#)
        .expect("static regex");
    let re_input = regex::Regex::new(r"(?is)<(input|textarea|select)\b([^>]*)>").expect("static regex");
    let re_img = regex::Regex::new(r"(?is)<img\b([^>]*)>").expect("static regex");
    let re_block = regex::Regex::new(
        r"(?i)</?(p|div|br|li|tr|h[1-6]|section|article|header|footer|main|aside|ul|ol|table|blockquote|pre)\b[^>]*>",
    )
    .expect("static regex");
    let re_tag = regex::Regex::new(r"(?s)<[^>]*>").expect("static regex");
    let re_ws = regex::Regex::new(r"[ \t\u{a0}]+").expect("static regex");
    let re_blank = regex::Regex::new(r"\n{3,}").expect("static regex");
    let re_entity = regex::Regex::new(r"&(#x?[0-9a-fA-F]+|[a-zA-Z]+);").expect("static regex");
    let title = re_title
        .captures(html)
        .and_then(|c| c.get(1))
        .map(|m| decode_entities(&re_entity, &strip_tags(&re_tag, m.as_str())))
        .unwrap_or_default();
    let description = re_meta_desc
        .captures(html)
        .or_else(|| re_meta_desc2.captures(html))
        .and_then(|c| c.get(1))
        .map(|m| decode_entities(&re_entity, m.as_str()))
        .unwrap_or_default();
    let no_hidden = re_script.replace_all(html, " ");
    let with_breaks = re_block.replace_all(&no_hidden, "\n");
    let stripped = strip_tags(&re_tag, &with_breaks);
    let decoded = decode_entities(&re_entity, &stripped);
    let cleaned = re_ws.replace_all(&decoded, " ");
    let lines: Vec<&str> = cleaned
        .split('\n')
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .collect();
    let text = truncate_text(&re_blank.replace_all(&lines.join("\n"), "\n\n").to_string());
    let base = reqwest::Url::parse(final_url).ok();
    let mut links: Vec<WebLink> = Vec::new();
    for c in re_href.captures_iter(html) {
        let href = c.get(1).map(|m| m.as_str()).unwrap_or("");
        if href.is_empty() || href.starts_with('#') || href.starts_with("javascript:") {
            continue;
        }
        let absolute = match &base {
            Some(b) => b.join(href).map(|u| u.to_string()).unwrap_or_else(|_| href.to_string()),
            None => href.to_string(),
        };
        let label = decode_entities(&re_entity, &strip_tags(&re_tag, c.get(2).map(|m| m.as_str()).unwrap_or("")));
        links.push(WebLink {
            index: links.len(),
            text: truncate_text(&label),
            href: absolute,
        });
        if links.len() >= MAX_PAGE_LINKS {
            break;
        }
    }
    let mut forms: Vec<WebForm> = Vec::new();
    for c in re_form.captures_iter(html) {
        let attrs = c.get(1).map(|m| m.as_str()).unwrap_or("");
        let body = c.get(2).map(|m| m.as_str()).unwrap_or("");
        let action_raw = attr(&re_attr, attrs, "action");
        let action = match (&base, action_raw.is_empty()) {
            (_, true) => final_url.to_string(),
            (Some(b), false) => b.join(&action_raw).map(|u| u.to_string()).unwrap_or(action_raw.clone()),
            (None, false) => action_raw.clone(),
        };
        let method = attr(&re_attr, attrs, "method").to_ascii_uppercase();
        let method = if method.is_empty() { "GET".to_string() } else { method };
        let mut inputs: Vec<WebInput> = Vec::new();
        let mut hidden: Vec<WebField> = Vec::new();
        for i in re_input.captures_iter(body) {
            let tag = i.get(1).map(|m| m.as_str()).unwrap_or("input").to_ascii_lowercase();
            let iattrs = i.get(2).map(|m| m.as_str()).unwrap_or("");
            let itype = if tag == "input" {
                let t = attr(&re_attr, iattrs, "type");
                if t.is_empty() { "text".to_string() } else { t }
            } else {
                tag.clone()
            };
            let name = attr(&re_attr, iattrs, "name");
            let value = decode_entities(&re_entity, &attr(&re_attr, iattrs, "value"));
            if itype.eq_ignore_ascii_case("hidden") {
                if !name.is_empty() && hidden.len() < 20 {
                    hidden.push(WebField { name, value });
                }
                continue;
            }
            if itype.eq_ignore_ascii_case("submit")
                || itype.eq_ignore_ascii_case("button")
                || itype.eq_ignore_ascii_case("image")
                || itype.eq_ignore_ascii_case("file")
            {
                continue;
            }
            inputs.push(WebInput {
                name,
                itype,
                value,
                placeholder: decode_entities(&re_entity, &attr(&re_attr, iattrs, "placeholder")),
            });
            if inputs.len() >= 50 {
                break;
            }
        }
        forms.push(WebForm {
            index: forms.len(),
            action,
            method,
            inputs,
            hidden,
        });
        if forms.len() >= 20 {
            break;
        }
    }
    let mut images_without_alt = 0usize;
    for c in re_img.captures_iter(html) {
        let a = c.get(1).map(|m| m.as_str()).unwrap_or("");
        if attr(&re_attr, a, "alt").trim().is_empty() {
            images_without_alt += 1;
        }
    }
    BrowseResult {
        url: request_url.to_string(),
        final_url: final_url.to_string(),
        status,
        title,
        description,
        text,
        links,
        forms,
        images_without_alt,
        truncated,
        bytes,
        action: "open".to_string(),
        step: 0,
        mime: "text/html".to_string(),
        downloaded_path: None,
    }
}
fn strip_tags(re: &regex::Regex, s: &str) -> String {
    re.replace_all(s, "").to_string()
}
fn attr(re: &regex::Regex, attrs: &str, name: &str) -> String {
    for c in re.captures_iter(attrs) {
        if c.get(1).map(|m| m.as_str().to_ascii_lowercase()).as_deref() == Some(name) {
            for g in [2usize, 3, 4] {
                if let Some(v) = c.get(g) {
                    return v.as_str().to_string();
                }
            }
        }
    }
    String::new()
}
fn decode_entities(re: &regex::Regex, s: &str) -> String {
    re.replace_all(s, |caps: &regex::Captures| {
        let raw = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let decoded: Option<char> = if let Some(hex) = raw.strip_prefix("#x").or_else(|| raw.strip_prefix("#X")) {
            u32::from_str_radix(hex, 16).ok().and_then(char::from_u32)
        } else if let Some(dec) = raw.strip_prefix('#') {
            dec.parse::<u32>().ok().and_then(char::from_u32)
        } else {
            match raw {
                "amp" => Some('&'),
                "lt" => Some('<'),
                "gt" => Some('>'),
                "quot" => Some('"'),
                "apos" | "#39" => Some('\''),
                "nbsp" => Some('\u{a0}'),
                "mdash" => Some('\u{2014}'),
                "ndash" => Some('\u{2013}'),
                "hellip" => Some('\u{2026}'),
                "rsquo" => Some('\u{2019}'),
                "lsquo" => Some('\u{2018}'),
                "ldquo" => Some('\u{201c}'),
                "rdquo" => Some('\u{201d}'),
                _ => None,
            }
        };
        match decoded {
            Some(ch) => ch.to_string(),
            None => caps.get(0).unwrap().as_str().to_string(),
        }
    })
    .to_string()
}
