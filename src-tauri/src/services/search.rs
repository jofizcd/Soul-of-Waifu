use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use crate::services::app_logger::AppLogger;
use crate::services::storage::StorageService;
const STAGE_TIMEOUT: Duration = Duration::from_secs(8);
const TOTAL_BUDGET: Duration = Duration::from_secs(25);
const MIN_STAGE_TIME: Duration = Duration::from_millis(400);
const MAX_RESULTS: usize = 8;
const MAX_TITLE_CHARS: usize = 200;
const MAX_SNIPPET_CHARS: usize = 300;
const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SoulOfWaifu/3.0 (+local assistant)";
const PUBLIC_SEARXNG: &[&str] = &[
    "https://searx.be",
    "https://baresearch.org",
    "https://search.inetol.net",
    "https://search.projectsegfau.lt",
    "https://searxng.site",
    "https://priv.au",
];
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    pub snippet: String,
    pub source: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct WebSearchResult {
    pub query: String,
    pub answer: String,
    #[serde(rename = "abstractText")]
    pub abstract_text: String,
    #[serde(rename = "abstractUrl")]
    pub abstract_url: String,
    pub topics: Vec<String>,
    pub results: Vec<SearchResult>,
    pub provider: String,
    pub ok: bool,
    pub no_results: bool,
    pub errors: Vec<String>,
}
#[derive(Debug, Clone)]
pub struct SearchConfig {
    pub searxng_url: String,
    pub searxng_public: bool,
}
impl Default for SearchConfig {
    fn default() -> Self {
        Self { searxng_url: String::new(), searxng_public: true }
    }
}
impl SearchConfig {
    fn fail_closed() -> Self {
        Self { searxng_url: String::new(), searxng_public: false }
    }
    pub fn from_main_settings(ms: &serde_json::Map<String, serde_json::Value>) -> SearchConfig {
        let mut cfg = SearchConfig::default();
        let Some(serde_json::Value::Object(tools)) = ms.get("tool_calling") else {
            return cfg;
        };
        if let Some(url) = tools.get("searxng_url").and_then(|v| v.as_str()) {
            cfg.searxng_url = url.trim().to_string();
        }
        if let Some(flag) = tools.get("searxng_public") {
            cfg.searxng_public = matches!(flag, serde_json::Value::Bool(true));
        }
        cfg
    }
    pub fn from_settings() -> SearchConfig {
        match StorageService::get_settings() {
            Ok(s) => SearchConfig::from_main_settings(&s.main_settings),
            Err(e) => {
                AppLogger::warn(
                    "search",
                    &format!("settings unreadable, using fail-closed search config: {e}"),
                );
                SearchConfig::fail_closed()
            }
        }
    }
}
pub async fn run_search(query: &str) -> Result<WebSearchResult, String> {
    run_search_with(query, &SearchConfig::from_settings()).await
}
pub async fn run_search_with(
    query: &str,
    cfg: &SearchConfig,
) -> Result<WebSearchResult, String> {
    let q = query.trim();
    if q.is_empty() {
        return Err("WEB_SEARCH_EMPTY_QUERY".to_string());
    }
    AppLogger::info("search", &format!("web search started ({} chars).", q.chars().count()));
    let client = reqwest::Client::builder()
        .user_agent(UA)
        .build()
        .map_err(|e| format!("WEB_SEARCH_CLIENT: {e}"))?;
    let deadline = Instant::now() + TOTAL_BUDGET;
    let mut results: Vec<SearchResult> = Vec::new();
    let mut provider = String::new();
    let mut answer = String::new();
    let mut answer_url = String::new();
    let mut topics: Vec<String> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    let mut empty_stages: Vec<&str> = Vec::new();
    if !cfg.searxng_url.is_empty() && time_left(deadline) {
        match searx_base(&cfg.searxng_url) {
            Ok(base) => {
                match fetch_searxng(&client, &base, q, deadline).await {
                    Ok(found) if !found.is_empty() => {
                        results = found;
                        provider = "searxng_local".to_string();
                    }
                    Ok(_) => empty_stages.push("searxng_local"),
                    Err(e) => errors.push(format!("searxng_local: {e}")),
                }
            }
            Err(e) => errors.push(format!("searxng_local: {e}")),
        }
    }
    if results.is_empty() && time_left(deadline) {
        let html_url = ddg_url("html", q);
        let lite_url = ddg_url("lite", q);
        for (name, url) in [("duckduckgo_html", html_url), ("duckduckgo_lite", lite_url)] {
            match fetch_text(&client, &url, deadline).await {
                Ok(body) => {
                    let found = if name == "duckduckgo_html" {
                        parse_ddg_html(&body)
                    } else {
                        parse_ddg_lite(&body)
                    };
                    if found.is_empty() {
                        empty_stages.push(name);
                    } else {
                        results = found;
                        provider = name.to_string();
                        break;
                    }
                }
                Err(e) => errors.push(format!("{name}: {e}")),
            }
        }
    }
    if results.is_empty() && time_left(deadline) {
        match fetch_text(&client, &instant_answer_url(q), deadline).await {
            Ok(body) => match parse_instant_answer(&body) {
                Some((a, u, t)) if !a.is_empty() => {
                    answer = a;
                    answer_url = u;
                    topics = t;
                }
                _ => empty_stages.push("duckduckgo_instant_answer"),
            },
            Err(e) => errors.push(format!("duckduckgo_instant_answer: {e}")),
        }
    }
    if results.is_empty() && cfg.searxng_public && time_left(deadline) {
        for host in PUBLIC_SEARXNG {
            if !time_left(deadline) {
                errors.push("searxng_public: deadline".to_string());
                break;
            }
            match fetch_searxng(&client, host, q, deadline).await {
                Ok(found) if !found.is_empty() => {
                    results = found;
                    provider = "searxng_public".to_string();
                    break;
                }
                Ok(_) => empty_stages.push("searxng_public"),
                Err(e) => errors.push(format!("searxng_public: {e}")),
            }
        }
    }
    let results = trim_for_prompt(dedup_results(results));
    if provider.is_empty() && !answer.is_empty() {
        provider = "duckduckgo_instant_answer".to_string();
    }
    let found_something = !results.is_empty() || !answer.is_empty();
    if !found_something && !errors.is_empty() {
        return Err(format!("WEB_SEARCH_UNREACHABLE: {}", errors.join(" | ")));
    }
    AppLogger::info(
        "search",
        &format!(
            "web search done: {} results, provider '{}', {} stage errors.",
            results.len(),
            provider,
            errors.len()
        ),
    );
    Ok(WebSearchResult {
        query: q.to_string(),
        answer: answer.clone(),
        abstract_text: answer,
        abstract_url: answer_url,
        topics,
        results,
        provider,
        ok: found_something,
        no_results: !found_something,
        errors,
    })
}
fn time_left(deadline: Instant) -> bool {
    deadline.saturating_duration_since(Instant::now()) >= MIN_STAGE_TIME
}
async fn fetch_text(
    client: &reqwest::Client,
    url: &str,
    deadline: Instant,
) -> Result<String, String> {
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining < MIN_STAGE_TIME {
        return Err("deadline".to_string());
    }
    let resp = client
        .get(url)
        .timeout(remaining.min(STAGE_TIMEOUT))
        .send()
        .await
        .map_err(|e| format!("unreachable: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("http_{}", resp.status().as_u16()));
    }
    resp.text().await.map_err(|e| format!("bad_body: {e}"))
}
async fn fetch_searxng(
    client: &reqwest::Client,
    base: &str,
    query: &str,
    deadline: Instant,
) -> Result<Vec<SearchResult>, String> {
    if !time_left(deadline) {
        return Err("deadline".to_string());
    }
    let timeout = deadline.saturating_duration_since(Instant::now()).min(STAGE_TIMEOUT);
    let base = base.trim_end_matches('/');
    let json_url = format!("{base}/search?q={}&format=json", encode_query(query));
    if let Ok(resp) = client.get(&json_url).timeout(timeout).send().await {
        if resp.status().is_success() {
            let is_json = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(|v| v.contains("json"))
                .unwrap_or(false);
            if is_json {
                if let Ok(v) = resp.json::<serde_json::Value>().await {
                    let found = parse_searxng_json(&v);
                    if !found.is_empty() {
                        return Ok(found);
                    }
                }
            }
        }
    }
    let html_url = format!("{base}/search?q={}", encode_query(query));
    Ok(parse_searxng_html(&fetch_text(client, &html_url, deadline).await?))
}
pub fn encode_query(q: &str) -> String {
    let mut out = String::with_capacity(q.len() * 2);
    for b in q.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}
fn ddg_url(kind: &str, query: &str) -> String {
    if kind == "lite" {
        format!("https://lite.duckduckgo.com/lite/?q={}", encode_query(query))
    } else {
        format!("https://html.duckduckgo.com/html/?q={}", encode_query(query))
    }
}
fn instant_answer_url(query: &str) -> String {
    format!(
        "https://api.duckduckgo.com/?q={}&format=json&no_html=1&skip_disambig=1",
        encode_query(query)
    )
}
fn searx_base(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("SEARXNG_EMPTY_URL".to_string());
    }
    let url = reqwest::Url::parse(trimmed).map_err(|e| format!("SEARXNG_BAD_URL: {e}"))?;
    if url.scheme() != "http" && url.scheme() != "https" {
        return Err(format!("SEARXNG_BAD_URL: scheme {}", url.scheme()));
    }
    Ok(format!(
        "{}://{}{}",
        url.scheme(),
        url.authority(),
        url.path().trim_end_matches('/')
    ))
}
fn open_tags_with<'a>(html: &'a str, needle: &str) -> Vec<(usize, usize, &'a str)> {
    let mut out = Vec::new();
    let mut from = 0usize;
    while let Some(rel) = html[from..].find(needle) {
        let at = from + rel;
        let before = &html[..at];
        let mut open: Option<usize> = None;
        let mut search = at;
        while search > 0 {
            match before[..search].rfind("<a") {
                Some(p) => {
                    if !before[p..at].contains('>') {
                        open = Some(p);
                        break;
                    }
                    search = p;
                }
                None => break,
            }
        }
        match open {
            Some(open) => {
                let end = html[open..].find('>').map(|i| open + i + 1).unwrap_or(html.len());
                out.push((open, end, &html[open..end]));
                from = end.max(at + needle.len());
            }
            None => from = at + needle.len(),
        }
    }
    out
}
fn find_anchor(html: &str, from: usize) -> Option<usize> {
    let a = html[from..].find("<a ").map(|i| from + i);
    let b = html[from..].find("<a>").map(|i| from + i);
    match (a, b) {
        (Some(x), Some(y)) => Some(x.min(y)),
        (Some(x), None) => Some(x),
        (None, Some(y)) => Some(y),
        (None, None) => None,
    }
}
fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let pat = format!("{name}=\"");
    let i = tag.find(&pat)? + pat.len();
    let rest = &tag[i..];
    let j = rest.find('"')?;
    Some(&rest[..j])
}
fn text_of(fragment: &str) -> String {
    let mut out = String::with_capacity(fragment.len());
    let mut in_tag = false;
    for ch in fragment.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    decode_entities(&out)
}
fn until<'a>(html: &'a str, from: usize, needle: &str) -> &'a str {
    if from >= html.len() {
        return "";
    }
    match html[from..].find(needle) {
        Some(i) => &html[from..from + i + needle.len()],
        None => &html[from..],
    }
}
fn collect_class_texts(html: &str, class: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut from = 0usize;
    while let Some(rel) = html[from..].find("class=\"") {
        let at = from + rel;
        let val_start = at + 7;
        let Some(vend) = html[val_start..].find('"') else { break };
        let value = &html[val_start..val_start + vend];
        let has = value.split_whitespace().any(|t| t == class);
        from = val_start + vend + 1;
        if !has {
            continue;
        }
        let Some(tag_start) = html[..at].rfind('<') else { continue };
        let Some(tag_end_rel) = html[at..].find('>') else { continue };
        let tag_end = at + tag_end_rel + 1;
        let name: String = html[tag_start + 1..tag_end - 1]
            .chars()
            .take_while(|c| c.is_alphanumeric())
            .collect();
        if name.is_empty() {
            continue;
        }
        let close = format!("</{name}>");
        let text = match html[tag_end..].find(&close) {
            Some(i) => &html[tag_end..tag_end + i],
            None => "",
        };
        out.push(text_of(text).trim().to_string());
    }
    out
}
pub fn parse_ddg_html(html: &str) -> Vec<SearchResult> {
    let opens = open_tags_with(html, "result__a");
    let mut out = Vec::new();
    for (i, (_start, end, tag)) in opens.iter().enumerate() {
        let Some(href) = attr(tag, "href") else { continue };
        let url = normalize_outgoing_url(href);
        if url.is_empty() {
            continue;
        }
        let title = text_of(until(html, *end, "</a>")).trim().to_string();
        if title.is_empty() {
            continue;
        }
        let bound = opens.get(i + 1).map(|(s, _, _)| *s).unwrap_or(html.len());
        out.push(SearchResult {
            title,
            url,
            snippet: snippet_after(html, *end, bound),
            source: "duckduckgo".into(),
        });
    }
    out
}
fn snippet_after(html: &str, from: usize, bound: usize) -> String {
    let bound = bound.min(html.len());
    if from >= bound {
        return String::new();
    }
    let window = &html[from..bound];
    let Some(rel) = window.find("result__snippet") else {
        return String::new();
    };
    let class_at = from + rel;
    let tag_end = match html[class_at..bound].find('>') {
        Some(i) => class_at + i + 1,
        None => return String::new(),
    };
    let tail = &html[tag_end..bound];
    let end = ["</a>", "</span>", "</td>"]
        .iter()
        .filter_map(|n| tail.find(n))
        .min()
        .unwrap_or(tail.len());
    text_of(&tail[..end]).trim().to_string()
}
pub fn parse_ddg_lite(html: &str) -> Vec<SearchResult> {
    let mut out = Vec::new();
    let mut from = 0usize;
    while let Some(start) = find_anchor(html, from) {
        let end = html[start..].find('>').map(|i| start + i + 1).unwrap_or(html.len());
        let tag = &html[start..end];
        if let Some(href) = attr(tag, "href") {
            if href.contains("uddg=") {
                let title = text_of(until(html, end, "</a>")).trim().to_string();
                let url = normalize_outgoing_url(href);
                if !title.is_empty() && !url.is_empty() {
                    out.push(SearchResult {
                        title,
                        url,
                        snippet: String::new(),
                        source: "duckduckgo".into(),
                    });
                }
            }
        }
        from = end.max(start + 3);
    }
    let snippets = collect_class_texts(html, "result-snippet");
    for (i, item) in out.iter_mut().enumerate() {
        if let Some(s) = snippets.get(i) {
            item.snippet = s.clone();
        }
    }
    out
}
pub fn parse_searxng_html(html: &str) -> Vec<SearchResult> {
    let mut out = Vec::new();
    let mut from = 0usize;
    while let Some(rel) = html[from..].find("<article") {
        let start = from + rel;
        let end = match html[start..].find("</article>") {
            Some(i) => start + i + 10,
            None => html.len(),
        };
        let block = &html[start..end];
        from = end.max(start + 9);
        if let Some((title, url)) = first_http_anchor(block) {
            out.push(SearchResult {
                title,
                url,
                snippet: block_snippet(block),
                source: "searxng".into(),
            });
        }
    }
    out
}
fn first_http_anchor(block: &str) -> Option<(String, String)> {
    let mut from = 0usize;
    while let Some(start) = find_anchor(block, from) {
        let end = block[start..].find('>').map(|i| start + i + 1).unwrap_or(block.len());
        let href = attr(&block[start..end], "href").unwrap_or("");
        if href.starts_with("http") {
            let title = text_of(until(block, end, "</a>")).trim().to_string();
            if !title.is_empty() {
                return Some((title, href.to_string()));
            }
        }
        from = end.max(start + 3);
    }
    None
}
fn block_snippet(block: &str) -> String {
    for class in ["content", "result-content"] {
        let needle = format!("class=\"{class}\"");
        if let Some(rel) = block.find(&needle) {
            let tag_end = match block[rel..].find('>') {
                Some(i) => rel + i + 1,
                None => continue,
            };
            let tail = &block[tag_end..];
            let end = ["</p>", "</div>"]
                .iter()
                .filter_map(|n| tail.find(n))
                .min()
                .unwrap_or(tail.len().min(400));
            let text = text_of(&tail[..end]).trim().to_string();
            if !text.is_empty() {
                return text;
            }
        }
    }
    String::new()
}
pub fn parse_searxng_json(v: &serde_json::Value) -> Vec<SearchResult> {
    let Some(arr) = v.get("results").and_then(|r| r.as_array()) else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|item| {
            let url = item.get("url").and_then(|u| u.as_str())?.trim().to_string();
            if url.is_empty() {
                return None;
            }
            let low = url.to_ascii_lowercase();
            if !(low.starts_with("http://") || low.starts_with("https://")) {
                return None;
            }
            let title_raw = item.get("title").and_then(|t| t.as_str()).unwrap_or("").trim();
            let title = if title_raw.is_empty() { url.clone() } else { title_raw.to_string() };
            let snippet = item
                .get("content")
                .or_else(|| item.get("snippet"))
                .and_then(|t| t.as_str())
                .unwrap_or("")
                .to_string();
            Some(SearchResult { title, url, snippet, source: "searxng".into() })
        })
        .collect()
}
pub fn parse_instant_answer(body: &str) -> Option<(String, String, Vec<String>)> {
    let v: serde_json::Value = serde_json::from_str(body).ok()?;
    let answer = v
        .get("Answer")
        .and_then(|a| a.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| v.get("AbstractText").and_then(|a| a.as_str()))
        .unwrap_or("")
        .to_string();
    let url = v
        .get("AnswerURL")
        .and_then(|a| a.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| v.get("AbstractURL").and_then(|a| a.as_str()))
        .unwrap_or("")
        .to_string();
    let mut topics: Vec<String> = Vec::new();
    if let Some(list) = v.get("RelatedTopics").and_then(|t| t.as_array()) {
        for t in list.iter().take(6) {
            if let Some(text) = t.get("Text").and_then(|x| x.as_str()) {
                topics.push(text.to_string());
            } else if let Some(inner) = t.get("Topics").and_then(|x| x.as_array()) {
                for i in inner.iter().take(2) {
                    if let Some(text) = i.get("Text").and_then(|x| x.as_str()) {
                        topics.push(text.to_string());
                    }
                }
            }
        }
    }
    Some((answer, url, topics))
}
fn normalize_outgoing_url(href: &str) -> String {
    let raw = href.trim();
    if raw.is_empty() {
        return String::new();
    }
    let candidate =
        if raw.starts_with("//") { format!("https:{raw}") } else { raw.to_string() };
    let Ok(u) = reqwest::Url::parse(&candidate) else {
        return String::new();
    };
    let host = u.host_str().unwrap_or("").to_lowercase();
    let is_ddg_redirect =
        host.ends_with("duckduckgo.com") && (u.path() == "/l" || u.path().starts_with("/l/"));
    if !is_ddg_redirect {
        return candidate;
    }
    let Some(target) = u.query_pairs().find(|(k, _)| k == "uddg").map(|(_, v)| v.to_string())
    else {
        return candidate;
    };
    if target.starts_with("//") {
        format!("https:{target}")
    } else {
        target
    }
}
fn canonical_key(url: &str) -> String {
    let Ok(mut u) = reqwest::Url::parse(url) else {
        return url.trim().to_string();
    };
    u.set_fragment(None);
    let host = u.host_str().unwrap_or("").to_lowercase();
    let host = host.strip_prefix("www.").unwrap_or(&host);
    let path = u.path().trim_end_matches('/');
    let mut pairs: Vec<(String, String)> = u
        .query_pairs()
        .filter(|(k, _)| !is_tracking_param(k))
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect();
    pairs.sort();
    format!("{host}{path}?{pairs:?}")
}
fn is_tracking_param(key: &str) -> bool {
    let k = key.to_ascii_lowercase();
    k.starts_with("utm_")
        || matches!(
            k.as_str(),
            "gclid" | "fbclid" | "ref" | "ref_src" | "mc_cid" | "mc_eid" | "igshid"
        )
}
fn dedup_results(results: Vec<SearchResult>) -> Vec<SearchResult> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for r in results {
        if seen.insert(canonical_key(&r.url)) {
            out.push(r);
        }
        if out.len() >= MAX_RESULTS {
            break;
        }
    }
    out
}
fn trim_for_prompt(results: Vec<SearchResult>) -> Vec<SearchResult> {
    results
        .into_iter()
        .map(|mut r| {
            r.title = truncate_chars(&r.title, MAX_TITLE_CHARS);
            r.snippet = truncate_chars(&r.snippet, MAX_SNIPPET_CHARS);
            r
        })
        .collect()
}
fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max).collect();
    out.push('\u{2026}');
    out
}
fn decode_entities(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut i = 0usize;
    while let Some(rel) = s[i..].find('&') {
        let amp = i + rel;
        out.push_str(&s[i..amp]);
        let ent_start = amp + 1;
        match s[ent_start..].find(';') {
            Some(semi_rel) => {
                let ent = &s[ent_start..ent_start + semi_rel];
                match decode_one_entity(ent) {
                    Some(d) => {
                        out.push_str(&d);
                        i = ent_start + semi_rel + 1;
                    }
                    None => {
                        out.push('&');
                        i = ent_start;
                    }
                }
            }
            None => {
                out.push('&');
                i = ent_start;
            }
        }
    }
    out.push_str(&s[i..]);
    out
}
fn decode_one_entity(ent: &str) -> Option<String> {
    match ent {
        "amp" => return Some("&".into()),
        "lt" => return Some("<".into()),
        "gt" => return Some(">".into()),
        "quot" => return Some("\"".into()),
        "apos" | "#39" | "#x27" | "#X27" => return Some("'".into()),
        "nbsp" => return Some(" ".into()),
        "mdash" => return Some("\u{2014}".into()),
        "ndash" => return Some("\u{2013}".into()),
        "hellip" => return Some("\u{2026}".into()),
        "rsquo" | "#8217" | "#x2019" | "#X2019" => return Some("\u{2019}".into()),
        "lsquo" | "#8216" | "#x2018" | "#X2018" => return Some("\u{2018}".into()),
        "rdquo" | "#8221" | "#x201D" | "#X201D" => return Some("\u{201D}".into()),
        "ldquo" | "#8220" | "#x201C" | "#X201C" => return Some("\u{201C}".into()),
        "middot" | "#183" | "#xB7" | "#XB7" => return Some("\u{00B7}".into()),
        "laquo" | "#171" => return Some("\u{00AB}".into()),
        "raquo" | "#187" => return Some("\u{00BB}".into()),
        _ => {}
    }
    let code = if let Some(hex) = ent.strip_prefix("#x").or_else(|| ent.strip_prefix("#X")) {
        u32::from_str_radix(hex, 16).ok()?
    } else {
        ent.strip_prefix('#')?.parse::<u32>().ok()?
    };
    char::from_u32(code).map(|c| c.to_string())
}
