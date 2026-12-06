use std::net::SocketAddr;
use std::sync::{OnceLock, RwLock};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use serde::{Deserialize, Serialize};
use base64::Engine;
use sha1::{Digest, Sha1};
use std::path::PathBuf;
use crate::services::storage::StorageService;
use crate::services::path_resolver::PathResolver;
use crate::services::expressions::ExpressionsService;
use crate::services::app_logger::AppLogger;
use crate::models::{CharacterShard, SettingsData, ShardChatMessage, ShardChatSession, UserPersona};
const INDEX_HTML: &str = include_str!("../../web_client/index.html");
const STYLE_CSS: &str = include_str!("../../web_client/style.css");
const SCRIPT_JS: &str = include_str!("../../web_client/script.js");
const MANIFEST_JSON: &str = include_str!("../../web_client/manifest.webmanifest");
const SERVICE_WORKER_JS: &str = include_str!("../../web_client/sw.js");
const ICON_192_PNG: &[u8] = include_bytes!("../../web_client/icon-192.png");
const ICON_512_PNG: &[u8] = include_bytes!("../../web_client/icon-512.png");
const LOGOTYPE_PNG: &[u8] = include_bytes!("../../web_client/logotype.png");
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebServerStatus {
    pub is_running: bool,
    pub host: String,
    pub port: u16,
    pub token: String,
    pub local_ip: String,
    pub url: String,
    #[serde(default)]
    pub lan_ips: Vec<String>,
}
struct WebBridgeInternalState {
    is_running: bool,
    host: String,
    port: u16,
    token: String,
    active_character: Option<String>,
    active_chat_id: Option<String>,
    shutdown_sender: Option<tokio::sync::broadcast::Sender<()>>,
    app_handle: Option<tauri::AppHandle>,
}
fn get_bridge_state() -> &'static RwLock<WebBridgeInternalState> {
    static STATE: OnceLock<RwLock<WebBridgeInternalState>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(WebBridgeInternalState {
            is_running: false,
            host: "0.0.0.0".to_string(),
            port: 8000,
            token: "sow_token_live".to_string(),
            active_character: None,
            active_chat_id: None,
            shutdown_sender: None,
            app_handle: None,
        })
    })
}
pub struct WebBridgeService;
enum RequestRead {
    Request(Vec<u8>),
    BadRequest,
    PayloadTooLarge,
}
impl WebBridgeService {
    pub fn get_broadcast_tx() -> &'static tokio::sync::broadcast::Sender<String> {
        static BROADCAST_TX: OnceLock<tokio::sync::broadcast::Sender<String>> = OnceLock::new();
        BROADCAST_TX.get_or_init(|| {
            let (tx, _) = tokio::sync::broadcast::channel(256);
            tx
        })
    }
    pub fn broadcast_raw(json_str: &str) {
        let _ = Self::get_broadcast_tx().send(json_str.to_string());
    }
    pub fn broadcast_event(event_type: &str, mut data: serde_json::Value) {
        if event_type == "character_changed" {
            if let Some(c) = data.get("character").and_then(|v| v.as_str()) {
                if let Ok(mut st) = get_bridge_state().write() {
                    st.active_character = Some(c.to_string());
                }
            }
        } else if event_type == "chat_switched" {
            if let Some(c) = data.get("character").and_then(|v| v.as_str()) {
                if let Ok(mut st) = get_bridge_state().write() {
                    st.active_character = Some(c.to_string());
                }
            }
            if let Some(cid) = data.get("chat_id").and_then(|v| v.as_str()) {
                if let Ok(mut st) = get_bridge_state().write() {
                    st.active_chat_id = Some(cid.to_string());
                }
            }
        }
        if let Some(obj) = data.as_object_mut() {
            obj.insert("type".to_string(), serde_json::Value::String(event_type.to_string()));
            let s = serde_json::to_string(&data).unwrap_or_default();
            Self::broadcast_raw(&s);
        } else {
            let val = serde_json::json!({
                "type": event_type,
                "data": data
            });
            Self::broadcast_raw(&val.to_string());
        }
    }
    pub fn get_local_ip() -> String {
        Self::get_lan_ips().into_iter().next().unwrap_or_else(|| "127.0.0.1".to_string())
    }
    fn is_usable_lan_ip(ip: std::net::IpAddr) -> bool {
        match ip {
            std::net::IpAddr::V4(v4) => {
                let o = v4.octets();
                if v4.is_loopback() || v4.is_link_local() || o[0] == 0 {
                    return false;
                }
                (o[0] == 10)
                    || (o[0] == 172 && (16..=31).contains(&o[1]))
                    || (o[0] == 192 && o[1] == 168)
                    || (o[0] == 100 && (64..=127).contains(&o[1]))
            }
            _ => false,
        }
    }
    pub fn get_lan_ips() -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        let primary = (|| {
            let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
            socket.connect("8.8.8.8:80").ok()?;
            let ip = socket.local_addr().ok()?.ip();
            if Self::is_usable_lan_ip(ip) {
                Some(ip.to_string())
            } else {
                None
            }
        })();
        if let Some(p) = primary {
            out.push(p);
        }
        #[cfg(target_os = "windows")]
        {
            let parsed = (|| -> Option<Vec<String>> {
                #[cfg(target_os = "windows")]
                use std::os::windows::process::CommandExt;
                let mut cmd = std::process::Command::new("ipconfig");
                #[cfg(target_os = "windows")]
                cmd.creation_flags(0x08000000);
                let output = cmd.output().ok()?;
                let text = String::from_utf8_lossy(&output.stdout).to_string();
                let mut res: Vec<(String, String)> = Vec::new();
                let mut cur_adapter = String::new();
                for line in text.lines() {
                    let t = line.trim();
                    if t.is_empty() {
                        continue;
                    }
                    if t.ends_with(':') && t.to_lowercase().contains("adapter") {
                        cur_adapter = t.to_lowercase();
                        continue;
                    }
                    if t.to_lowercase().starts_with("ipv4") {
                        if let Some(val) = t.split(':').last() {
                            let ip = val.trim().to_string();
                            if !ip.is_empty() {
                                res.push((cur_adapter.clone(), ip));
                            }
                        }
                    }
                }
                Some(
                    res.into_iter()
                        .filter(|(adapter, _)| {
                            !["vmware", "virtualbox", "virtual", "hyper-v", "vpn", "tap-windows", "bluetooth", "loopback", "wintun", "tailscale", "zerotier", "wireguard"]
                                .iter()
                                .any(|k| adapter.contains(k))
                        })
                        .map(|(_, ip)| ip)
                        .collect(),
                )
            })();
            if let Some(ips) = parsed {
                for ip in ips {
                    if let Ok(addr) = ip.parse::<std::net::IpAddr>() {
                        if Self::is_usable_lan_ip(addr) {
                            let s = addr.to_string();
                            if !out.contains(&s) {
                                out.push(s);
                            }
                        }
                    }
                }
            }
        }
        if out.is_empty() {
            out.push("127.0.0.1".to_string());
        }
        out
    }
    pub fn timing_safe_compare(a: &str, b: &str) -> bool {
        if a.len() != b.len() {
            return false;
        }
        let mut diff = 0u8;
        for (x, y) in a.bytes().zip(b.bytes()) {
            diff |= x ^ y;
        }
        diff == 0
    }
    pub fn is_valid_host(host_header: &str) -> bool {
        let clean = if host_header.starts_with('[') {
            if let Some(end_bracket) = host_header.find(']') {
                &host_header[1..end_bracket]
            } else {
                host_header.trim()
            }
        } else {
            host_header.split(':').next().unwrap_or("").trim()
        };
        let clean_ip = clean.trim_matches(|c| c == '[' || c == ']');
        if clean.eq_ignore_ascii_case("localhost") || clean == "127.0.0.1" || clean_ip == "::1" {
            return true;
        }
        clean_ip.parse::<std::net::IpAddr>().is_ok()
    }
    fn resolve_persona<'a>(
        settings: &'a SettingsData,
        shard: Option<&CharacterShard>,
    ) -> Option<(String, &'a UserPersona)> {
        let personas = &settings.user_data.personas;
        if personas.is_empty() {
            return None;
        }
        let mut candidates: Vec<&str> = Vec::new();
        if let Some(sel) = shard.and_then(|s| s.selected_persona.as_deref()) {
            candidates.push(sel);
        }
        candidates.push(settings.user_data.default_persona.as_str());
        for raw in candidates {
            let key = raw.trim();
            if key.is_empty()
                || key.eq_ignore_ascii_case("default")
                || key.eq_ignore_ascii_case("none")
            {
                continue;
            }
            if let Some(persona) = personas.get(key) {
                return Some((key.to_string(), persona));
            }
            if let Some((found_key, persona)) = personas
                .iter()
                .find(|(_, p)| p.display_name() == key || p.name == key)
            {
                return Some((found_key.clone(), persona));
            }
        }
        personas.iter().next().map(|(k, p)| (k.clone(), p))
    }
    fn persona_display_name(key: &str, persona: &UserPersona) -> String {
        let name = persona.display_name();
        if name.is_empty() {
            key.to_string()
        } else {
            name.to_string()
        }
    }
    pub fn url_decode(s: &str) -> String {
        let mut result = Vec::new();
        let bytes = s.as_bytes();
        let mut i = 0;
        while i < bytes.len() {
            if bytes[i] == b'%' && i + 2 < bytes.len() {
                if let Ok(byte) = u8::from_str_radix(std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or(""), 16) {
                    result.push(byte);
                    i += 3;
                    continue;
                }
            } else if bytes[i] == b'+' {
                result.push(b' ');
                i += 1;
                continue;
            }
            result.push(bytes[i]);
            i += 1;
        }
        String::from_utf8_lossy(&result).to_string()
    }
    pub fn url_encode(s: &str) -> String {
        let mut result = String::new();
        for b in s.bytes() {
            if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b'~' {
                result.push(b as char);
            } else {
                result.push_str(&format!("%{:02X}", b));
            }
        }
        result
    }
    pub fn get_ui_wallpapers() -> (Option<PathBuf>, f64, Option<PathBuf>, f64) {
        if let Ok(settings) = StorageService::get_settings() {
            if let Some(ui_state) = settings.main_settings.get("ui_state").or_else(|| settings.extra.get("ui_state")) {
                let chat_wp = ui_state.get("chatWallpaper").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                let chat_op = ui_state.get("chatWallpaperOpacity").and_then(|v| v.as_f64()).unwrap_or(35.0) / 100.0;
                let stage_bg = ui_state.get("stageBackground").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                let stage_op = ui_state.get("stageBackgroundOpacity").and_then(|v| v.as_f64()).unwrap_or(40.0) / 100.0;
                let resolve_wp = |p: &str| -> Option<PathBuf> {
                    if p.is_empty() { return None; }
                    let pb = PathBuf::from(p);
                    if pb.is_file() { return Some(pb); }
                    let resolved = PathResolver::resolve(p);
                    if resolved.is_file() { return Some(resolved); }
                    let asset_p = PathResolver::resolve(&format!("assets/backgrounds/{}", p));
                    if asset_p.is_file() { return Some(asset_p); }
                    None
                };
                return (resolve_wp(&chat_wp), chat_op, resolve_wp(&stage_bg), stage_op);
            }
        }
        (None, 0.35, None, 0.40)
    }
    pub fn image_content_type(path: &std::path::Path) -> &'static str {
        match path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase().as_str() {
            "webp" => "image/webp",
            "jpg" | "jpeg" => "image/jpeg",
            "gif" => "image/gif",
            "svg" => "image/svg+xml",
            _ => "image/png",
        }
    }
    pub fn resolve_chat_for(char_name: &str, requested: Option<&str>) -> String {
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            if let Some(cid) = requested {
                if !cid.is_empty() && shard.chats.contains_key(cid) {
                    return cid.to_string();
                }
            }
            if !shard.current_chat.is_empty() {
                return shard.current_chat.clone();
            }
        }
        requested.unwrap_or("default").to_string()
    }
    pub fn compute_ws_accept(sec_key: &str) -> String {
        let mut hasher = Sha1::new();
        hasher.update(format!("{}258EAFA5-E914-47DA-95CA-C5AB0DC85B11", sec_key.trim()).as_bytes());
        let accept_hash = hasher.finalize();
        base64::engine::general_purpose::STANDARD.encode(accept_hash)
    }
    pub async fn generate_character_response(char_name: &str, _chat_id: Option<&str>, user_text: &str) -> String {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .build();
        if let Ok(http_client) = client {
            let mut prompt_messages = Vec::new();
            if let Ok(shard) = StorageService::get_character_shard(char_name) {
                let system_prompt = format!(
                    "You are {}.\n{}\n{}\nStay in character at all times. Respond naturally in Russian or the user's language.",
                    char_name,
                    shard.character_description,
                    shard.character_personality
                );
                prompt_messages.push(serde_json::json!({ "role": "system", "content": system_prompt }));
            }
            prompt_messages.push(serde_json::json!({ "role": "user", "content": user_text }));
            let payload = serde_json::json!({
                "messages": prompt_messages,
                "temperature": 0.7,
                "max_tokens": 512,
                "stream": false
            });
            for port in [8080u16, 11434u16] {
                let url = format!("http://127.0.0.1:{}/v1/chat/completions", port);
                if let Ok(resp) = http_client.post(&url).json(&payload).send().await {
                    if resp.status().is_success() {
                        if let Ok(res_json) = resp.json::<serde_json::Value>().await {
                            if let Some(content) = res_json["choices"][0]["message"]["content"].as_str() {
                                let trimmed = content.trim();
                                if !trimmed.is_empty() {
                                    return trimmed.to_string();
                                }
                            }
                        }
                    }
                }
            }
        }
        if let Ok(shard) = StorageService::get_character_shard(char_name) {
            let lower = user_text.to_lowercase();
            if (lower.contains("привет") || lower.contains("здравствуй") || lower.contains("hello")) && !shard.first_message.is_empty() {
                return shard.first_message;
            }
            let speech_sample = shard.example_messages.as_deref()
                .and_then(|ex| ex.lines().find(|l| l.contains("{{char}}:")))
                .map(|l| l.replace("{{char}}:", "").trim().to_string())
                .unwrap_or_default();
            if !speech_sample.is_empty() {
                format!("*{} задумчиво смотрит на тебя.*\n\n«{}»", char_name, speech_sample)
            } else {
                format!("*{} мягко улыбается и делает шаг ближе.*\n\n«Я слышу тебя: \"{}\". Рада нашему разговору.»", char_name, user_text)
            }
        } else {
            format!("*{} кивает.*\n\n«Я услышала тебя: \"{}\".»", char_name, user_text)
        }
    }
    async fn headless_regenerate(char_name: &str, chat_id: Option<&str>, msg_id: &str) {
        if char_name.is_empty() || msg_id.is_empty() {
            return;
        }
        let cid = Self::resolve_chat_for(char_name, chat_id);
        let shard = match StorageService::get_character_shard(char_name) {
            Ok(s) => s,
            Err(_) => return,
        };
        let session = match shard.chats.get(&cid) {
            Some(s) => s,
            None => return,
        };
        let mut prompt_user = String::new();
        let mut sorted_msgs: Vec<&crate::models::ShardChatMessage> = session.chat_content.values().collect();
        sorted_msgs.sort_by_key(|m| m.sequence_number);
        for (i, m) in sorted_msgs.iter().enumerate() {
            if m.message_id == msg_id {
                for prev in sorted_msgs[..i].iter().rev() {
                    if prev.is_user {
                        prompt_user = prev.variants.iter()
                            .find(|v| v.variant_id == prev.current_variant_id)
                            .map(|v| v.text.clone())
                            .unwrap_or_else(|| prev.variants.first().map(|v| v.text.clone()).unwrap_or_default());
                        break;
                    }
                }
                break;
            }
        }
        if prompt_user.is_empty() {
            if let Some(last_turn) = session.chat_history.last() {
                prompt_user = last_turn.user.clone();
            }
        }
        if prompt_user.is_empty() {
            return;
        }
        Self::broadcast_event("regenerate_start", serde_json::json!({
            "character": char_name,
            "id": msg_id
        }));
        let reply = Self::generate_character_response(char_name, Some(&cid), &prompt_user).await;
        let reply_emotion = ExpressionsService::detect_emotion(&reply);
        for chunk in reply.chars().collect::<Vec<char>>().chunks(4) {
            let chunk_str: String = chunk.iter().collect();
            Self::broadcast_event("regenerate_chunk", serde_json::json!({
                "character": char_name,
                "id": msg_id,
                "text": chunk_str
            }));
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
        }
        let _ = StorageService::edit_chat_message(char_name, Some(&cid), msg_id, &reply);
        if let Ok(mut shard2) = StorageService::get_character_shard(char_name) {
            if let Some(sess) = shard2.chats.get_mut(&cid) {
                if let Some(m) = sess.chat_content.get_mut(msg_id) {
                    m.emotion = Some(reply_emotion.clone());
                }
                sess.current_emotion = reply_emotion.clone();
            }
            let _ = StorageService::save_character_shard(char_name, shard2);
        }
        Self::broadcast_event("regenerate_end", serde_json::json!({
            "character": char_name,
            "id": msg_id,
            "text": reply,
            "emotion": reply_emotion
        }));
        Self::broadcast_event("emotion_changed", serde_json::json!({
            "character": char_name,
            "message_id": msg_id,
            "emotion": reply_emotion
        }));
    }
    async fn read_ws_frame<S: AsyncReadExt + Unpin>(socket: &mut S) -> Result<Option<(u8, Vec<u8>)>, String> {
        let mut header = [0u8; 2];
        match socket.read_exact(&mut header).await {
            Ok(_) => {}
            Err(_) => return Ok(None),
        }
        let opcode = header[0] & 0x0F;
        let is_masked = (header[1] & 0x80) != 0;
        let mut payload_len = (header[1] & 0x7F) as u64;
        if payload_len == 126 {
            let mut len_bytes = [0u8; 2];
            socket.read_exact(&mut len_bytes).await.map_err(|e| e.to_string())?;
            payload_len = u16::from_be_bytes(len_bytes) as u64;
        } else if payload_len == 127 {
            let mut len_bytes = [0u8; 8];
            socket.read_exact(&mut len_bytes).await.map_err(|e| e.to_string())?;
            payload_len = u64::from_be_bytes(len_bytes);
        }
        if payload_len > 16 * 1024 * 1024 {
            return Err("WebSocket frame payload too large".to_string());
        }
        let mask_key = if is_masked {
            let mut mask = [0u8; 4];
            socket.read_exact(&mut mask).await.map_err(|e| e.to_string())?;
            Some(mask)
        } else {
            None
        };
        let mut payload = vec![0u8; payload_len as usize];
        socket.read_exact(&mut payload).await.map_err(|e| e.to_string())?;
        if let Some(mask) = mask_key {
            for (i, byte) in payload.iter_mut().enumerate() {
                *byte ^= mask[i % 4];
            }
        }
        Ok(Some((opcode, payload)))
    }
    async fn write_ws_frame<S: AsyncWriteExt + Unpin>(socket: &mut S, opcode: u8, payload: &[u8]) -> Result<(), String> {
        let mut header = Vec::with_capacity(10);
        header.push(0x80 | (opcode & 0x0F));
        let len = payload.len();
        if len < 126 {
            header.push(len as u8);
        } else if len <= 0xFFFF {
            header.push(126);
            header.extend_from_slice(&(len as u16).to_be_bytes());
        } else {
            header.push(127);
            header.extend_from_slice(&(len as u64).to_be_bytes());
        }
        socket.write_all(&header).await.map_err(|e| e.to_string())?;
        socket.write_all(payload).await.map_err(|e| e.to_string())?;
        socket.flush().await.map_err(|e| e.to_string())?;
        Ok(())
    }
    async fn handle_ws_session<S: AsyncReadExt + AsyncWriteExt + Unpin>(mut socket: S) {
        let mut ping_interval = tokio::time::interval(std::time::Duration::from_secs(15));
        ping_interval.tick().await;
        let mut bcast_rx = Self::get_broadcast_tx().subscribe();
        loop {
            tokio::select! {
                _ = ping_interval.tick() => {
                    if Self::write_ws_frame(&mut socket, 9, b"ping").await.is_err() {
                        break;
                    }
                }
                bcast_res = bcast_rx.recv() => {
                    if let Ok(msg_str) = bcast_res {
                        if Self::write_ws_frame(&mut socket, 1, msg_str.as_bytes()).await.is_err() {
                            break;
                        }
                    }
                }
                frame_res = Self::read_ws_frame(&mut socket) => {
                    match frame_res {
                        Ok(Some((opcode, payload))) => {
                            match opcode {
                                9 => {
                                    if Self::write_ws_frame(&mut socket, 10, &payload).await.is_err() {
                                        break;
                                    }
                                }
                                10 => {}
                                8 => {
                                    let _ = Self::write_ws_frame(&mut socket, 8, &[]).await;
                                    break;
                                }
                                1 => {
                                    if let Ok(text) = String::from_utf8(payload) {
                                        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) {
                                            if val["type"] == "user_input" {
                                                let char_name = val["character"].as_str().unwrap_or("").to_string();
                                                let user_text = val["text"].as_str().unwrap_or("").to_string();
                                                let req_cid = val["chat_id"].as_str().map(|s| s.to_string());
                                                if !char_name.is_empty() && !user_text.is_empty() {
                                                    let resolved_cid = Self::resolve_chat_for(&char_name, req_cid.as_deref());
                                                    let app_opt = {
                                                        let st = get_bridge_state().read().unwrap();
                                                        st.app_handle.clone()
                                                    };
                                                    if let Some(ref app) = app_opt {
                                                        use tauri::Emitter;
                                                        let _ = app.emit("web_bridge:user_input", serde_json::json!({
                                                            "character": char_name,
                                                            "chat_id": resolved_cid,
                                                            "text": user_text
                                                        }));
                                                    } else {
                                                        let _ = StorageService::append_chat_message(
                                                            &char_name,
                                                            Some(&resolved_cid),
                                                            "User".to_string(),
                                                            true,
                                                            user_text.clone(),
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                        );
                                                        let _ = Self::write_ws_frame(
                                                            &mut socket,
                                                            1,
                                                            serde_json::json!({ "type": "message_start", "character": char_name }).to_string().as_bytes(),
                                                        ).await;
                                                        let reply = Self::generate_character_response(&char_name, Some(&resolved_cid), &user_text).await;
                                                        let reply_emotion = ExpressionsService::detect_emotion(&reply);
                                                        for chunk in reply.chars().collect::<Vec<char>>().chunks(4) {
                                                            let chunk_str: String = chunk.iter().collect();
                                                            let _ = Self::write_ws_frame(
                                                                &mut socket,
                                                                1,
                                                                serde_json::json!({ "type": "chunk", "text": chunk_str }).to_string().as_bytes(),
                                                            ).await;
                                                            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
                                                        }
                                                        let _ = Self::write_ws_frame(
                                                            &mut socket,
                                                            1,
                                                            serde_json::json!({ "type": "message_end", "character": char_name, "emotion": reply_emotion }).to_string().as_bytes(),
                                                        ).await;
                                                        let _ = StorageService::append_chat_message(
                                                            &char_name,
                                                            Some(&resolved_cid),
                                                            char_name.clone(),
                                                            false,
                                                            reply,
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                            None,
                                                        );
                                                    }
                                                }
                                            } else if val["type"] == "regenerate" {
                                                let char_name = val["character"].as_str().unwrap_or("").to_string();
                                                let msg_id = val["id"].as_str().unwrap_or("").to_string();
                                                let req_cid = val["chat_id"].as_str().map(|s| s.to_string());
                                                if !msg_id.is_empty() {
                                                    let app_opt = {
                                                        let st = get_bridge_state().read().unwrap();
                                                        st.app_handle.clone()
                                                    };
                                                    let resolved_cid = if char_name.is_empty() {
                                                        req_cid.clone().unwrap_or_default()
                                                    } else {
                                                        Self::resolve_chat_for(&char_name, req_cid.as_deref())
                                                    };
                                                    if let Some(ref app) = app_opt {
                                                        use tauri::Emitter;
                                                        let _ = app.emit("web_bridge:regenerate", serde_json::json!({
                                                            "character": char_name,
                                                            "message_id": msg_id,
                                                            "chat_id": resolved_cid
                                                        }));
                                                    } else if !char_name.is_empty() {
                                                        let char_clone = char_name.clone();
                                                        let msg_id_clone = msg_id.clone();
                                                        if let Ok(handle) = tokio::runtime::Handle::try_current() {
                                                            handle.spawn(async move {
                                                                Self::headless_regenerate(&char_clone, Some(&resolved_cid), &msg_id_clone).await;
                                                            });
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                _ => {}
                            }
                        }
                        Ok(None) => break,
                        Err(_) => break,
                    }
                }
            }
        }
    }
    pub async fn toggle_server(app: Option<tauri::AppHandle>, enabled: bool, port: Option<u16>) -> Result<WebServerStatus, String> {
        let selected_port = port.unwrap_or(8000);
        let already_running = {
            let st = get_bridge_state().read().map_err(|e| e.to_string())?;
            st.is_running
        };
        if enabled && !already_running {
            let addr = SocketAddr::from(([0, 0, 0, 0], selected_port));
            let listener = TcpListener::bind(addr).await.map_err(|e| {
                format!(
                    "Cannot bind port {}: {}. Close the process using it or pick another port.",
                    selected_port, e
                )
            })?;
            let token = Self::load_or_create_token();
            let (tx, mut rx) = tokio::sync::broadcast::channel(1);
            {
                let mut st = get_bridge_state().write().map_err(|e| e.to_string())?;
                st.is_running = true;
                st.app_handle = app;
                st.port = selected_port;
                st.host = "0.0.0.0".to_string();
                st.token = token;
                st.shutdown_sender = Some(tx);
            }
            tokio::spawn(async move {
                loop {
                    tokio::select! {
                        _ = rx.recv() => {
                            break;
                        }
                        accept_res = listener.accept() => {
                            let Ok((socket, _)) = accept_res else { continue };
                            tokio::spawn(async move {
                                let expected = Self::current_token();
                                WebBridgeService::serve_connection(socket, &expected).await;
                            });
                        }
                    }
                }
            });
        } else if !enabled && already_running {
            let mut st = get_bridge_state().write().map_err(|e| e.to_string())?;
            if let Some(tx) = st.shutdown_sender.take() {
                let _ = tx.send(());
            }
            st.is_running = false;
        }
        let st = get_bridge_state().read().map_err(|e| e.to_string())?;
        let lan_ips = Self::get_lan_ips();
        let local_ip = lan_ips.first().cloned().unwrap_or_else(|| "127.0.0.1".to_string());
        let port_num = st.port;
        let token_val = st.token.clone();
        let url = format!("http://{}:{}/?token={}", local_ip, port_num, token_val);
        Ok(WebServerStatus {
            is_running: st.is_running,
            host: st.host.clone(),
            port: port_num,
            token: token_val,
            local_ip,
            url,
            lan_ips,
        })
    }
    pub fn get_status() -> Result<WebServerStatus, String> {
        let persisted = Self::load_or_create_token();
        let mut st = get_bridge_state().write().map_err(|e| e.to_string())?;
        st.token = persisted.clone();
        let lan_ips = Self::get_lan_ips();
        let local_ip = lan_ips.first().cloned().unwrap_or_else(|| "127.0.0.1".to_string());
        let port_num = st.port;
        let url = format!("http://{}:{}/?token={}", local_ip, port_num, persisted);
        Ok(WebServerStatus {
            is_running: st.is_running,
            host: st.host.clone(),
            port: port_num,
            token: persisted,
            local_ip,
            url,
            lan_ips,
        })
    }
    const TOKEN_FILE_REL: &'static str = "app/configuration/web_bridge.json";
    fn is_valid_token(tok: &str) -> bool {
        let t = tok.trim();
        (8..=128).contains(&t.len())
            && t.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    }
    fn generate_token() -> String {
        let hex = uuid::Uuid::new_v4().to_string().replace('-', "");
        format!("sow_live_{}", &hex[..24.min(hex.len())])
    }
    fn load_or_create_token() -> String {
        let path = PathResolver::resolve_write(Self::TOKEN_FILE_REL);
        if let Ok(content) = std::fs::read_to_string(&path) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                if let Some(tok) = val.get("token").and_then(|v| v.as_str()) {
                    if Self::is_valid_token(tok) {
                        return tok.trim().to_string();
                    }
                }
            }
        }
        let token = Self::generate_token();
        let _ = StorageService::atomic_write_json(&path, &serde_json::json!({ "token": token }));
        token
    }
    fn current_token() -> String {
        get_bridge_state().read().map(|st| st.token.clone()).unwrap_or_default()
    }
    pub fn regenerate_token() -> Result<WebServerStatus, String> {
        let token = Self::generate_token();
        let path = PathResolver::resolve_write(Self::TOKEN_FILE_REL);
        StorageService::atomic_write_json(&path, &serde_json::json!({ "token": token }))?;
        {
            let mut st = get_bridge_state().write().map_err(|e| e.to_string())?;
            st.token = token;
        }
        Self::get_status()
    }
    const MAX_BODY_BYTES: usize = 8 * 1024 * 1024;
    const MAX_HEADER_BYTES: usize = 64 * 1024;
    fn http_response(status: &str, content_type: &str, body: &[u8]) -> Vec<u8> {
        let header = format!(
            "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
            status,
            content_type,
            body.len()
        );
        let mut res = header.into_bytes();
        res.extend_from_slice(body);
        res
    }
    async fn read_http_request(socket: &mut tokio::net::TcpStream) -> RequestRead {
        let mut head: Vec<u8> = Vec::with_capacity(8192);
        let mut byte = [0u8; 1];
        let head_result = loop {
            if head.len() >= Self::MAX_HEADER_BYTES {
                break Err("header too large");
            }
            match socket.read(&mut byte).await {
                Ok(0) => break Err("eof"),
                Ok(_) => {
                    head.push(byte[0]);
                    if head.len() >= 4 && &head[head.len() - 4..] == b"\r\n\r\n" {
                        break Ok(());
                    }
                    if head.len() >= 2 && &head[head.len() - 2..] == b"\n\n" {
                        break Ok(());
                    }
                }
                Err(_) => break Err("read error"),
            }
        };
        if head_result.is_err() {
            return RequestRead::BadRequest;
        }
        let head_str = String::from_utf8_lossy(&head).to_string();
        let mut content_length = 0usize;
        for line in head_str.lines().skip(1) {
            if let Some((name, val)) = line.split_once(':') {
                if name.trim().eq_ignore_ascii_case("content-length") {
                    content_length = val.trim().parse().unwrap_or(0);
                    break;
                }
            }
        }
        if content_length > Self::MAX_BODY_BYTES {
            return RequestRead::PayloadTooLarge;
        }
        let mut request = head;
        if content_length > 0 {
            let mut body = vec![0u8; content_length];
            let mut filled = 0usize;
            while filled < content_length {
                match socket.read(&mut body[filled..]).await {
                    Ok(0) => break,
                    Ok(n) => filled += n,
                    Err(_) => break,
                }
            }
            body.truncate(filled);
            request.extend_from_slice(&body);
        }
        RequestRead::Request(request)
    }
    async fn serve_connection(mut socket: tokio::net::TcpStream, expected_token: &str) {
        let _ = socket.set_nodelay(true);
        let request = match tokio::time::timeout(
            std::time::Duration::from_secs(15),
            Self::read_http_request(&mut socket),
        )
        .await
        {
            Ok(RequestRead::Request(request)) => request,
            Ok(RequestRead::PayloadTooLarge) => {
                let body = b"{\"error\":\"Payload Too Large\"}";
                let _ = socket
                    .write_all(
                        format!(
                            "HTTP/1.1 413 Payload Too Large\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            body.len()
                        )
                        .as_bytes(),
                    )
                    .await;
                let _ = socket.write_all(body).await;
                return;
            }
            Ok(RequestRead::BadRequest) => {
                let _ = socket.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").await;
                return;
            }
            Err(_) => {
                AppLogger::warn("web_bridge", "request read timed out (slowloris guard)");
                let _ = socket.write_all(b"HTTP/1.1 408 Request Timeout\r\nConnection: close\r\n\r\n").await;
                return;
            }
        };
        let req_str = String::from_utf8_lossy(&request);
        let is_ws_upgrade = req_str.lines().any(|l| {
            let lower = l.to_lowercase();
            lower.starts_with("upgrade:") && lower.contains("websocket")
        }) || req_str.starts_with("GET /ws");
        if !is_ws_upgrade {
            let response = Self::handle_raw_http(&request, expected_token);
            let _ = socket.write_all(&response).await;
            let _ = socket.flush().await;
            return;
        }
        let mut host = "";
        let mut origin = "";
        let mut token_hdr = "";
        let mut cookie_hdr = "";
        let mut sec_key = "";
        let full_path = req_str.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("/");
        let query_str = full_path.split_once('?').map(|(_, q)| q);
        for line in req_str.lines().skip(1) {
            if let Some((name, val)) = line.split_once(':') {
                let name_lower = name.trim().to_lowercase();
                let val = val.trim();
                match name_lower.as_str() {
                    "host" => host = val,
                    "origin" => origin = val,
                    "x-sow-token" => token_hdr = val,
                    "cookie" => cookie_hdr = val,
                    "sec-websocket-key" => sec_key = val,
                    _ => {}
                }
            }
        }
        if !host.is_empty() && !Self::is_valid_host(host) {
            let _ = socket.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").await;
            return;
        }
        if !origin.is_empty() {
            let origin_host = origin
                .split_once("://")
                .map(|(_, rest)| rest)
                .unwrap_or("")
                .split('/')
                .next()
                .unwrap_or("");
            let same_host = !origin_host.is_empty()
                && !host.is_empty()
                && origin_host.eq_ignore_ascii_case(host);
            if origin == "null" || !same_host {
                let _ = socket.write_all(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n").await;
                return;
            }
        }
        let mut auth = Self::timing_safe_compare(token_hdr, expected_token);
        if !auth {
            if let Some(query) = query_str {
                for pair in query.split('&') {
                    if let Some(val) = pair.strip_prefix("token=") {
                        if Self::timing_safe_compare(val, expected_token) {
                            auth = true;
                            break;
                        }
                    }
                }
            }
        }
        if !auth && !cookie_hdr.is_empty() {
            for item in cookie_hdr.split(';') {
                let item = item.trim();
                if let Some(val) = item.strip_prefix("sow_token=").or_else(|| item.strip_prefix("token=")) {
                    if Self::timing_safe_compare(val, expected_token) {
                        auth = true;
                        break;
                    }
                }
            }
        }
        if !auth {
            let _ = socket.write_all(b"HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n").await;
            return;
        }
        if sec_key.is_empty() {
            let _ = socket.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").await;
            return;
        }
        let accept_key = Self::compute_ws_accept(sec_key);
        let handshake = format!(
            "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {}\r\n\r\n",
            accept_key
        );
        if socket.write_all(handshake.as_bytes()).await.is_ok() && socket.flush().await.is_ok() {
            Self::handle_ws_session(socket).await;
        }
    }
    pub fn handle_raw_http(request_bytes: &[u8], expected_token: &str) -> Vec<u8> {
        let request_str = String::from_utf8_lossy(request_bytes);
        let lines: Vec<&str> = request_str.lines().collect();
        if lines.is_empty() {
            return b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n".to_vec();
        }
        let first_line = lines[0];
        let mut parts = first_line.split_whitespace();
        let method = parts.next().unwrap_or("GET");
        let full_path = parts.next().unwrap_or("/");
        let (raw_path, query_str) = match full_path.split_once('?') {
            Some((p, q)) => (p, Some(q)),
            None => (full_path, None),
        };
        let mut host = "";
        let mut token_hdr = "";
        let mut cookie_hdr = "";
        for line in &lines[1..] {
            if let Some((name, val)) = line.split_once(':') {
                let name_lower = name.trim().to_lowercase();
                let val = val.trim();
                match name_lower.as_str() {
                    "host" => host = val,
                    "x-sow-token" => token_hdr = val,
                    "cookie" => cookie_hdr = val,
                    _ => {}
                }
            }
        }
        if !host.is_empty() && !Self::is_valid_host(host) {
            let body = b"Forbidden: Invalid Host Header";
            return format!(
                "HTTP/1.1 400 Bad Request\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            ).into_bytes().into_iter().chain(body.iter().copied()).collect();
        }
        let mut is_authenticated = Self::timing_safe_compare(token_hdr, expected_token);
        if !is_authenticated {
            if let Some(query) = query_str {
                for pair in query.split('&') {
                    if let Some(val) = pair.strip_prefix("token=") {
                        if Self::timing_safe_compare(val, expected_token) {
                            is_authenticated = true;
                            break;
                        }
                    }
                }
            }
        }
        if !is_authenticated && !cookie_hdr.is_empty() {
            for item in cookie_hdr.split(';') {
                let item = item.trim();
                if let Some(val) = item.strip_prefix("sow_token=").or_else(|| item.strip_prefix("token=")) {
                    if Self::timing_safe_compare(val, expected_token) {
                        is_authenticated = true;
                        break;
                    }
                }
            }
        }
        let body_str = if let Some((_, body_part)) = request_str.split_once("\r\n\r\n") {
            body_part.trim()
        } else if let Some((_, body_part)) = request_str.split_once("\n\n") {
            body_part.trim()
        } else {
            ""
        };
        let cookie_header = if is_authenticated {
            format!("Set-Cookie: sow_token={}; Path=/; SameSite=Lax\r\n", expected_token)
        } else {
            String::new()
        };
        let make_response = |content_type: &str, body: &[u8]| -> Vec<u8> {
            let header = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\n{}Connection: close\r\n\r\n",
                content_type,
                body.len(),
                cookie_header
            );
            let mut res = header.into_bytes();
            res.extend_from_slice(body);
            res
        };
        match raw_path {
            "/" | "/index.html" => {
                return make_response("text/html; charset=utf-8", INDEX_HTML.as_bytes());
            }
            "/static/style.css" | "/style.css" => {
                return make_response("text/css; charset=utf-8", STYLE_CSS.as_bytes());
            }
            "/static/script.js" | "/script.js" => {
                return make_response("application/javascript; charset=utf-8", SCRIPT_JS.as_bytes());
            }
            "/static/manifest.webmanifest" | "/manifest.webmanifest" => {
                return make_response("application/manifest+json; charset=utf-8", MANIFEST_JSON.as_bytes());
            }
            "/static/sw.js" | "/sw.js" => {
                return make_response("application/javascript; charset=utf-8", SERVICE_WORKER_JS.as_bytes());
            }
            "/static/icon-192.png" | "/icon-192.png" => {
                return make_response("image/png", ICON_192_PNG);
            }
            "/static/icon-512.png" | "/icon-512.png" => {
                return make_response("image/png", ICON_512_PNG);
            }
            "/static/logotype.png" | "/logotype.png" | "/favicon.ico" => {
                return make_response("image/png", LOGOTYPE_PNG);
            }
            _ => {}
        }
        if raw_path.ends_with(".sowexp.json") {
            let file_name = raw_path.rsplit('/').next().unwrap_or("");
            let candidates = [
                PathResolver::resolve(&format!("public/vendor/sowlive/{}", file_name)),
            ];
            for cand in candidates {
                if cand.is_file() {
                    if let Ok(bytes) = std::fs::read(&cand) {
                        return make_response("application/json", &bytes);
                    }
                }
            }
            let empty_exp = b"{\"Type\":\"SoWLive Expression\",\"FadeInTime\":0.5,\"FadeOutTime\":0.5,\"Parameters\":[]}";
            return make_response("application/json", empty_exp);
        }
        if (raw_path.starts_with("/vrm/expressions/") || raw_path.contains("expressions/")) && raw_path.ends_with(".fbx") {
            let file_name = raw_path.rsplit('/').next().unwrap_or("");
            let candidates = [
                PathResolver::resolve(&format!("public/vendor/vrm/expressions/{}", file_name)),
                PathResolver::resolve(&format!("assets/emotions/vrm/expressions/{}", file_name)),
            ];
            for cand in candidates {
                if cand.is_file() {
                    if let Ok(bytes) = std::fs::read(&cand) {
                        return make_response("application/octet-stream", &bytes);
                    }
                }
            }
        }
        if raw_path == "/vrm/modules/loadMixamoAnimation.js" {
            let candidates = [
                PathResolver::resolve("public/vendor/vrm/modules/loadMixamoAnimation.js"),
            ];
            for cand in candidates {
                if cand.is_file() {
                    if let Ok(bytes) = std::fs::read(&cand) {
                        return make_response("application/javascript; charset=utf-8", &bytes);
                    }
                }
            }
        }
        if raw_path == "/vrm/modules/mixamoVRMRigMap.js" {
            let candidates = [
                PathResolver::resolve("public/vendor/vrm/modules/mixamoVRMRigMap.js"),
            ];
            for cand in candidates {
                if cand.is_file() {
                    if let Ok(bytes) = std::fs::read(&cand) {
                        return make_response("application/javascript; charset=utf-8", &bytes);
                    }
                }
            }
        }
        if raw_path.starts_with("/vendor/sowlive/") {
            let rest = &raw_path["/vendor/sowlive/".len()..];
            let clean = Self::url_decode(rest).replace('\\', "/");
            let bad = clean.is_empty()
                || clean.starts_with('/')
                || clean.contains("..")
                || clean.contains('\0');
            if !bad {
                let cand = PathResolver::resolve(&format!("public/vendor/sowlive/{}", clean));
                if cand.is_file() {
                    if let Ok(bytes) = std::fs::read(&cand) {
                        let ct = if clean.ends_with(".js") {
                            "application/javascript; charset=utf-8"
                        } else if clean.ends_with(".json") {
                            "application/json"
                        } else if clean.ends_with(".png") {
                            "image/png"
                        } else {
                            "application/octet-stream"
                        };
                        return make_response(ct, &bytes);
                    }
                }
                if clean.ends_with(".sowexp.json") {
                    let empty_exp = b"{\"Type\":\"SoWLive Expression\",\"FadeInTime\":0.5,\"FadeOutTime\":0.5,\"Parameters\":[]}";
                    return make_response("application/json", empty_exp);
                }
            }
        }
        if raw_path.starts_with("/api/") {
            if !is_authenticated {
                let body = b"{\"error\":\"Unauthorized\"}";
                return Self::http_response("401 Unauthorized", "application/json", body);
            }
            if raw_path == "/api/status" {
                let body = b"{\"status\":\"ok\",\"service\":\"WebBridge Gateway\",\"version\":\"3.0.0\"}";
                return make_response("application/json", body);
            }
            if raw_path == "/api/config" {
                let mut explicit_char: Option<String> = None;
                if let Some(query) = query_str {
                    for pair in query.split('&') {
                        if let Some(val) = pair.strip_prefix("character=") {
                            let decoded = Self::url_decode(val);
                            if !decoded.is_empty() && StorageService::get_character_shard(&decoded).is_ok() {
                                explicit_char = Some(decoded);
                            }
                            break;
                        }
                    }
                }
                let has_explicit = explicit_char.is_some();
                let mut active_char = if let Some(ec) = explicit_char {
                    ec
                } else {
                    {
                        let st = get_bridge_state().read().unwrap();
                        st.active_character.clone()
                    }.unwrap_or_default()
                };
                if active_char.is_empty() || active_char == "None" {
                    if let Ok(index) = StorageService::get_characters_index() {
                        if let Some((first_name, _)) = index.character_list.into_iter().next() {
                            active_char = first_name;
                            if !has_explicit {
                                if let Ok(mut st) = get_bridge_state().write() {
                                    st.active_character = Some(active_char.clone());
                                }
                            }
                        }
                    }
                }
                if active_char.is_empty() {
                    active_char = "None".to_string();
                }
                let chat_id = if active_char != "None" {
                    if let Ok(shard) = StorageService::get_character_shard(&active_char) {
                        shard.current_chat.clone()
                    } else {
                        "default".to_string()
                    }
                } else {
                    "default".to_string()
                };
                let shard_for_persona = if active_char != "None" {
                    StorageService::get_character_shard(&active_char).ok()
                } else {
                    None
                };
                let (user_name, user_persona_id, user_description, has_user_avatar, user_avatar_url) =
                    if let Ok(settings) = StorageService::get_settings() {
                        match Self::resolve_persona(&settings, shard_for_persona.as_ref()) {
                            Some((key, persona)) => {
                                let name = Self::persona_display_name(&key, persona);
                                let has_av = !persona.avatar_value().is_empty();
                                let avatar_url = if has_av {
                                    format!("/api/user_avatar/{}", Self::url_encode(&key))
                                } else {
                                    String::new()
                                };
                                (
                                    name,
                                    key,
                                    persona.description_value().to_string(),
                                    has_av,
                                    avatar_url,
                                )
                            }
                            None => ("User".to_string(), String::new(), String::new(), false, String::new()),
                        }
                    } else {
                        ("User".to_string(), String::new(), String::new(), false, String::new())
                    };
                let (chat_wp, chat_wp_op, stage_bg, stage_bg_op) = Self::get_ui_wallpapers();
                let has_chat_wp = chat_wp.is_some() || PathResolver::resolve("app/configuration/background.png").is_file();
                let has_stage_bg = stage_bg.is_some();
                let body = serde_json::json!({
                    "active_character": active_char,
                    "chat_id": chat_id,
                    "user_name": user_name,
                    "user_persona_id": user_persona_id,
                    "user_description": user_description,
                    "has_user_avatar": has_user_avatar,
                    "user_avatar_url": user_avatar_url,
                    "has_chat_wallpaper": has_chat_wp,
                    "chat_wallpaper_opacity": chat_wp_op,
                    "has_stage_background": has_stage_bg,
                    "stage_background_opacity": stage_bg_op,
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/personas" {
                let mut list = Vec::new();
                let active_char = {
                    let st = get_bridge_state().read().unwrap();
                    st.active_character.clone().unwrap_or_default()
                };
                if let Ok(settings) = StorageService::get_settings() {
                    let shard = if active_char.is_empty() || active_char == "None" {
                        None
                    } else {
                        StorageService::get_character_shard(&active_char).ok()
                    };
                    let active_key = Self::resolve_persona(&settings, shard.as_ref())
                        .map(|(key, _)| key)
                        .unwrap_or_default();
                    for (key, persona) in &settings.user_data.personas {
                        let name = Self::persona_display_name(key, persona);
                        let has_avatar = !persona.avatar_value().is_empty();
                        list.push(serde_json::json!({
                            "id": key,
                            "name": name,
                            "has_avatar": has_avatar,
                            "avatar_url": if has_avatar {
                                format!("/api/user_avatar/{}", Self::url_encode(key))
                            } else {
                                String::new()
                            },
                            "active": key == &active_key
                        }));
                    }
                    list.sort_by(|a, b| {
                        b["active"].as_bool().cmp(&a["active"].as_bool())
                            .then_with(|| a["name"].as_str().cmp(&b["name"].as_str()))
                    });
                }
                let body = serde_json::json!({ "personas": list });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/persona/switch" && method == "POST" {
                let mut chosen_char = String::new();
                let mut chosen_persona = String::new();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    chosen_char = val["character"].as_str().unwrap_or("").to_string();
                    chosen_persona = val["persona_id"].as_str().unwrap_or("").to_string();
                }
                if chosen_char.is_empty() {
                    chosen_char = {
                        let st = get_bridge_state().read().unwrap();
                        st.active_character.clone().unwrap_or_default()
                    };
                }
                if !chosen_char.is_empty() && !chosen_persona.is_empty() {
                    if let Ok(mut shard) = StorageService::get_character_shard(&chosen_char) {
                        shard.selected_persona = Some(chosen_persona.clone());
                        let _ = StorageService::save_character_shard(&chosen_char, shard);
                    }
                    Self::broadcast_event("persona_changed", serde_json::json!({
                        "character": chosen_char,
                        "id": chosen_persona
                    }));
                    if let Some(app) = {
                        let st = get_bridge_state().read().unwrap();
                        st.app_handle.clone()
                    } {
                        use tauri::Emitter;
                        let _ = app.emit("web_bridge:persona_switch", serde_json::json!({
                            "character": chosen_char,
                            "persona_id": chosen_persona
                        }));
                    }
                }
                let body = serde_json::json!({
                    "status": "ok",
                    "character": chosen_char,
                    "persona_id": chosen_persona
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/characters" {
                let mut characters_list = Vec::new();
                if let Ok(index) = StorageService::get_characters_index() {
                    for (name, entry) in index.character_list {
                        let (title, chat_count) = if let Ok(shard) = StorageService::get_character_shard(&name) {
                            (
                                shard.character_title.clone().unwrap_or_default(),
                                shard.chats.len().max(1),
                            )
                        } else {
                            (String::new(), 1)
                        };
                        let safe_name = PathResolver::sanitize_file_component(&name);
                        let has_avatar = entry.character_avatar.as_deref().map(|p| PathResolver::resolve(p).exists()).unwrap_or(false)
                            || PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.png", safe_name)).exists()
                            || PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.webp", safe_name)).exists()
                            || PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.jpg", safe_name)).exists()
                            || PathResolver::resolve(&format!("app/configuration/characters/{}.png", safe_name)).exists();
                        characters_list.push(serde_json::json!({
                            "name": name,
                            "title": title,
                            "chat_count": chat_count,
                            "has_avatar": has_avatar,
                        }));
                    }
                }
                characters_list.sort_by(|a, b| {
                    a["name"].as_str().unwrap_or("").cmp(b["name"].as_str().unwrap_or(""))
                });
                let body = serde_json::json!({
                    "characters": characters_list
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/character/switch" && method == "POST" {
                let mut chosen_char = String::new();
                let mut active_cid = "default".to_string();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    if let Some(char_name) = val["character"].as_str() {
                        chosen_char = char_name.to_string();
                        if let Ok(shard) = StorageService::get_character_shard(char_name) {
                            active_cid = shard.current_chat.clone();
                        }
                        if let Ok(mut st) = get_bridge_state().write() {
                            st.active_character = Some(chosen_char.clone());
                            st.active_chat_id = Some(active_cid.clone());
                        }
                    }
                }
                let body = serde_json::json!({
                    "status": "ok",
                    "character": chosen_char,
                    "chat_id": active_cid
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if method == "GET" && raw_path.starts_with("/api/chats/") {
                let char_name = Self::url_decode(raw_path.strip_prefix("/api/chats/").unwrap_or(""));
                let mut chats_list = Vec::new();
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    for (cid, session) in &shard.chats {
                        let last_msg = session.chat_history.last()
                            .map(|t| if !t.character.is_empty() { t.character.clone() } else { t.user.clone() })
                            .unwrap_or_default();
                        chats_list.push(serde_json::json!({
                            "id": cid,
                            "name": session.name,
                            "is_current": cid == &shard.current_chat,
                            "is_branch": session.is_branch.unwrap_or(false),
                            "message_count": session.chat_content.len().max(session.chat_history.len()),
                            "last_message": last_msg
                        }));
                    }
                }
                chats_list.sort_by(|a, b| {
                    let a_curr = a["is_current"].as_bool().unwrap_or(false);
                    let b_curr = b["is_current"].as_bool().unwrap_or(false);
                    b_curr.cmp(&a_curr).then_with(|| a["name"].as_str().cmp(&b["name"].as_str()))
                });
                let body = serde_json::json!({
                    "chats": chats_list
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/chat/switch" && method == "POST" {
                let mut active_cid = "default".to_string();
                let mut chosen_char = String::new();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    if let (Some(char_name), Some(chat_id)) = (val["character"].as_str(), val["chat_id"].as_str()) {
                        chosen_char = char_name.to_string();
                        active_cid = chat_id.to_string();
                        if let Ok(mut st) = get_bridge_state().write() {
                            st.active_character = Some(chosen_char.clone());
                            st.active_chat_id = Some(active_cid.clone());
                        }
                        if let Ok(mut shard) = StorageService::get_character_shard(char_name) {
                            shard.current_chat = active_cid.clone();
                            let _ = StorageService::save_character_shard(char_name, shard);
                        }
                    }
                }
                let body = serde_json::json!({
                    "status": "ok",
                    "character": chosen_char,
                    "chat_id": active_cid
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path == "/api/chats/create" && method == "POST" {
                let mut char_name = String::new();
                let mut chat_name = String::new();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    char_name = val["character"].as_str().unwrap_or("").to_string();
                    chat_name = val["name"].as_str().unwrap_or("").trim().to_string();
                }
                if !char_name.is_empty() {
                    if let Ok(mut shard) = StorageService::get_character_shard(&char_name) {
                        let id = format!("chat-{}-{}", chrono::Utc::now().timestamp_millis(), (shard.chats.len() + 1));
                        let mut session = ShardChatSession::default();
                        session.name = if chat_name.is_empty() { "New chat".to_string() } else { chat_name };
                        session.created_at = chrono::Utc::now().to_rfc3339();
                        shard.chats.insert(id.clone(), session);
                        shard.current_chat = id.clone();
                        let _ = StorageService::save_character_shard(&char_name, shard);
                        if let Ok(mut st) = get_bridge_state().write() {
                            st.active_character = Some(char_name.clone());
                            st.active_chat_id = Some(id.clone());
                        }
                        Self::broadcast_event("chat_switched", serde_json::json!({
                            "character": char_name,
                            "chat_id": id
                        }));
                        if let Some(app) = {
                            let st = get_bridge_state().read().unwrap();
                            st.app_handle.clone()
                        } {
                            use tauri::Emitter;
                            let _ = app.emit("web_bridge:chat_changed", serde_json::json!({
                                "character": char_name,
                                "chat_id": id,
                                "action": "create"
                            }));
                        }
                        let body = serde_json::json!({
                            "status": "ok",
                            "character": char_name,
                            "chat_id": id
                        });
                        return make_response("application/json", body.to_string().as_bytes());
                    }
                }
                let body = b"{\"error\":\"Invalid character\"}";
                return Self::http_response("400 Bad Request", "application/json", body);
            }
            if raw_path == "/api/chats/rename" && method == "POST" {
                let mut char_name = String::new();
                let mut chat_id = String::new();
                let mut name = String::new();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    char_name = val["character"].as_str().unwrap_or("").to_string();
                    chat_id = val["chat_id"].as_str().unwrap_or("").to_string();
                    name = val["name"].as_str().unwrap_or("").trim().to_string();
                }
                if !char_name.is_empty() && !chat_id.is_empty() && !name.is_empty() {
                    if let Ok(mut shard) = StorageService::get_character_shard(&char_name) {
                        if let Some(session) = shard.chats.get_mut(&chat_id) {
                            session.name = name;
                            let _ = StorageService::save_character_shard(&char_name, shard);
                            Self::broadcast_event("chat_switched", serde_json::json!({
                                "character": char_name,
                                "chat_id": chat_id
                            }));
                            let body = b"{\"status\":\"ok\"}";
                            return make_response("application/json", body);
                        }
                    }
                }
                let body = b"{\"error\":\"Chat not found\"}";
                return Self::http_response("404 Not Found", "application/json", body);
            }
            if raw_path == "/api/chats/delete" && method == "POST" {
                let mut char_name = String::new();
                let mut chat_id = String::new();
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    char_name = val["character"].as_str().unwrap_or("").to_string();
                    chat_id = val["chat_id"].as_str().unwrap_or("").to_string();
                }
                if !char_name.is_empty() && !chat_id.is_empty() {
                    if let Ok(mut shard) = StorageService::get_character_shard(&char_name) {
                        if shard.chats.len() > 1 && shard.chats.remove(&chat_id).is_some() {
                            let next_id = if shard.current_chat == chat_id {
                                shard.chats.keys().next().cloned().unwrap_or_else(|| "default".to_string())
                            } else {
                                shard.current_chat.clone()
                            };
                            shard.current_chat = next_id.clone();
                            let _ = StorageService::save_character_shard(&char_name, shard);
                            if let Ok(mut st) = get_bridge_state().write() {
                                st.active_character = Some(char_name.clone());
                                st.active_chat_id = Some(next_id.clone());
                            }
                            Self::broadcast_event("chat_switched", serde_json::json!({
                                "character": char_name,
                                "chat_id": next_id
                            }));
                            if let Some(app) = {
                                let st = get_bridge_state().read().unwrap();
                                st.app_handle.clone()
                            } {
                                use tauri::Emitter;
                                let _ = app.emit("web_bridge:chat_changed", serde_json::json!({
                                    "character": char_name,
                                    "chat_id": next_id,
                                    "action": "delete"
                                }));
                            }
                            let body = serde_json::json!({
                                "status": "ok",
                                "chat_id": next_id
                            });
                            return make_response("application/json", body.to_string().as_bytes());
                        }
                    }
                }
                let body = b"{\"error\":\"Cannot delete this chat\"}";
                return Self::http_response("400 Bad Request", "application/json", body);
            }
            if raw_path.starts_with("/api/history/") {
                let char_name = Self::url_decode(raw_path.strip_prefix("/api/history/").unwrap_or(""));
                let mut offset = 0usize;
                let mut limit = 50usize;
                let mut tail = false;
                let mut chat_id_param: Option<String> = None;
                if let Some(query) = query_str {
                    for pair in query.split('&') {
                        if let Some(val) = pair.strip_prefix("offset=") {
                            offset = val.parse().unwrap_or(0);
                        } else if let Some(val) = pair.strip_prefix("limit=") {
                            limit = val.parse().unwrap_or(50).min(200);
                        } else if pair == "tail=1" {
                            tail = true;
                        } else if let Some(val) = pair.strip_prefix("chat_id=") {
                            chat_id_param = Some(Self::url_decode(val));
                        }
                    }
                }
                let mut history = Vec::new();
                let mut start_idx = 0usize;
                let mut total_count = 0usize;
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    let target_session = chat_id_param
                        .as_ref()
                        .and_then(|cid| shard.chats.get(cid))
                        .or_else(|| shard.chats.get(&shard.current_chat))
                        .or_else(|| shard.chats.values().next());
                    if let Some(session) = target_session {
                        let mut msgs: Vec<&ShardChatMessage> = session.chat_content.values().collect();
                        msgs.sort_by(|a, b| {
                            a.sequence_number
                                .cmp(&b.sequence_number)
                                .then_with(|| a.timestamp.unwrap_or(0).cmp(&b.timestamp.unwrap_or(0)))
                                .then_with(|| a.message_id.cmp(&b.message_id))
                        });
                        if !msgs.is_empty() {
                            let total = msgs.len();
                            let (start, end) = if tail {
                                (total.saturating_sub(limit), total)
                            } else {
                                (offset.min(total), (offset + limit).min(total))
                            };
                            start_idx = start;
                            total_count = total;
                            for m in &msgs[start..end] {
                                let text = m.variants.iter()
                                    .find(|v| v.variant_id == m.current_variant_id)
                                    .map(|v| v.text.clone())
                                    .unwrap_or_else(|| m.variants.first().map(|v| v.text.clone()).unwrap_or_default());
                                let variant_index = m.variants.iter()
                                    .position(|v| v.variant_id == m.current_variant_id)
                                    .unwrap_or(0);
                                history.push(serde_json::json!({
                                    "id": m.message_id,
                                    "text": text,
                                    "is_user": m.is_user,
                                    "author": m.author_name,
                                    "emotion": m.emotion,
                                    "created_at": m.timestamp.and_then(|t| chrono::DateTime::from_timestamp_millis(t).map(|dt| dt.to_rfc3339())).unwrap_or_default(),
                                    "variant_count": m.variants.len().max(1),
                                    "variant_index": variant_index
                                }));
                            }
                        } else if !session.chat_history.is_empty() {
                            let mut turn_msgs = Vec::new();
                            for (idx, turn) in session.chat_history.iter().enumerate() {
                                if !turn.user.is_empty() {
                                    turn_msgs.push(serde_json::json!({
                                        "id": format!("leg_u_{}", idx),
                                        "text": turn.user,
                                        "is_user": true,
                                        "author": "User",
                                        "created_at": "",
                                        "variant_count": 1,
                                        "variant_index": 0
                                    }));
                                }
                                if !turn.character.is_empty() {
                                    turn_msgs.push(serde_json::json!({
                                        "id": format!("leg_c_{}", idx),
                                        "text": turn.character,
                                        "is_user": false,
                                        "author": char_name,
                                        "created_at": "",
                                        "variant_count": 1,
                                        "variant_index": 0
                                    }));
                                }
                            }
                            let total = turn_msgs.len();
                            let (start, end) = if tail {
                                (total.saturating_sub(limit), total)
                            } else {
                                (offset.min(total), (offset + limit).min(total))
                            };
                            start_idx = start;
                            total_count = total;
                            history.extend(turn_msgs[start..end].iter().cloned());
                        } else if !shard.first_message.is_empty() {
                            start_idx = 0;
                            total_count = 1;
                            history.push(serde_json::json!({
                                "id": "first_greeting",
                                "text": shard.first_message,
                                "is_user": false,
                                "author": char_name,
                                "created_at": "",
                                "variant_count": 1,
                                "variant_index": 0
                            }));
                        }
                    } else if !shard.first_message.is_empty() {
                        start_idx = 0;
                        total_count = 1;
                        history.push(serde_json::json!({
                            "id": "first_greeting",
                            "text": shard.first_message,
                            "is_user": false,
                            "author": char_name,
                            "created_at": "",
                            "variant_count": 1,
                            "variant_index": 0
                        }));
                    }
                }
                let body = serde_json::json!({
                    "history": history,
                    "start": start_idx,
                    "total": total_count,
                    "has_more": start_idx > 0
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path.starts_with("/api/variables/") {
                let char_name = Self::url_decode(raw_path.strip_prefix("/api/variables/").unwrap_or(""));
                let mut vars_list = Vec::new();
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    if let Some(session) = shard.chats.get(&shard.current_chat) {
                        for schema in &shard.sow_variables {
                            let val = session.variables_state.get(&schema.id)
                                .cloned()
                                .unwrap_or_else(|| schema.default.clone());
                            let icon = schema.extra.get("icon")
                                .and_then(|v| v.as_str())
                                .filter(|v| !v.trim().is_empty())
                                .unwrap_or("star");
                            vars_list.push(serde_json::json!({
                                "id": schema.id,
                                "name": schema.name,
                                "type": schema.r#type,
                                "value": val,
                                "min": schema.min,
                                "max": schema.max,
                                "options": schema.extra.get("options"),
                                "icon": icon
                            }));
                        }
                    }
                }
                let body = serde_json::json!({
                    "variables": vars_list
                });
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path.starts_with("/api/avatar_config/") {
                let char_name = Self::url_decode(raw_path.strip_prefix("/api/avatar_config/").unwrap_or(""));
                let body = if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    let explicit_mode = shard
                        .current_sow_system_mode
                        .as_deref()
                        .map(str::trim)
                        .filter(|m| !m.is_empty());
                    let mut mode = match explicit_mode {
                        Some(m) => m.to_string(),
                        None => {
                            if shard.vrm_model_file.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                                "VRM".to_string()
                            } else if shard.expression_images_folder.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                                "Expressions Images".to_string()
                            } else {
                                "Nothing".to_string()
                            }
                        }
                    };
                    if mode.trim().is_empty() {
                        mode = "Nothing".to_string();
                    }
                    let requested_cid: Option<String> = query_str.and_then(|q| {
                        q.split('&').find_map(|pair| {
                            pair
                                .strip_prefix("chat_id=")
                                .map(|v| Self::url_decode(v))
                        })
                    });
                    let target_cid = requested_cid
                        .filter(|cid| !cid.is_empty() && shard.chats.contains_key(cid))
                        .unwrap_or_else(|| shard.current_chat.clone());
                    let session = shard.chats.get(&target_cid)
                        .or_else(|| shard.chats.values().next());
                    let current_emotion = session
                        .map(|s| s.current_emotion.clone())
                        .filter(|e| !e.trim().is_empty())
                        .unwrap_or_else(|| "neutral".to_string());
                    serde_json::json!({
                        "mode": mode,
                        "expression_images_folder": shard.expression_images_folder,
                        "vrm_model_file": shard.vrm_model_file,
                        "vrm_url": format!("/api/vrm_model/{}", Self::url_encode(&char_name)),
                        "emotion_url": format!("/api/emotion_image/{}", Self::url_encode(&char_name)),
                        "current_emotion": current_emotion,
                        "emotion_motions": {},
                        "emotion_expressions": {},
                    })
                } else {
                    serde_json::json!({ "mode": "Nothing" })
                };
                return make_response("application/json", body.to_string().as_bytes());
            }
            if raw_path.starts_with("/api/vrm_model/") {
                let char_part = raw_path.strip_prefix("/api/vrm_model/").unwrap_or("");
                let char_name = Self::url_decode(char_part);
                if char_name.contains("../")
                    || char_name.contains("..\\")
                    || char_name == ".."
                    || char_name.contains('/')
                    || char_name.contains('\\')
                    || char_name.contains('\0')
                    || char_name.is_empty()
                {
                    let body = b"{\"error\":\"Invalid path\"}";
                    return format!(
                        "HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        body.len()
                    ).into_bytes().into_iter().chain(body.iter().copied()).collect();
                }
                let safe_name = PathResolver::sanitize_file_component(&char_name);
                let mut candidates: Vec<PathBuf> = Vec::new();
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    if let Some(vrm_file) = shard.vrm_model_file {
                        let trimmed = vrm_file.trim().trim_matches('"').trim_matches('\'');
                        if !trimmed.is_empty() {
                            candidates.push(PathBuf::from(trimmed));
                            candidates.push(PathResolver::resolve(trimmed));
                            candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}", trimmed)));
                            let file_name = trimmed.rsplit(['/', '\\']).next().unwrap_or(trimmed);
                            candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}", file_name)));
                            candidates.push(PathResolver::resolve(&format!("{}.vrm", trimmed)));
                        }
                    }
                }
                candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}.vrm", char_name)));
                candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}.vrm", safe_name)));
                candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}.vrm", char_name.to_lowercase())));
                candidates.push(PathResolver::resolve(&format!("assets/emotions/vrm/{}.vrm", safe_name.to_lowercase())));
                for cand in candidates {
                    if cand.is_file() {
                        if let Ok(bytes) = std::fs::read(&cand) {
                            return make_response("model/gltf-binary", &bytes);
                        }
                    }
                }
                let body = b"{\"error\":\"VRM model not found\"}";
                return format!(
                    "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                ).into_bytes().into_iter().chain(body.iter().copied()).collect();
            }
            if raw_path.starts_with("/api/emotion_image/") {
                let rest = raw_path.strip_prefix("/api/emotion_image/").unwrap_or("");
                let char_part = rest.split('?').next().unwrap_or("");
                let char_name = Self::url_decode(char_part);
                let emotion = query_str
                    .and_then(|q| {
                        q.split('&').find_map(|pair| {
                            let mut it = pair.split('=');
                            if it.next()? == "emotion" {
                                Some(Self::url_decode(it.next().unwrap_or("neutral")))
                            } else {
                                None
                            }
                        })
                    })
                    .unwrap_or_else(|| "neutral".to_string());
                let mut img_path: Option<PathBuf> = None;
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    let folder = shard.expression_images_folder.unwrap_or_default();
                    if !folder.trim().is_empty() {
                        img_path = ExpressionsService::resolve_emotion_image(&folder, &emotion)
                            .or_else(|| ExpressionsService::resolve_emotion_image(&folder, "neutral"));
                    }
                }
                if img_path.is_none() {
                    let candidates = [
                        format!("assets/emotions/images/{}", char_name),
                        format!("assets/emotions/images/{}", PathResolver::sanitize_file_component(&char_name)),
                        "assets/emotions/images/Emoji".to_string(),
                    ];
                    for cand in candidates {
                        if let Some(p) = ExpressionsService::resolve_emotion_image(&cand, &emotion)
                            .or_else(|| ExpressionsService::resolve_emotion_image(&cand, "neutral")) {
                            img_path = Some(p);
                            break;
                        }
                    }
                }
                if let Some(path) = img_path {
                    if let Ok(bytes) = std::fs::read(&path) {
                        let ct = Self::image_content_type(&path);
                        return make_response(ct, &bytes);
                    }
                }
                let safe_name = PathResolver::sanitize_file_component(&char_name);
                let avatar_cands = [
                    PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.png", safe_name)),
                    PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.webp", safe_name)),
                    PathResolver::resolve(&format!("app/configuration/characters/{}.png", safe_name)),
                ];
                for av in avatar_cands {
                    if av.is_file() {
                        if let Ok(bytes) = std::fs::read(&av) {
                            let ct = Self::image_content_type(&av);
                            return make_response(ct, &bytes);
                        }
                    }
                }
                return make_response("image/png", LOGOTYPE_PNG);
            }
            if raw_path.starts_with("/api/avatar/") {
                let char_name = Self::url_decode(raw_path.strip_prefix("/api/avatar/").unwrap_or(""));
                let safe_name = PathResolver::sanitize_file_component(&char_name);
                let mut candidates: Vec<std::path::PathBuf> = Vec::new();
                if let Ok(shard) = StorageService::get_character_shard(&char_name) {
                    if let Some(av) = shard.character_avatar {
                        candidates.push(PathResolver::resolve(&av));
                        if !av.starts_with("app/") {
                            candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}", av)));
                            candidates.push(PathResolver::resolve(&format!("app/configuration/{}", av)));
                        }
                    }
                }
                if let Ok(index) = StorageService::get_characters_index() {
                    if let Some(entry) = index.character_list.get(&char_name) {
                        if let Some(ref av) = entry.character_avatar {
                            candidates.push(PathResolver::resolve(av));
                            if !av.starts_with("app/") {
                                candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}", av)));
                                candidates.push(PathResolver::resolve(&format!("app/configuration/{}", av)));
                            }
                        }
                    }
                }
                candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.png", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.webp", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.jpg", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/cache/avatars/{}_avatar.jpeg", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/configuration/characters/{}.png", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/configuration/characters/{}.webp", safe_name)));
                candidates.push(PathResolver::resolve(&format!("app/configuration/characters/{}.jpg", safe_name)));
                for cand in candidates {
                    if cand.exists() {
                        if let Ok(bytes) = std::fs::read(&cand) {
                            let ext = cand.extension().and_then(|e| e.to_str()).unwrap_or("png");
                            let ct = match ext.to_lowercase().as_str() {
                                "webp" => "image/webp",
                                "jpg" | "jpeg" => "image/jpeg",
                                _ => "image/png",
                            };
                            return make_response(ct, &bytes);
                        }
                    }
                }
                return make_response("image/png", LOGOTYPE_PNG);
            }
            if raw_path == "/api/user_avatar" || raw_path.starts_with("/api/user_avatar/") {
                let requested = raw_path
                    .strip_prefix("/api/user_avatar/")
                    .map(Self::url_decode)
                    .unwrap_or_default();
                let mut avatar_value = String::new();
                if let Ok(settings) = StorageService::get_settings() {
                    let persona = if !requested.trim().is_empty() {
                        settings.user_data.personas.get(requested.trim()).or_else(|| {
                            settings
                                .user_data
                                .personas
                                .iter()
                                .find(|(_, p)| p.display_name() == requested.trim())
                                .map(|(_, p)| p)
                        })
                    } else {
                        let active_char = {
                            let st = get_bridge_state().read().unwrap();
                            st.active_character.clone().unwrap_or_default()
                        };
                        let shard = if active_char.is_empty() || active_char == "None" {
                            None
                        } else {
                            StorageService::get_character_shard(&active_char).ok()
                        };
                        Self::resolve_persona(&settings, shard.as_ref()).map(|(_, p)| p)
                    };
                    if let Some(persona) = persona {
                        avatar_value = persona.avatar_value().to_string();
                    }
                }
                if !avatar_value.is_empty() {
                    if avatar_value.starts_with("data:image/") {
                        if let Some((header, payload)) = avatar_value.split_once(',') {
                            if header.ends_with(";base64") {
                                let mime = header
                                    .strip_prefix("data:")
                                    .and_then(|h| h.strip_suffix(";base64"))
                                    .unwrap_or("image/png");
                                if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(payload) {
                                    return make_response(mime, &bytes);
                                }
                            } else {
                                let mime = header
                                    .strip_prefix("data:")
                                    .unwrap_or("image/svg+xml");
                                let decoded = Self::url_decode(payload);
                                return make_response(mime, decoded.as_bytes());
                            }
                        }
                    }
                    let pb = PathBuf::from(&avatar_value);
                    let path = if pb.is_file() { pb } else { PathResolver::resolve(&avatar_value) };
                    if path.is_file() {
                        if let Ok(bytes) = std::fs::read(&path) {
                            let ct = Self::image_content_type(&path);
                            return make_response(ct, &bytes);
                        }
                    }
                }
                let body = b"{\"error\":\"User avatar not found\"}";
                return format!(
                    "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                ).into_bytes().into_iter().chain(body.iter().copied()).collect();
            }
            if raw_path == "/api/background" {
                let (chat_wp, _, _, _) = Self::get_ui_wallpapers();
                let bg_path = chat_wp.or_else(|| {
                    let default_p = PathResolver::resolve("app/configuration/background.png");
                    if default_p.is_file() { Some(default_p) } else { None }
                });
                if let Some(p) = bg_path {
                    if let Ok(bytes) = std::fs::read(&p) {
                        let ct = Self::image_content_type(&p);
                        return make_response(ct, &bytes);
                    }
                }
                let body = b"{\"status\":\"no_background\"}";
                return format!(
                    "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                ).into_bytes().into_iter().chain(body.iter().copied()).collect();
            }
            if raw_path == "/api/stage_background" {
                let (_, _, stage_bg, _) = Self::get_ui_wallpapers();
                if let Some(p) = stage_bg {
                    if let Ok(bytes) = std::fs::read(&p) {
                        let ct = Self::image_content_type(&p);
                        return make_response(ct, &bytes);
                    }
                }
                let body = b"{\"status\":\"no_stage_background\"}";
                return format!(
                    "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                ).into_bytes().into_iter().chain(body.iter().copied()).collect();
            }
            if raw_path.starts_with("/api/messages/") {
                let sub_path = raw_path.strip_prefix("/api/messages/").unwrap_or("");
                let parts: Vec<&str> = sub_path.split('/').collect();
                let msg_id = parts.get(0).copied().unwrap_or("");
                let action = parts.get(1).copied().unwrap_or("");
                if action == "variant" && method == "POST" {
                    let mut new_text = String::new();
                    let mut new_idx = 0usize;
                    let mut total = 1usize;
                    let mut char_name_out = String::new();
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                        let char_name = val["character"].as_str().unwrap_or("");
                        char_name_out = char_name.to_string();
                        let direction = val["direction"].as_i64().unwrap_or(1);
                        if let Ok(mut shard) = StorageService::get_character_shard(char_name) {
                            let req_cid = val["chat_id"].as_str();
                            let current_chat = Self::resolve_chat_for(char_name, req_cid);
                            if let Some(session) = shard.chats.get_mut(&current_chat) {
                                if let Some(m) = session.chat_content.get_mut(msg_id) {
                                    total = m.variants.len();
                                    if total > 1 {
                                        let curr_pos = m.variants.iter().position(|v| v.variant_id == m.current_variant_id).unwrap_or(0);
                                        let target_idx = (curr_pos as isize + direction as isize).rem_euclid(total as isize) as usize;
                                        m.current_variant_id = m.variants[target_idx].variant_id.clone();
                                         new_text = m.variants[target_idx].text.clone();
                                        new_idx = target_idx;
                                    } else if total == 1 {
                                        new_text = m.variants[0].text.clone();
                                        new_idx = 0;
                                    }
                                    if !new_text.is_empty() {
                                        let emo = ExpressionsService::detect_emotion(&new_text);
                                        let explicit_neutral = new_text.to_lowercase().contains("[neutral]");
                                        if emo != "neutral" || explicit_neutral {
                                            m.emotion = Some(emo.clone());
                                            session.current_emotion = emo;
                                        }
                                    }
                                }
                            }
                            let _ = StorageService::save_character_shard(char_name, shard);
                        }
                    }
                    if !char_name_out.is_empty() && total > 0 {
                        let emo = if let Ok(shard) = StorageService::get_character_shard(&char_name_out) {
                            shard.chats.get(&shard.current_chat).map(|s| s.current_emotion.clone()).unwrap_or_else(|| "neutral".to_string())
                        } else {
                            "neutral".to_string()
                        };
                        Self::broadcast_event("message_variant_changed", serde_json::json!({
                            "id": msg_id,
                            "character": char_name_out,
                            "text": new_text,
                            "emotion": emo,
                            "current": new_idx + 1,
                            "total": total
                        }));
                        Self::broadcast_event("emotion_changed", serde_json::json!({
                            "character": char_name_out,
                            "emotion": emo
                        }));
                    }
                    let body = serde_json::json!({
                        "status": "ok",
                        "current": new_idx + 1,
                        "total": total,
                        "text": new_text
                    });
                    return make_response("application/json", body.to_string().as_bytes());
                }
                if action == "regenerate" && method == "POST" {
                    let mut char_name_out = String::new();
                    let mut req_cid: Option<String> = None;
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                        char_name_out = val["character"].as_str().unwrap_or("").to_string();
                        req_cid = val["chat_id"].as_str().map(|s| s.to_string());
                    }
                    if char_name_out.is_empty() {
                        char_name_out = {
                            let st = get_bridge_state().read().unwrap();
                            st.active_character.clone().unwrap_or_default()
                        };
                    }
                    let resolved_cid = Self::resolve_chat_for(&char_name_out, req_cid.as_deref());
                    let app_opt = {
                        let st = get_bridge_state().read().unwrap();
                        st.app_handle.clone()
                    };
                    if let Some(ref app) = app_opt {
                        use tauri::Emitter;
                        let _ = app.emit("web_bridge:regenerate", serde_json::json!({
                            "character": char_name_out,
                            "message_id": msg_id,
                            "chat_id": resolved_cid
                        }));
                    } else if !char_name_out.is_empty() {
                        let char_clone = char_name_out.clone();
                        let msg_id_clone = msg_id.to_string();
                        if let Ok(handle) = tokio::runtime::Handle::try_current() {
                            handle.spawn(async move {
                                Self::headless_regenerate(&char_clone, Some(&resolved_cid), &msg_id_clone).await;
                            });
                        }
                    }
                    let body = serde_json::json!({
                        "status": "ok",
                        "id": msg_id,
                        "character": char_name_out
                    });
                    return make_response("application/json", body.to_string().as_bytes());
                }
                if method == "DELETE" {
                    let mut char_name = String::new();
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                        char_name = val["character"].as_str().unwrap_or("").to_string();
                        let req_cid = val["chat_id"].as_str();
                        let resolved = Self::resolve_chat_for(&char_name, req_cid);
                        let _ = StorageService::delete_chat_message(&char_name, Some(&resolved), msg_id);
                    }
                    Self::broadcast_event("message_deleted", serde_json::json!({
                        "character": char_name,
                        "id": msg_id
                    }));
                    if let Some(app) = {
                        let st = get_bridge_state().read().unwrap();
                        st.app_handle.clone()
                    } {
                        use tauri::Emitter;
                        let _ = app.emit("web_bridge:message_deleted", serde_json::json!({
                            "character": char_name,
                            "id": msg_id
                        }));
                    }
                    let body = b"{\"status\":\"ok\"}";
                    return make_response("application/json", body);
                } else if method == "PUT" || method == "PATCH" {
                    let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) else {
                        let body = b"{\"error\":\"Invalid or empty JSON body\"}";
                        return Self::http_response("400 Bad Request", "application/json", body);
                    };
                    let char_name = val["character"].as_str().unwrap_or("");
                    let text = val["text"].as_str().unwrap_or("");
                    if char_name.is_empty() {
                        let body = b"{\"error\":\"Missing 'character'\"}";
                        return Self::http_response("400 Bad Request", "application/json", body);
                    }
                    let req_cid = val["chat_id"].as_str();
                    let resolved = Self::resolve_chat_for(char_name, req_cid);
                    if let Err(e) = StorageService::edit_chat_message(char_name, Some(&resolved), msg_id, text) {
                        let body = format!("{{\"error\":\"{}\"}}", e.replace('"', "'"));
                        return Self::http_response("400 Bad Request", "application/json", body.as_bytes());
                    }
                    let emotion = ExpressionsService::detect_emotion(text);
                    Self::broadcast_event("message_edited", serde_json::json!({
                        "character": char_name,
                        "id": msg_id,
                        "text": text,
                        "emotion": emotion
                    }));
                    if let Some(app) = {
                        let st = get_bridge_state().read().unwrap();
                        st.app_handle.clone()
                    } {
                        use tauri::Emitter;
                        let _ = app.emit("web_bridge:message_edited", serde_json::json!({
                            "character": char_name,
                            "id": msg_id,
                            "text": text
                        }));
                    }
                    let body = b"{\"status\":\"ok\"}";
                    return make_response("application/json", body);
                }
            }
            if raw_path == "/api/chat/clear" && method == "POST" {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    let char_name = val["character"].as_str().unwrap_or("");
                    let req_cid = val["chat_id"].as_str();
                    if let Ok(mut shard) = StorageService::get_character_shard(char_name) {
                        let current_chat = Self::resolve_chat_for(char_name, req_cid);
                        if let Some(session) = shard.chats.get_mut(&current_chat) {
                            session.chat_content.clear();
                            session.chat_history.clear();
                        }
                        let _ = StorageService::save_character_shard(char_name, shard);
                    }
                }
                let body = b"{\"status\":\"ok\"}";
                return make_response("application/json", body);
            }
            if raw_path == "/api/generation/stop" {
                let (mut char_name, mut chat_id): (String, Option<String>) = {
                    let st = get_bridge_state().read().unwrap();
                    (st.active_character.clone().unwrap_or_default(), st.active_chat_id.clone())
                };
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(body_str) {
                    if let Some(c) = val["character"].as_str() {
                        if !c.is_empty() { char_name = c.to_string(); }
                    }
                    if let Some(cid) = val["chat_id"].as_str() {
                        if !cid.is_empty() { chat_id = Some(cid.to_string()); }
                    }
                }
                if !char_name.is_empty() {
                    let resolved = Self::resolve_chat_for(&char_name, chat_id.as_deref());
                    chat_id = Some(resolved);
                }
                let app_opt = {
                    let st = get_bridge_state().read().unwrap();
                    st.app_handle.clone()
                };
                if let Some(ref app) = app_opt {
                    use tauri::Emitter;
                    let _ = app.emit("web_bridge:stop", serde_json::json!({
                        "character": char_name,
                        "chat_id": chat_id
                    }));
                }
                let body = b"{\"status\":\"ok\"}";
                return make_response("application/json", body);
            }
            let body = format!("{{\"error\":\"Not Implemented\",\"path\":\"{}\"}}", raw_path);
            return Self::http_response("501 Not Implemented", "application/json", body.as_bytes());
        }
        let body = b"404 Not Found";
        format!(
            "HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        ).into_bytes().into_iter().chain(body.iter().copied()).collect()
    }
}
