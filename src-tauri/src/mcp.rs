use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex},
    time::Duration,
};

static AUTH: LazyLock<Mutex<HashMap<String, (String, HeaderMap)>>> =
    LazyLock::new(Default::default);
fn endpoint(url: &str) -> Result<String, String> {
    let u = reqwest::Url::parse(url).map_err(|_| "MCP_URL")?;
    if !matches!(u.scheme(), "http" | "https")
        || !u.username().is_empty()
        || u.password().is_some()
        || u.fragment().is_some()
    {
        return Err("MCP_URL".into());
    }
    Ok(u.to_string())
}

#[tauri::command]
pub fn mcp_headers(
    window: tauri::WebviewWindow,
    server: String,
    url: String,
    headers: HashMap<String, String>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("MCP_WINDOW".into());
    }
    let mut store = AUTH.lock().map_err(|_| "MCP_LOCK")?;
    if headers.is_empty() {
        store.remove(&server);
        return Ok(());
    }
    let mut map = HeaderMap::new();
    for (name, value) in headers {
        let key = HeaderName::from_bytes(name.as_bytes()).map_err(|_| "MCP_HEADER")?;
        if matches!(
            key.as_str(),
            "host"
                | "connection"
                | "content-length"
                | "transfer-encoding"
                | "cookie"
                | "origin"
                | "content-type"
                | "accept"
        ) || key.as_str().starts_with("mcp-")
        {
            return Err("MCP_HEADER".into());
        }
        let mut v = HeaderValue::from_str(&value).map_err(|_| "MCP_HEADER")?;
        v.set_sensitive(true);
        map.insert(key, v);
    }
    store.insert(server, (endpoint(&url)?, map));
    Ok(())
}

#[tauri::command]
pub async fn mcp_rpc(
    window: tauri::WebviewWindow,
    server: String,
    url: String,
    headers: HashMap<String, String>,
    body: Value,
) -> Result<Value, String> {
    if !matches!(window.label(), "main" | "companion" | "calling") {
        return Err("MCP_WINDOW".into());
    }
    rpc(server, url, headers, body).await
}

async fn rpc(
    server: String,
    url: String,
    headers: HashMap<String, String>,
    body: Value,
) -> Result<Value, String> {
    let url = endpoint(&url)?;
    if !matches!(
        body["method"].as_str(),
        Some("initialize" | "notifications/initialized" | "tools/list" | "tools/call")
    ) {
        return Err("MCP_METHOD".into());
    }
    let auth = AUTH
        .lock()
        .map_err(|_| "MCP_LOCK")?
        .get(&server)
        .filter(|(u, _)| u == &url)
        .map(|(_, h)| h.clone())
        .unwrap_or_default();
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    if CLIENT.get().is_none() {
        let c = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(45))
            .build()
            .map_err(|_| "MCP_HTTP")?;
        let _ = CLIENT.set(c);
    }
    let mut req = CLIENT.get().ok_or("MCP_HTTP")?.post(url).headers(auth);
    for (k, v) in headers {
        if matches!(
            k.to_ascii_lowercase().as_str(),
            "accept" | "mcp-method" | "mcp-name" | "mcp-session-id" | "mcp-protocol-version"
        ) {
            req = req.header(k, v)
        }
    }
    let mut res = req.json(&body).send().await.map_err(|e| {
        if e.is_timeout() {
            "MCP_TIMEOUT"
        } else {
            "MCP_CONNECTION"
        }
    })?;
    if !res.status().is_success() {
        return Err(format!("MCP_HTTP_{}", res.status().as_u16()));
    }
    let sid = res
        .headers()
        .get("mcp-session-id")
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned);
    if body.get("id").is_none() {
        return Ok(Value::Null);
    }
    let sse = res
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .is_some_and(|s| s.starts_with("text/event-stream"));
    let mut bytes = Vec::new();
    let mut offset = 0;
    while let Some(chunk) = res.chunk().await.map_err(|_| "MCP_RESPONSE")? {
        if bytes.len() + chunk.len() > 4_194_304 {
            return Err("MCP_TOO_LARGE".into());
        }
        bytes.extend_from_slice(&chunk);
        if sse {
            while let Some(pos) = bytes[offset..]
                .windows(2)
                .position(|w| w == b"\n\n" || w == b"\n\r")
            {
                let end = offset + pos;
                let data = String::from_utf8_lossy(&bytes[offset..end])
                    .lines()
                    .filter_map(|s| s.strip_prefix("data:"))
                    .collect::<Vec<_>>()
                    .join("\n");
                offset = end + 2;
                if let Ok(v) = serde_json::from_str::<Value>(&data) {
                    if v["id"] == body["id"] {
                        return Ok(json!({"session":sid,"payload":v}));
                    }
                }
            }
        }
    }
    let payload: Value = serde_json::from_slice(&bytes).map_err(|_| "MCP_BAD_RESPONSE")?;
    Ok(json!({"session":sid,"payload":payload}))
}
