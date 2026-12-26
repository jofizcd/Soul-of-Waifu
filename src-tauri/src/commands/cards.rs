use crate::models::{BotbooruAuthResult, BotbooruTagItem, ChubSearchResult, ChubTagItem};
use crate::services::{CardsService, StagePackage};
use crate::services::AppLogger;
#[tauri::command]
pub async fn import_png_card(file_path: String) -> Result<serde_json::Value, String> {
    let res = CardsService::import_png_card(&file_path);
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|_| ()),
        |_| format!("Character card imported ({}).", AppLogger::base_name(&file_path)),
    );
    res
}
#[tauri::command]
pub async fn import_card_file(file_path: String) -> Result<serde_json::Value, String> {
    let res = CardsService::import_card_file(&file_path);
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|_| ()),
        |_| format!("Character card imported ({}).", AppLogger::base_name(&file_path)),
    );
    res
}
#[tauri::command]
pub async fn export_png_card(char_name: String, target_path: String) -> Result<String, String> {
    let res = CardsService::export_png_card(&char_name, &target_path);
    AppLogger::op_end("cards", &res, |p| format!("Character card exported ({}).", AppLogger::base_name(p)));
    res
}
#[tauri::command]
pub async fn import_soul_stage(file_path: String) -> Result<StagePackage, String> {
    let res = CardsService::import_soul_stage(&file_path);
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|_| ()),
        |_| format!("Soul Stage imported ({}).", AppLogger::base_name(&file_path)),
    );
    res
}
#[tauri::command]
pub async fn export_soul_stage(
    scene_json: String,
    session_json: Option<String>,
    target_path: String,
) -> Result<String, String> {
    let res = CardsService::export_soul_stage(&scene_json, session_json.as_deref(), &target_path);
    AppLogger::op_end("cards", &res, |p| format!("Soul Stage exported ({}).", AppLogger::base_name(p)));
    res
}
#[tauri::command]
pub async fn search_chub_cards(
    query: String,
    page: u32,
    nsfw: bool,
    sort: Option<String>,
    topics: Option<String>,
    exclude_topics: Option<String>,
) -> Result<ChubSearchResult, String> {
    AppLogger::info("cards", &format!("Hub search started ({} chars, page {}).", query.chars().count(), page));
    let res = CardsService::search_chub_cards(
        &query,
        page,
        nsfw,
        &sort.unwrap_or_default(),
        &topics.unwrap_or_default(),
        &exclude_topics.unwrap_or_default(),
    )
    .await;
    AppLogger::op_err("cards", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn search_chub_tags(query: String, limit: Option<u32>) -> Result<Vec<ChubTagItem>, String> {
    let res = CardsService::search_chub_tags(&query, limit.unwrap_or(30)).await;
    AppLogger::op_err("cards", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn download_chub_card(full_path: String) -> Result<Vec<u8>, String> {
    let res = CardsService::download_chub_card(&full_path)
        .await
        .map(|dl| dl.png_bytes);
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|b| b.len()),
        |n| format!("Hub card downloaded ({} bytes).", n),
    );
    res
}
#[tauri::command]
pub async fn search_botbooru_lorebooks(
    query: String,
    page: u32,
    nsfw: bool,
    sort: Option<String>,
) -> Result<serde_json::Value, String> {
    AppLogger::info("cards", &format!("Botbooru lorebook search started ({} chars, page {}).", query.chars().count(), page));
    let res = CardsService::search_botbooru_lorebooks(
        &query,
        page,
        nsfw,
        &sort.unwrap_or_default(),
    )
    .await;
    AppLogger::op_err("cards", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn download_botbooru_lorebook(number: u64) -> Result<Vec<u8>, String> {
    let res = CardsService::download_botbooru_lorebook(number).await;
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|b| b.len()),
        |n| format!("Botbooru lorebook downloaded ({} bytes).", n),
    );
    res
}
#[tauri::command]
pub async fn search_botbooru_cards(
    query: String,
    page: u32,
    nsfw: bool,
    nsfl: bool,
    sort: Option<String>,
    tag: Option<String>,
    exclude_tags: Option<String>,
    token: Option<String>,
    time_window: Option<String>,
    curated_sort: Option<String>,
) -> Result<serde_json::Value, String> {
    AppLogger::info("cards", &format!("Botbooru search started ({} chars, page {}).", query.chars().count(), page));
    let res = CardsService::search_botbooru_cards(
        &query,
        page,
        nsfw,
        nsfl,
        &sort.unwrap_or_default(),
        &tag.unwrap_or_default(),
        &exclude_tags.unwrap_or_default(),
        &token.unwrap_or_default(),
        &time_window.unwrap_or_default(),
        &curated_sort.unwrap_or_default(),
    )
    .await;
    AppLogger::op_err("cards", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn search_botbooru_tags(
    query: String,
    limit: Option<u32>,
    include_nsfw: Option<bool>,
) -> Result<Vec<BotbooruTagItem>, String> {
    let res = CardsService::search_botbooru_tags(
        &query,
        limit.unwrap_or(30),
        include_nsfw.unwrap_or(false),
    )
    .await;
    AppLogger::op_err("cards", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn botbooru_me(token: String) -> Result<BotbooruAuthResult, String> {
    CardsService::botbooru_me(&token).await
}
#[tauri::command]
pub async fn botbooru_set_show_nsfw(token: String, enabled: bool) -> Result<BotbooruAuthResult, String> {
    CardsService::botbooru_set_show_nsfw(&token, enabled).await
}
#[tauri::command]
pub async fn import_card_from_url(url: String) -> Result<serde_json::Value, String> {
    let res = CardsService::import_card_from_url(&url).await;
    AppLogger::op_end(
        "cards",
        &res.as_ref().map(|_| ()),
        |_| format!("Card imported from URL (host {}).", AppLogger::host_of(&url)),
    );
    res
}
