use std::collections::HashMap;
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, Instant};
use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use tauri::{AppHandle, Emitter};
use tokio::time::sleep;
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;
use crate::models::{DiscordBotConfig, DiscordBotStatus, DiscordIncomingEvent};
use crate::services::app_logger::AppLogger;
use crate::services::path_resolver::PathResolver;
use crate::services::storage::StorageService;
const DISCORD_API_BASE: &str = "https://discord.com/api/v10";
const GATEWAY_URL: &str = "wss://gateway.discord.gg/?v=10&encoding=json";
const GATEWAY_INTENTS: u64 = 1 | 512 | 4096 | 32768;
pub const DISCORD_STATUS_EVENT: &str = "discord://status";
pub const DISCORD_MESSAGE_EVENT: &str = "discord://message";
struct BotRuntimeState {
    status: DiscordBotStatus,
    config: DiscordBotConfig,
    cooldowns: HashMap<String, Instant>,
    shutdown_tx: Option<tokio::sync::broadcast::Sender<()>>,
    cached_guilds: HashMap<String, crate::models::DiscordGuildInfo>,
}
fn bot_runtime() -> &'static RwLock<BotRuntimeState> {
    static RUNTIME: OnceLock<RwLock<BotRuntimeState>> = OnceLock::new();
    RUNTIME.get_or_init(|| {
        let cfg = DiscordBotService::load_config_from_disk();
        RwLock::new(BotRuntimeState {
            status: DiscordBotStatus::default(),
            config: cfg,
            cooldowns: HashMap::new(),
            shutdown_tx: None,
            cached_guilds: HashMap::new(),
        })
    })
}
pub struct DiscordBotService;
impl DiscordBotService {
    pub fn config_path() -> std::path::PathBuf {
        PathResolver::resolve_write("app/configuration/discord_bot.json")
    }
    pub fn load_config_from_disk() -> DiscordBotConfig {
        let path = Self::config_path();
        if path.exists() {
            if let Ok(content) = std::fs::read_to_string(&path) {
                if let Ok(cfg) = serde_json::from_str::<DiscordBotConfig>(&content) {
                    return cfg;
                }
            }
        }
        let legacy_path = PathResolver::resolve(".soul/configuration/discord_bot.json");
        if legacy_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&legacy_path) {
                if let Ok(cfg) = serde_json::from_str::<DiscordBotConfig>(&content) {
                    return cfg;
                }
            }
        }
        let mut cfg = DiscordBotConfig::default();
        if let Ok(keys) = StorageService::get_api_keys() {
            if let Some(token) = StorageService::get_api_token(&keys, "DISCORD_BOT_TOKEN") {
                cfg.token = token.trim().to_string();
            }
        }
        cfg
    }
    pub fn save_config_to_disk(cfg: &DiscordBotConfig) -> Result<(), String> {
        let path = Self::config_path();
        if let Ok(()) = PathResolver::ensure_parent_dir(&path) {
            let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
            std::fs::write(&path, json).map_err(|e| e.to_string())?;
        }
        if !cfg.token.trim().is_empty() {
            let _ = StorageService::save_api_token("DISCORD_BOT_TOKEN", &cfg.token);
        }
        Ok(())
    }
    pub fn get_config() -> DiscordBotConfig {
        let rt = bot_runtime().read().unwrap();
        rt.config.clone()
    }
    pub fn save_config(cfg: DiscordBotConfig) -> Result<(), String> {
        Self::save_config_to_disk(&cfg)?;
        let mut rt = bot_runtime().write().unwrap();
        rt.config = cfg;
        Ok(())
    }
    pub fn get_bindings() -> HashMap<String, String> {
        let rt = bot_runtime().read().unwrap();
        rt.config.channel_bindings.clone()
    }
    pub fn save_bindings(bindings: HashMap<String, String>) -> Result<(), String> {
        let mut cfg = Self::get_config();
        cfg.channel_bindings = bindings;
        Self::save_config(cfg)
    }
    pub fn get_status() -> DiscordBotStatus {
        let rt = bot_runtime().read().unwrap();
        rt.status.clone()
    }
    fn set_status(app: Option<&AppHandle>, status: DiscordBotStatus) {
        {
            let mut rt = bot_runtime().write().unwrap();
            rt.status = status.clone();
        }
        if let Some(app) = app {
            let _ = app.emit(DISCORD_STATUS_EVENT, &status);
        }
    }
    pub fn split_discord_message(text: &str, limit: usize) -> Vec<String> {
        let max_len = if limit == 0 { 2000 } else { limit };
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Vec::new();
        }
        if trimmed.len() <= max_len {
            return vec![trimmed.to_string()];
        }
        let mut parts = Vec::new();
        let mut remaining = trimmed;
        while remaining.len() > max_len {
            let mut window_end = max_len;
            while window_end > 0 && !remaining.is_char_boundary(window_end) {
                window_end -= 1;
            }
            if window_end == 0 {
                window_end = remaining.len();
            }
            let window = &remaining[..window_end];
            let cut = window
                .rfind("\n\n")
                .or_else(|| window.rfind('\n'))
                .or_else(|| window.rfind(". "))
                .or_else(|| window.rfind("! "))
                .or_else(|| window.rfind("? "))
                .or_else(|| window.rfind(' '))
                .unwrap_or(window_end);
            let cut_pos = if cut < (max_len / 3) { window_end } else { cut };
            if cut_pos == 0 || cut_pos >= remaining.len() {
                break;
            }
            let (head, tail) = remaining.split_at(cut_pos);
            let head_clean = head.trim();
            if !head_clean.is_empty() {
                parts.push(head_clean.to_string());
            }
            remaining = tail.trim_start();
        }
        let rem_clean = remaining.trim();
        if !rem_clean.is_empty() {
            parts.push(rem_clean.to_string());
        }
        let mut fixed_parts = Vec::new();
        let mut fence_open = false;
        for part in parts {
            let mut body = part;
            if fence_open {
                body = format!("```\n{}", body);
                fence_open = false;
            }
            let fence_count = body.matches("```").count();
            if fence_count % 2 == 1 {
                body = format!("{}\n```", body.trim_end_matches('`').trim_end());
                fence_open = true;
            }
            fixed_parts.push(body);
        }
        fixed_parts
    }
    pub fn is_allowed(config: &DiscordBotConfig, user_id: &str, guild_id: Option<&str>, channel_id: &str) -> bool {
        if !config.allowed_user_ids.is_empty() && !config.allowed_user_ids.iter().any(|id| id.trim() == user_id) {
            return false;
        }
        if !config.allowed_guild_ids.is_empty() {
            if let Some(gid) = guild_id {
                if !config.allowed_guild_ids.iter().any(|id| id.trim() == gid) {
                    return false;
                }
            } else {
                return false;
            }
        }
        if !config.allowed_channel_ids.is_empty() && !config.allowed_channel_ids.iter().any(|id| id.trim() == channel_id) {
            return false;
        }
        true
    }
    pub fn check_and_update_cooldown(user_id: &str, cooldown_secs: u64, is_admin: bool) -> bool {
        if is_admin || cooldown_secs == 0 {
            return true;
        }
        let mut rt = bot_runtime().write().unwrap();
        let now = Instant::now();
        if let Some(last) = rt.cooldowns.get(user_id) {
            if now.duration_since(*last) < Duration::from_secs(cooldown_secs) {
                return false;
            }
        }
        rt.cooldowns.insert(user_id.to_string(), now);
        true
    }
    pub fn resolve_character_for_channel(channel_id: &str) -> String {
        let cfg = Self::get_config();
        if let Some(bound) = cfg.channel_bindings.get(channel_id) {
            if !bound.trim().is_empty() {
                return bound.trim().to_string();
            }
        }
        if !cfg.default_character.trim().is_empty() {
            return cfg.default_character.trim().to_string();
        }
        String::new()
    }
    fn http_client() -> reqwest::Client {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_default()
    }
    pub async fn fetch_guilds(token: &str) -> Result<Vec<crate::models::DiscordGuildInfo>, String> {
        let client = Self::http_client();
        let url = format!("{}/users/@me/guilds", DISCORD_API_BASE);
        let resp = match client
            .get(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                AppLogger::warn("discord_bot", &format!("[DiscordBot] Failed to fetch guilds via REST: {}", e));
                let rt = bot_runtime().read().unwrap();
                return Ok(rt.cached_guilds.values().cloned().collect());
            }
        };
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            AppLogger::warn("discord_bot", &format!("[DiscordBot] Discord API error fetching guilds: {}", err_txt));
            let rt = bot_runtime().read().unwrap();
            return Ok(rt.cached_guilds.values().cloned().collect());
        }
        let raw: Vec<serde_json::Value> = resp.json().await.unwrap_or_default();
        let mut list = Vec::new();
        for g in raw {
            let id = g.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let name = g.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let icon = g.get("icon").and_then(|v| v.as_str()).map(|ic| {
                format!("https://cdn.discordapp.com/icons/{}/{}.png", id, ic)
            });
            let owner = g.get("owner").and_then(|v| v.as_bool()).unwrap_or(false);
            let permissions = g.get("permissions").and_then(|v| v.as_str()).map(|s| s.to_string());
            let member_count = g.get("approximate_member_count").and_then(|v| v.as_u64()).map(|n| n as usize);
            if !id.is_empty() {
                let info = crate::models::DiscordGuildInfo {
                    id: id.clone(),
                    name,
                    icon,
                    owner,
                    member_count,
                    permissions,
                };
                list.push(info.clone());
                let mut rt = bot_runtime().write().unwrap();
                rt.cached_guilds.insert(id, info);
            }
        }
        if list.is_empty() {
            let rt = bot_runtime().read().unwrap();
            return Ok(rt.cached_guilds.values().cloned().collect());
        }
        Ok(list)
    }
    pub async fn fetch_channels(token: &str, guild_id: &str) -> Result<Vec<crate::models::DiscordChannelInfo>, String> {
        let client = Self::http_client();
        let url = format!("{}/guilds/{}/channels", DISCORD_API_BASE, guild_id);
        let resp = client
            .get(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord API error fetching channels: {}", err_txt));
        }
        let raw: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
        let mut list = Vec::new();
        for c in raw {
            let id = c.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let name = c.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let kind = c.get("type").and_then(|v| v.as_u64()).unwrap_or(0);
            let parent_id = c.get("parent_id").and_then(|v| v.as_str()).map(|s| s.to_string());
            let topic = c.get("topic").and_then(|v| v.as_str()).map(|s| s.to_string());
            let position = c.get("position").and_then(|v| v.as_i64());
            if !id.is_empty() {
                list.push(crate::models::DiscordChannelInfo {
                    id,
                    name,
                    guild_id: Some(guild_id.to_string()),
                    kind,
                    parent_id,
                    topic,
                    position,
                });
            }
        }
        Ok(list)
    }
    pub async fn fetch_members(token: &str, guild_id: &str) -> Result<Vec<crate::models::DiscordMemberInfo>, String> {
        let client = Self::http_client();
        let url = format!("{}/guilds/{}/members?limit=1000", DISCORD_API_BASE, guild_id);
        let resp = client
            .get(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord API error fetching members: {}", err_txt));
        }
        let raw: Vec<serde_json::Value> = resp.json().await.map_err(|e| e.to_string())?;
        let mut list = Vec::new();
        for m in raw {
            let user = m.get("user");
            let id = user.and_then(|u| u.get("id")).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let username = user.and_then(|u| u.get("username")).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let global_name = user.and_then(|u| u.get("global_name")).and_then(|v| v.as_str()).map(|s| s.to_string());
            let nickname = m.get("nick").and_then(|v| v.as_str()).map(|s| s.to_string());
            let avatar = user.and_then(|u| u.get("avatar")).and_then(|v| v.as_str()).map(|av| {
                format!("https://cdn.discordapp.com/avatars/{}/{}.png", id, av)
            });
            let bot = user.and_then(|u| u.get("bot")).and_then(|v| v.as_bool()).unwrap_or(false);
            let roles = m.get("roles").and_then(|v| v.as_array())
                .map(|arr| arr.iter().filter_map(|r| r.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            if !id.is_empty() {
                list.push(crate::models::DiscordMemberInfo {
                    id,
                    username,
                    global_name,
                    nickname,
                    avatar,
                    bot,
                    roles,
                });
            }
        }
        Ok(list)
    }
    pub async fn send_channel_message(token: &str, channel_id: &str, content: &str) -> Result<serde_json::Value, String> {
        let client = Self::http_client();
        let url = format!("{}/channels/{}/messages", DISCORD_API_BASE, channel_id);
        let payload = json!({ "content": content });
        let resp = client
            .post(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .json(&payload)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord API error: {}", err_txt));
        }
        resp.json().await.map_err(|e| e.to_string())
    }
    pub async fn send_channel_reply(
        token: &str,
        channel_id: &str,
        content: &str,
        reply_to_message_id: Option<&str>,
    ) -> Result<serde_json::Value, String> {
        let client = Self::http_client();
        let url = format!("{}/channels/{}/messages", DISCORD_API_BASE, channel_id);
        let mut payload = json!({ "content": content });
        if let Some(mid) = reply_to_message_id {
            if !mid.trim().is_empty() {
                payload["message_reference"] = json!({
                    "message_id": mid.trim(),
                    "fail_if_not_exists": false
                });
            }
        }
        let resp = client
            .post(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .json(&payload)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            if reply_to_message_id.is_some() {
                let fallback_payload = json!({ "content": content });
                if let Ok(f_resp) = client
                    .post(&url)
                    .header("Authorization", format!("Bot {}", token))
                    .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
                    .json(&fallback_payload)
                    .send()
                    .await
                {
                    if f_resp.status().is_success() {
                        return f_resp.json().await.map_err(|e| e.to_string());
                    }
                }
            }
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord API reply error: {}", err_txt));
        }
        resp.json().await.map_err(|e| e.to_string())
    }
    pub async fn send_interaction_followup(
        app_id: &str,
        interaction_token: &str,
        content: &str,
    ) -> Result<(), String> {
        let client = Self::http_client();
        let url = format!("{}/webhooks/{}/{}/messages/@original", DISCORD_API_BASE, app_id, interaction_token);
        let payload = json!({ "content": content });
        let resp = client
            .patch(&url)
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .json(&payload)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord interaction followup error: {}", err_txt));
        }
        Ok(())
    }
    pub async fn edit_channel_message(token: &str, channel_id: &str, message_id: &str, content: &str) -> Result<(), String> {
        let client = Self::http_client();
        let url = format!("{}/channels/{}/messages/{}", DISCORD_API_BASE, channel_id, message_id);
        let payload = json!({ "content": content });
        let resp = client
            .patch(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .json(&payload)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Discord API edit error: {}", err_txt));
        }
        Ok(())
    }
    pub async fn trigger_typing(token: &str, channel_id: &str) {
        let client = Self::http_client();
        let url = format!("{}/channels/{}/typing", DISCORD_API_BASE, channel_id);
        let _ = client
            .post(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .send()
            .await;
    }
    pub async fn register_slash_commands(token: &str, app_id: &str) -> Result<(), String> {
        let client = Self::http_client();
        let url = format!("{}/applications/{}/commands", DISCORD_API_BASE, app_id);
        let commands = json!([
            {
                "name": "ask",
                "description": "Ask the AI character a question or send a message",
                "options": [
                    {
                        "type": 3,
                        "name": "text",
                        "description": "Your message to the character",
                        "required": true
                    }
                ]
            },
            {
                "name": "character",
                "description": "Bind or switch character for this channel",
                "options": [
                    {
                        "type": 3,
                        "name": "name",
                        "description": "Character name to bind to this channel",
                        "required": true
                    }
                ]
            },
            {
                "name": "reset",
                "description": "Reset conversation memory and thread for this channel"
            },
            {
                "name": "status",
                "description": "Show Soul of Waifu bot status and bound character"
            },
            {
                "name": "help",
                "description": "Show commands and instructions for Soul of Waifu Discord bot"
            }
        ]);
        let resp = client
            .put(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .json(&commands)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            AppLogger::warn("discord_bot", &format!("[DiscordBot] Failed to register slash commands: {}", err_txt));
            return Err(err_txt);
        }
        AppLogger::info("discord_bot", "[DiscordBot] Slash commands successfully registered.");
        Ok(())
    }
    pub fn chats_dir() -> std::path::PathBuf {
        PathResolver::resolve_write("app/data/discord/chats")
    }
    pub fn channel_chat_path(channel_id: &str) -> std::path::PathBuf {
        let safe_id = channel_id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').collect::<String>();
        Self::chats_dir().join(format!("{}.json", safe_id))
    }
    pub fn append_channel_message(msg: crate::models::DiscordMessageRecord) -> Result<(), String> {
        let dir = Self::chats_dir();
        let _ = PathResolver::ensure_parent_dir(&dir.join("placeholder.txt"));
        let path = Self::channel_chat_path(&msg.channel_id);
        let mut list: Vec<crate::models::DiscordMessageRecord> = if path.exists() {
            if let Ok(content) = std::fs::read_to_string(&path) {
                serde_json::from_str(&content).unwrap_or_default()
            } else {
                Vec::new()
            }
        } else {
            Vec::new()
        };
        list.push(msg);
        if list.len() > 200 {
            let start = list.len() - 200;
            list = list[start..].to_vec();
        }
        if let Ok(json) = serde_json::to_string_pretty(&list) {
            let _ = std::fs::write(&path, json);
        }
        Ok(())
    }
    pub fn get_channel_history(channel_id: &str, limit: usize) -> Result<Vec<crate::models::DiscordMessageRecord>, String> {
        let path = Self::channel_chat_path(channel_id);
        if !path.exists() {
            return Ok(Vec::new());
        }
        let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let list: Vec<crate::models::DiscordMessageRecord> = serde_json::from_str(&content).map_err(|e| e.to_string())?;
        let max_lim = if limit == 0 { 50 } else { limit };
        if list.len() > max_lim {
            let start = list.len() - max_lim;
            Ok(list[start..].to_vec())
        } else {
            Ok(list)
        }
    }
    pub fn clear_channel_history(channel_id: &str) -> Result<(), String> {
        let path = Self::channel_chat_path(channel_id);
        if path.exists() {
            let _ = std::fs::remove_file(&path);
        }
        Ok(())
    }
    pub async fn fetch_channel_messages(
        token: &str,
        channel_id: &str,
        limit: usize,
    ) -> Result<Vec<crate::models::DiscordMessageRecord>, String> {
        let client = Self::http_client();
        let max_lim = if limit == 0 || limit > 100 { 50 } else { limit };
        let url = format!("{}/channels/{}/messages?limit={}", DISCORD_API_BASE, channel_id, max_lim);
        let resp = match client
            .get(&url)
            .header("Authorization", format!("Bot {}", token))
            .header("User-Agent", concat!("DiscordBot (https://github.com/jofizcd/Soul-of-Waifu, ", env!("CARGO_PKG_VERSION"), ")"))
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                AppLogger::warn("discord_bot", &format!("[DiscordBot] Failed to fetch messages for channel {}: {}", channel_id, e));
                return Self::get_channel_history(channel_id, max_lim);
            }
        };
        if !resp.status().is_success() {
            let err_txt = resp.text().await.unwrap_or_default();
            AppLogger::warn("discord_bot", &format!("[DiscordBot] Discord API error fetching messages for channel {}: {}", channel_id, err_txt));
            return Self::get_channel_history(channel_id, max_lim);
        }
        let raw: Vec<serde_json::Value> = match resp.json().await {
            Ok(v) => v,
            Err(_) => return Self::get_channel_history(channel_id, max_lim),
        };
        let mut records = Vec::new();
        for m in raw {
            let id = m.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let content = m.get("content").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let author = m.get("author");
            let author_id = author.and_then(|a| a.get("id")).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let author_name = author
                .and_then(|a| a.get("global_name").or_else(|| a.get("username")))
                .and_then(|v| v.as_str())
                .unwrap_or("DiscordUser")
                .to_string();
            let author_avatar = author.and_then(|a| a.get("avatar")).and_then(|v| v.as_str()).map(|av| {
                format!("https://cdn.discordapp.com/avatars/{}/{}.png", author_id, av)
            });
            let is_bot = author.and_then(|a| a.get("bot")).and_then(|v| v.as_bool()).unwrap_or(false);
            let ts = if let Some(iso) = m.get("timestamp").and_then(|v| v.as_str()) {
                chrono::DateTime::parse_from_rfc3339(iso)
                    .map(|dt| dt.timestamp_millis())
                    .unwrap_or_else(|_| chrono::Utc::now().timestamp_millis())
            } else {
                chrono::Utc::now().timestamp_millis()
            };
            if !id.is_empty() {
                records.push(crate::models::DiscordMessageRecord {
                    id,
                    channel_id: channel_id.to_string(),
                    guild_id: None,
                    author_id,
                    author_name,
                    author_avatar,
                    content,
                    is_bot,
                    character_name: None,
                    timestamp: ts,
                });
            }
        }
        records.reverse();
        if !records.is_empty() {
            let dir = Self::chats_dir();
            let _ = PathResolver::ensure_parent_dir(&dir.join("placeholder.txt"));
            let path = Self::channel_chat_path(channel_id);
            let _ = std::fs::write(&path, serde_json::to_string_pretty(&records).unwrap_or_default());
        } else {
            let local = Self::get_channel_history(channel_id, max_lim)?;
            if !local.is_empty() {
                return Ok(local);
            }
        }
        Ok(records)
    }
    pub fn start_bot(app_handle: AppHandle, token_override: Option<String>) -> Result<DiscordBotStatus, String> {
        let mut cfg = Self::get_config();
        if let Some(t) = token_override {
            if !t.trim().is_empty() {
                cfg.token = t.trim().to_string();
                let _ = Self::save_config(cfg.clone());
            }
        }
        let token = cfg.token.trim().to_string();
        if token.is_empty() {
            let err_status = DiscordBotStatus {
                state: "error".to_string(),
                bot_name: None,
                bot_id: None,
                guild_count: 0,
                error: Some("Discord bot token is missing. Please provide a token.".to_string()),
            };
            Self::set_status(Some(&app_handle), err_status.clone());
            return Ok(err_status);
        }
        Self::stop_bot_internal();
        let starting_status = DiscordBotStatus {
            state: "starting".to_string(),
            bot_name: None,
            bot_id: None,
            guild_count: 0,
            error: None,
        };
        Self::set_status(Some(&app_handle), starting_status.clone());
        let (shutdown_tx, mut shutdown_rx) = tokio::sync::broadcast::channel::<()>(1);
        {
            let mut rt = bot_runtime().write().unwrap();
            rt.shutdown_tx = Some(shutdown_tx);
        }
        let app_clone = app_handle.clone();
        let token_clone = token.clone();
        std::thread::Builder::new()
            .name("discord-bot-runtime".into())
            .spawn(move || {
                let rt = match tokio::runtime::Builder::new_multi_thread()
                    .enable_all()
                    .build()
                {
                    Ok(r) => r,
                    Err(e) => {
                        let err_msg = format!("Failed to initialize Tokio runtime for Discord bot: {}", e);
                        AppLogger::error("discord_bot", &err_msg);
                        Self::set_status(
                            Some(&app_clone),
                            DiscordBotStatus {
                                state: "error".to_string(),
                                bot_name: None,
                                bot_id: None,
                                guild_count: 0,
                                error: Some(err_msg),
                            },
                        );
                        return;
                    }
                };
                rt.block_on(async move {
                    tokio::select! {
                        _ = shutdown_rx.recv() => {
                            AppLogger::info("discord_bot", "[DiscordBot] Bot shutdown signal received.");
                        }
                        _ = Self::run_gateway_supervisor(app_clone, token_clone) => {
                            AppLogger::info("discord_bot", "[DiscordBot] Gateway loop terminated.");
                        }
                    }
                });
            })
            .map_err(|e| format!("Failed to spawn Discord bot runtime thread: {}", e))?;
        Ok(starting_status)
    }
    pub fn stop_bot(app_handle: Option<&AppHandle>) -> Result<(), String> {
        Self::stop_bot_internal();
        let stopped_status = DiscordBotStatus {
            state: "stopped".to_string(),
            bot_name: None,
            bot_id: None,
            guild_count: 0,
            error: None,
        };
        Self::set_status(app_handle, stopped_status);
        AppLogger::info("discord_bot", "[DiscordBot] Bot stopped by user request.");
        Ok(())
    }
    fn stop_bot_internal() {
        let mut rt = bot_runtime().write().unwrap();
        if let Some(tx) = rt.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
    async fn run_gateway_supervisor(app: AppHandle, token: String) {
        let mut backoff = 2u64;
        let mut resume_session: Option<String> = None;
        let mut resume_seq: Option<u64> = None;
        loop {
            let connected = Self::run_gateway_loop(app.clone(), token.clone(), &mut resume_session, &mut resume_seq).await;
            if connected {
                backoff = 2;
            }
            AppLogger::warn(
                "discord_bot",
                &format!("[DiscordBot] Gateway disconnected; reconnecting in {}s.", backoff),
            );
            tokio::time::sleep(std::time::Duration::from_secs(backoff)).await;
            backoff = (backoff * 2).min(60);
        }
    }
    async fn run_gateway_loop(
        app: AppHandle,
        token: String,
        resume_session: &mut Option<String>,
        resume_seq: &mut Option<u64>,
    ) -> bool {
        AppLogger::info("discord_bot", "[DiscordBot] Connecting to Discord Gateway...");
        let (ws_stream, _) = match connect_async(GATEWAY_URL).await {
            Ok(res) => res,
            Err(e) => {
                let err_msg = format!("Failed to connect to Discord Gateway: {}", e);
                AppLogger::error("discord_bot", &err_msg);
                Self::set_status(
                    Some(&app),
                    DiscordBotStatus {
                        state: "error".to_string(),
                        bot_name: None,
                        bot_id: None,
                        guild_count: 0,
                        error: Some(err_msg),
                    },
                );
                return false;
            }
        };
        let (mut write, mut read) = ws_stream.split();
        let mut heartbeat_interval_ms: u64 = 41250;
        let mut heartbeat_timer = Box::pin(sleep(Duration::from_millis(heartbeat_interval_ms)));
        let mut bot_user_id = String::new();
        let mut bot_user_name = String::new();
        let mut guild_count: usize = 0;
        let mut ever_ready = false;
        loop {
            tokio::select! {
                _ = &mut heartbeat_timer => {
                    let hb_payload = json!({
                        "op": 1,
                        "d": *resume_seq
                    });
                    if let Err(e) = write.send(Message::Text(hb_payload.to_string().into())).await {
                        AppLogger::warn("discord_bot", &format!("[DiscordBot] Heartbeat send failed: {}", e));
                        break;
                    }
                    heartbeat_timer = Box::pin(sleep(Duration::from_millis(heartbeat_interval_ms)));
                }
                msg_res = read.next() => {
                    let raw_msg = match msg_res {
                        Some(Ok(m)) => m,
                        Some(Err(e)) => {
                            AppLogger::warn("discord_bot", &format!("[DiscordBot] WS read error: {}", e));
                            break;
                        }
                        None => {
                            AppLogger::info("discord_bot", "[DiscordBot] Gateway connection closed.");
                            break;
                        }
                    };
                    let text = match raw_msg {
                        Message::Text(t) => t.to_string(),
                        Message::Close(frame) => {
                            AppLogger::info("discord_bot", &format!("[DiscordBot] Gateway closed with frame: {:?}", frame));
                            break;
                        }
                        _ => continue,
                    };
                    let payload: serde_json::Value = match serde_json::from_str(&text) {
                        Ok(v) => v,
                        Err(_) => continue,
                    };
                    let op = payload.get("op").and_then(|v| v.as_i64()).unwrap_or(-1);
                    if let Some(s) = payload.get("s").and_then(|v| v.as_u64()) {
                        *resume_seq = Some(s);
                    }
                    match op {
                        10 => {
                            if let Some(d) = payload.get("d") {
                                if let Some(hb) = d.get("heartbeat_interval").and_then(|v| v.as_u64()) {
                                    heartbeat_interval_ms = hb;
                                    heartbeat_timer = Box::pin(sleep(Duration::from_millis(heartbeat_interval_ms)));
                                }
                            }
                            let handshake = if let (Some(session_id), Some(seq)) = (resume_session.as_deref(), *resume_seq) {
                                json!({
                                    "op": 6,
                                    "d": {
                                        "token": token,
                                        "session_id": session_id,
                                        "seq": seq
                                    }
                                })
                            } else {
                                json!({
                                    "op": 2,
                                    "d": {
                                        "token": token,
                                        "intents": GATEWAY_INTENTS,
                                        "properties": {
                                            "os": "windows",
                                            "browser": "SoulOfWaifu",
                                            "device": "SoulOfWaifu"
                                        }
                                    }
                                })
                            };
                            if let Err(e) = write.send(Message::Text(handshake.to_string().into())).await {
                                AppLogger::error("discord_bot", &format!("[DiscordBot] Handshake failed: {}", e));
                                break;
                            }
                        }
                        11 => {
                        }
                        0 => {
                            let t = payload.get("t").and_then(|v| v.as_str()).unwrap_or("");
                            let d = payload.get("d").cloned().unwrap_or_default();
                            match t {
                                "READY" => {
                                    ever_ready = true;
                                    if let Some(sid) = d.get("session_id").and_then(|v| v.as_str()) {
                                        *resume_session = Some(sid.to_string());
                                    }
                                    if let Some(user) = d.get("user") {
                                        bot_user_id = user.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                        bot_user_name = user.get("username").and_then(|v| v.as_str()).unwrap_or("SoulBot").to_string();
                                    }
                                    if let Some(guilds) = d.get("guilds").and_then(|v| v.as_array()) {
                                        guild_count = guilds.len();
                                    }
                                    let running_status = DiscordBotStatus {
                                        state: "running".to_string(),
                                        bot_name: Some(bot_user_name.clone()),
                                        bot_id: Some(bot_user_id.clone()),
                                        guild_count,
                                        error: None,
                                    };
                                    Self::set_status(Some(&app), running_status);
                                    AppLogger::info("discord_bot", &format!("[DiscordBot] Logged in as {} ({}) in {} guilds", bot_user_name, bot_user_id, guild_count));
                                    let tok = token.clone();
                                    let app_id = bot_user_id.clone();
                                    tokio::spawn(async move {
                                        let _ = Self::register_slash_commands(&tok, &app_id).await;
                                    });
                                }
                                "RESUMED" => {
                                    ever_ready = true;
                                    AppLogger::info("discord_bot", "[DiscordBot] Gateway session resumed.");
                                }
                                "GUILD_CREATE" => {
                                    let gid = d.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                    let gname = d.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                    let gicon = d.get("icon").and_then(|v| v.as_str()).map(|ic| {
                                        format!("https://cdn.discordapp.com/icons/{}/{}.png", gid, ic)
                                    });
                                    let owner = d.get("owner").and_then(|v| v.as_bool()).unwrap_or(false);
                                    let member_count = d.get("member_count").and_then(|v| v.as_u64()).map(|n| n as usize);
                                    if !gid.is_empty() {
                                        let mut rt = bot_runtime().write().unwrap();
                                        rt.cached_guilds.insert(gid.clone(), crate::models::DiscordGuildInfo {
                                            id: gid,
                                            name: gname,
                                            icon: gicon,
                                            owner,
                                            member_count,
                                            permissions: None,
                                        });
                                        guild_count = rt.cached_guilds.len();
                                        rt.status.guild_count = guild_count;
                                        let st = rt.status.clone();
                                        drop(rt);
                                        Self::set_status(Some(&app), st);
                                    }
                                }
                                "MESSAGE_CREATE" => {
                                    Self::handle_message_create(&app, &token, &bot_user_id, &bot_user_name, d).await;
                                }
                                "INTERACTION_CREATE" => {
                                    Self::handle_interaction_create(&app, &token, d).await;
                                }
                                _ => {}
                            }
                        }
                        7 | 9 => {
                            AppLogger::warn("discord_bot", "[DiscordBot] Gateway requested reconnect.");
                            if op == 9 {
                                *resume_session = None;
                                *resume_seq = None;
                            }
                            break;
                        }
                        _ => {}
                    }
                }
            }
        }
        Self::set_status(
            Some(&app),
            DiscordBotStatus {
                state: "connecting".to_string(),
                bot_name: None,
                bot_id: None,
                guild_count: 0,
                error: None,
            },
        );
        ever_ready
    }
    async fn handle_message_create(
        app: &AppHandle,
        token: &str,
        bot_id: &str,
        _bot_name: &str,
        data: serde_json::Value,
    ) {
        let author = match data.get("author") {
            Some(a) => a,
            None => return,
        };
        if author.get("bot").and_then(|v| v.as_bool()).unwrap_or(false) {
            return;
        }
        let author_id = author.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let author_name = author.get("global_name")
            .or_else(|| author.get("username"))
            .and_then(|v| v.as_str())
            .unwrap_or("DiscordUser")
            .to_string();
        let channel_id = match data.get("channel_id").and_then(|v| v.as_str()) {
            Some(c) => c.to_string(),
            None => return,
        };
        let guild_id = data.get("guild_id").and_then(|v| v.as_str()).map(|s| s.to_string());
        let is_dm = guild_id.is_none();
        let raw_content = data.get("content").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let message_id = data.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let bot_mention_1 = format!("<@{}>", bot_id);
        let bot_mention_2 = format!("<@!{}>", bot_id);
        let is_mentioned = raw_content.contains(&bot_mention_1) || raw_content.contains(&bot_mention_2);
        if !is_dm && !is_mentioned {
            return;
        }
        let clean_content = raw_content
            .replace(&bot_mention_1, "")
            .replace(&bot_mention_2, "")
            .trim()
            .to_string();
        let config = Self::get_config();
        if !Self::is_allowed(&config, &author_id, guild_id.as_deref(), &channel_id) {
            AppLogger::info("discord_bot", &format!("[DiscordBot] Dropped message from unauthorized user {} in channel {}", author_id, channel_id));
            return;
        }
        let is_admin = config.allowed_user_ids.contains(&author_id);
        if !Self::check_and_update_cooldown(&author_id, config.cooldown_seconds, is_admin) {
            let _ = Self::send_channel_message(token, &channel_id, "*Slow down a bit — you're sending messages too fast.*").await;
            return;
        }
        let mut attachments = Vec::new();
        if let Some(att_array) = data.get("attachments").and_then(|v| v.as_array()) {
            for att in att_array {
                if let Some(url) = att.get("url").and_then(|v| v.as_str()) {
                    attachments.push(url.to_string());
                }
            }
        }
        let char_name = Self::resolve_character_for_channel(&channel_id);
        let author_avatar = author.get("avatar").and_then(|v| v.as_str()).map(|av| {
            format!("https://cdn.discordapp.com/avatars/{}/{}.png", author_id, av)
        });
        let record = crate::models::DiscordMessageRecord {
            id: message_id.clone(),
            channel_id: channel_id.clone(),
            guild_id: guild_id.clone(),
            author_id: author_id.clone(),
            author_name: author_name.clone(),
            author_avatar,
            content: clean_content.clone(),
            is_bot: false,
            character_name: None,
            timestamp: chrono::Utc::now().timestamp_millis(),
        };
        let _ = Self::append_channel_message(record);
        let event = DiscordIncomingEvent {
            channel_id: channel_id.clone(),
            guild_id,
            author_id,
            author_name,
            content: clean_content,
            message_id,
            is_dm,
            is_interaction: false,
            interaction_id: None,
            interaction_token: None,
            character_name: char_name,
            attachments,
        };
        Self::trigger_typing(token, &channel_id).await;
        let _ = app.emit(DISCORD_MESSAGE_EVENT, &event);
    }
    async fn handle_interaction_create(
        app: &AppHandle,
        _token: &str,
        data: serde_json::Value,
    ) {
        let interaction_id = match data.get("id").and_then(|v| v.as_str()) {
            Some(id) => id.to_string(),
            None => return,
        };
        let interaction_token = match data.get("token").and_then(|v| v.as_str()) {
            Some(t) => t.to_string(),
            None => return,
        };
        let channel_id = data.get("channel_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let guild_id = data.get("guild_id").and_then(|v| v.as_str()).map(|s| s.to_string());
        let is_dm = guild_id.is_none();
        let member_or_user = data.get("member").and_then(|m| m.get("user")).or_else(|| data.get("user"));
        let author_id = member_or_user.and_then(|u| u.get("id")).and_then(|v| v.as_str()).unwrap_or("").to_string();
        let author_name = member_or_user
            .and_then(|u| u.get("global_name").or_else(|| u.get("username")))
            .and_then(|v| v.as_str())
            .unwrap_or("User")
            .to_string();
        let cmd_data = match data.get("data") {
            Some(d) => d,
            None => return,
        };
        let cmd_name = cmd_data.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let client = Self::http_client();
        let callback_url = format!("{}/interactions/{}/{}/callback", DISCORD_API_BASE, interaction_id, interaction_token);
        let config = Self::get_config();
        if !Self::is_allowed(&config, &author_id, guild_id.as_deref(), &channel_id) {
            let resp_payload = json!({
                "type": 4,
                "data": {
                    "content": "*You are not permitted to use this bot.*",
                    "flags": 64
                }
            });
            let _ = client.post(&callback_url).json(&resp_payload).send().await;
            return;
        }
        match cmd_name {
            "help" => {
                let help_text = [
                    "**Soul of Waifu — Discord Bot Guide**",
                    "• `/ask <text>` — Send a message to the character in this channel",
                    "• `/character <name>` — Bind a specific character to this channel",
                    "• `/reset` — Clear conversation context for this channel",
                    "• `/status` — View current bot and character status",
                    "• Or simply mention `@BotName <your message>` in any channel or DM.",
                ].join("\n");
                let resp_payload = json!({
                    "type": 4,
                    "data": { "content": help_text, "flags": 64 }
                });
                let _ = client.post(&callback_url).json(&resp_payload).send().await;
            }
            "status" => {
                let bound_char = Self::resolve_character_for_channel(&channel_id);
                let char_display = if bound_char.is_empty() { "None (using default)".to_string() } else { bound_char };
                let st = Self::get_status();
                let status_text = format!(
                    "**Soul of Waifu Bot Status**\n• Status: `{}`\n• Connected Guilds: `{}`\n• Bound Character: `{}`",
                    st.state, st.guild_count, char_display
                );
                let resp_payload = json!({
                    "type": 4,
                    "data": { "content": status_text, "flags": 64 }
                });
                let _ = client.post(&callback_url).json(&resp_payload).send().await;
            }
            "character" => {
                let options = cmd_data.get("options").and_then(|v| v.as_array());
                let target_char = options
                    .and_then(|opts| opts.first())
                    .and_then(|opt| opt.get("value"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if target_char.is_empty() {
                    let resp_payload = json!({
                        "type": 4,
                        "data": { "content": "*Please specify a character name.*", "flags": 64 }
                    });
                    let _ = client.post(&callback_url).json(&resp_payload).send().await;
                    return;
                }
                let mut cfg = Self::get_config();
                cfg.channel_bindings.insert(channel_id.clone(), target_char.clone());
                let _ = Self::save_config(cfg);
                let resp_payload = json!({
                    "type": 4,
                    "data": {
                        "content": format!("*Successfully bound channel to character: **{}***.", target_char)
                    }
                });
                let _ = client.post(&callback_url).json(&resp_payload).send().await;
            }
            "reset" => {
                let _ = Self::clear_channel_history(&channel_id);
                let resp_payload = json!({
                    "type": 4,
                    "data": { "content": "*Conversation context for this channel has been reset.*" }
                });
                let _ = client.post(&callback_url).json(&resp_payload).send().await;
            }
            "ask" => {
                let defer_payload = json!({ "type": 5 });
                let _ = client.post(&callback_url).json(&defer_payload).send().await;
                let options = cmd_data.get("options").and_then(|v| v.as_array());
                let text_input = options
                    .and_then(|opts| opts.first())
                    .and_then(|opt| opt.get("value"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                let char_name = Self::resolve_character_for_channel(&channel_id);
                let author_avatar = member_or_user.and_then(|u| u.get("avatar")).and_then(|v| v.as_str()).map(|av| {
                    format!("https://cdn.discordapp.com/avatars/{}/{}.png", author_id, av)
                });
                let record = crate::models::DiscordMessageRecord {
                    id: interaction_id.clone(),
                    channel_id: channel_id.clone(),
                    guild_id: guild_id.clone(),
                    author_id: author_id.clone(),
                    author_name: author_name.clone(),
                    author_avatar,
                    content: text_input.clone(),
                    is_bot: false,
                    character_name: None,
                    timestamp: chrono::Utc::now().timestamp_millis(),
                };
                let _ = Self::append_channel_message(record);
                let event = DiscordIncomingEvent {
                    channel_id,
                    guild_id,
                    author_id,
                    author_name,
                    content: text_input,
                    message_id: String::new(),
                    is_dm,
                    is_interaction: true,
                    interaction_id: Some(interaction_id),
                    interaction_token: Some(interaction_token),
                    character_name: char_name,
                    attachments: Vec::new(),
                };
                let _ = app.emit(DISCORD_MESSAGE_EVENT, &event);
            }
            _ => {}
        }
    }
}
