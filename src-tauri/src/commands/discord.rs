use std::collections::HashMap;
use tauri::AppHandle;
use crate::models::{
    DiscordBotConfig, DiscordBotStatus, DiscordChannelInfo, DiscordGuildInfo,
    DiscordMemberInfo, DiscordMessageRecord,
};
use crate::services::discord::DiscordRpcService;
use crate::services::discord_bot::DiscordBotService;
use crate::services::AppLogger;
#[tauri::command]
pub fn update_discord_rpc(
    state: String,
    details: String,
    char_name: Option<String>,
    mode: Option<String>,
) -> Result<(), String> {
    let res = DiscordRpcService::update_presence(&state, &details, char_name.as_deref(), mode.as_deref());
    AppLogger::op_err("discord_rpc", &res);
    res
}
#[tauri::command]
pub fn clear_discord_rpc() -> Result<(), String> {
    let res = DiscordRpcService::clear_presence();
    AppLogger::op_err("clear_discord_rpc", &res);
    res
}
#[tauri::command]
pub fn start_discord_bot(app: AppHandle, token: Option<String>) -> Result<DiscordBotStatus, String> {
    let res = DiscordBotService::start_bot(app, token);
    AppLogger::op_err("start_discord_bot", &res);
    res
}
#[tauri::command]
pub fn stop_discord_bot(app: AppHandle) -> Result<(), String> {
    let res = DiscordBotService::stop_bot(Some(&app));
    AppLogger::op_err("stop_discord_bot", &res);
    res
}
#[tauri::command]
pub fn get_discord_bot_status() -> Result<DiscordBotStatus, String> {
    Ok(DiscordBotService::get_status())
}
#[tauri::command]
pub fn get_discord_bot_config() -> Result<DiscordBotConfig, String> {
    Ok(DiscordBotService::get_config())
}
#[tauri::command]
pub fn save_discord_bot_config(config: DiscordBotConfig) -> Result<(), String> {
    let res = DiscordBotService::save_config(config);
    AppLogger::op_err("save_discord_bot_config", &res);
    res
}
#[tauri::command]
pub fn get_discord_bindings() -> Result<HashMap<String, String>, String> {
    Ok(DiscordBotService::get_bindings())
}
#[tauri::command]
pub fn save_discord_bindings(bindings: HashMap<String, String>) -> Result<(), String> {
    let res = DiscordBotService::save_bindings(bindings);
    AppLogger::op_err("save_discord_bindings", &res);
    res
}
#[tauri::command]
pub async fn fetch_discord_guilds(token: Option<String>) -> Result<Vec<DiscordGuildInfo>, String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    if tok.trim().is_empty() {
        return Ok(Vec::new());
    }
    DiscordBotService::fetch_guilds(tok.trim()).await
}
#[tauri::command]
pub async fn fetch_discord_channels(token: Option<String>, guild_id: String) -> Result<Vec<DiscordChannelInfo>, String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    if tok.trim().is_empty() || guild_id.trim().is_empty() {
        return Ok(Vec::new());
    }
    DiscordBotService::fetch_channels(tok.trim(), guild_id.trim()).await
}
#[tauri::command]
pub async fn fetch_discord_members(token: Option<String>, guild_id: String) -> Result<Vec<DiscordMemberInfo>, String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    if tok.trim().is_empty() || guild_id.trim().is_empty() {
        return Ok(Vec::new());
    }
    DiscordBotService::fetch_members(tok.trim(), guild_id.trim()).await
}
#[tauri::command]
pub fn get_discord_channel_history(channel_id: String, limit: Option<usize>) -> Result<Vec<DiscordMessageRecord>, String> {
    DiscordBotService::get_channel_history(&channel_id, limit.unwrap_or(50))
}
#[tauri::command]
pub async fn fetch_discord_channel_messages(
    token: Option<String>,
    channel_id: String,
    limit: Option<usize>,
) -> Result<Vec<DiscordMessageRecord>, String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    let lim = limit.unwrap_or(50);
    if tok.trim().is_empty() || channel_id.trim().is_empty() {
        return DiscordBotService::get_channel_history(&channel_id, lim);
    }
    DiscordBotService::fetch_channel_messages(tok.trim(), channel_id.trim(), lim).await
}
#[tauri::command]
pub fn clear_discord_channel_history(channel_id: String) -> Result<(), String> {
    DiscordBotService::clear_channel_history(&channel_id)
}
#[tauri::command]
pub async fn trigger_discord_typing(token: Option<String>, channel_id: String) -> Result<(), String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    if !tok.trim().is_empty() && !channel_id.trim().is_empty() {
        DiscordBotService::trigger_typing(tok.trim(), channel_id.trim()).await;
    }
    Ok(())
}
#[tauri::command]
pub async fn send_discord_manual_message(
    token: Option<String>,
    channel_id: String,
    content: String,
    character_name: Option<String>,
) -> Result<(), String> {
    let tok = token
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| DiscordBotService::get_config().token);
    if tok.trim().is_empty() || channel_id.trim().is_empty() || content.trim().is_empty() {
        return Ok(());
    }
    let parts = DiscordBotService::split_discord_message(&content, 2000);
    for part in &parts {
        let _ = DiscordBotService::send_channel_message(tok.trim(), channel_id.trim(), part).await?;
    }
    let bot_status = DiscordBotService::get_status();
    let author_name = character_name.unwrap_or_else(|| bot_status.bot_name.unwrap_or_else(|| "Soul of Waifu".to_string()));
    let record = DiscordMessageRecord {
        id: uuid::Uuid::new_v4().to_string(),
        channel_id: channel_id.clone(),
        guild_id: None,
        author_id: bot_status.bot_id.unwrap_or_default(),
        author_name,
        author_avatar: None,
        content,
        is_bot: true,
        character_name: None,
        timestamp: chrono::Utc::now().timestamp_millis(),
    };
    let _ = DiscordBotService::append_channel_message(record);
    Ok(())
}
#[tauri::command]
pub async fn send_discord_reply(
    token: String,
    channel_id: String,
    content: String,
    reply_to_message_id: Option<String>,
    is_interaction: Option<bool>,
    interaction_token: Option<String>,
    character_name: Option<String>,
) -> Result<(), String> {
    let parts = DiscordBotService::split_discord_message(&content, 2000);
    if parts.is_empty() {
        return Ok(());
    }
    let bot_status = DiscordBotService::get_status();
    let bot_app_id = bot_status.bot_id.unwrap_or_default();
    if is_interaction.unwrap_or(false) && interaction_token.is_some() && !bot_app_id.is_empty() {
        let int_tok = interaction_token.unwrap();
        let _ = DiscordBotService::send_interaction_followup(&bot_app_id, &int_tok, &parts[0]).await;
        for part in parts.iter().skip(1) {
            let _ = DiscordBotService::send_channel_reply(&token, &channel_id, part, None).await;
        }
    } else {
        let _ = DiscordBotService::send_channel_reply(
            &token,
            &channel_id,
            &parts[0],
            reply_to_message_id.as_deref(),
        ).await;
        for part in parts.iter().skip(1) {
            let _ = DiscordBotService::send_channel_reply(&token, &channel_id, part, None).await;
        }
    }
    let record = DiscordMessageRecord {
        id: uuid::Uuid::new_v4().to_string(),
        channel_id: channel_id.clone(),
        guild_id: None,
        author_id: bot_app_id,
        author_name: character_name.clone().unwrap_or_else(|| "Soul of Waifu".to_string()),
        author_avatar: None,
        content: content.clone(),
        is_bot: true,
        character_name,
        timestamp: chrono::Utc::now().timestamp_millis(),
    };
    let _ = DiscordBotService::append_channel_message(record);
    Ok(())
}
