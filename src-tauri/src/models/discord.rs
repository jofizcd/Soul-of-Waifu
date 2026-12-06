use std::collections::HashMap;
use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordRpcPayload {
    pub state: String,
    pub details: String,
    pub char_name: Option<String>,
    pub mode: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordBotConfig {
    pub token: String,
    pub auto_start: bool,
    pub allowed_user_ids: Vec<String>,
    pub allowed_guild_ids: Vec<String>,
    pub allowed_channel_ids: Vec<String>,
    pub cooldown_seconds: u64,
    pub default_character: String,
    pub channel_bindings: HashMap<String, String>,
}
impl Default for DiscordBotConfig {
    fn default() -> Self {
        Self {
            token: String::new(),
            auto_start: false,
            allowed_user_ids: Vec::new(),
            allowed_guild_ids: Vec::new(),
            allowed_channel_ids: Vec::new(),
            cooldown_seconds: 5,
            default_character: String::new(),
            channel_bindings: HashMap::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordBotStatus {
    pub state: String,
    pub bot_name: Option<String>,
    pub bot_id: Option<String>,
    pub guild_count: usize,
    pub error: Option<String>,
}
impl Default for DiscordBotStatus {
    fn default() -> Self {
        Self {
            state: "stopped".to_string(),
            bot_name: None,
            bot_id: None,
            guild_count: 0,
            error: None,
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordChannelBinding {
    pub channel_id: String,
    pub character_name: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordIncomingEvent {
    pub channel_id: String,
    pub guild_id: Option<String>,
    pub author_id: String,
    pub author_name: String,
    pub content: String,
    pub message_id: String,
    pub is_dm: bool,
    pub is_interaction: bool,
    pub interaction_id: Option<String>,
    pub interaction_token: Option<String>,
    pub character_name: String,
    pub attachments: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiscordGuildInfo {
    pub id: String,
    pub name: String,
    pub icon: Option<String>,
    pub owner: bool,
    pub member_count: Option<usize>,
    pub permissions: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiscordChannelInfo {
    pub id: String,
    pub name: String,
    pub guild_id: Option<String>,
    pub kind: u64,
    pub parent_id: Option<String>,
    pub topic: Option<String>,
    pub position: Option<i64>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiscordMemberInfo {
    pub id: String,
    pub username: String,
    pub global_name: Option<String>,
    pub nickname: Option<String>,
    pub avatar: Option<String>,
    pub bot: bool,
    pub roles: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordMessageRecord {
    pub id: String,
    pub channel_id: String,
    pub guild_id: Option<String>,
    pub author_id: String,
    pub author_name: String,
    pub author_avatar: Option<String>,
    pub content: String,
    pub is_bot: bool,
    pub character_name: Option<String>,
    pub timestamp: i64,
}
