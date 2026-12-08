use crate::models::{SharedLorebooksResult, SharedScenesResult, SoulRegistryResult};
use crate::services::gateway::GatewayService;
use crate::services::AppLogger;
#[tauri::command]
pub async fn search_charavault(
    lorebooks: bool,
    query: String,
    offset: u32,
) -> Result<serde_json::Value, String> {
    let path = if lorebooks { "lorebooks" } else { "cards" };
    let mut url = reqwest::Url::parse(&format!("https://charavault.net/api/{path}"))
        .map_err(|e| e.to_string())?;
    {
        let mut params = url.query_pairs_mut();
        params.append_pair("limit", "24").append_pair("offset", &offset.to_string());
        if !query.trim().is_empty() {
            params.append_pair("q", query.trim());
        }
        params.append_pair("nsfw", "false");
    }
    reqwest::Client::builder()
        .user_agent(concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
        .timeout(std::time::Duration::from_secs(20))
        .build().map_err(|e| e.to_string())?
        .get(url).send().await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|e| format!("CharaVault search failed: {e}"))?
        .json().await.map_err(|e| format!("Invalid CharaVault search response: {e}"))
}
#[tauri::command]
pub async fn get_soul_registry(force_refresh: bool) -> Result<SoulRegistryResult, String> {
    let res = GatewayService::get_soul_registry(force_refresh).await;
    AppLogger::op_end(
        "gateway",
        &res.as_ref().map(|v| v.characters.len()),
        |n| format!("Character registry loaded ({} entries{}).", n, if force_refresh { ", refreshed" } else { "" }),
    );
    res
}
#[tauri::command]
pub async fn get_lorebooks_registry(force_refresh: bool) -> Result<SharedLorebooksResult, String> {
    let res = GatewayService::get_lorebooks_registry(force_refresh).await;
    AppLogger::op_end(
        "gateway",
        &res.as_ref().map(|v| v.lorebooks.len()),
        |n| format!("Lorebook registry loaded ({} entries).", n),
    );
    res
}
#[tauri::command]
pub async fn get_scenes_registry(force_refresh: bool) -> Result<SharedScenesResult, String> {
    let res = GatewayService::get_scenes_registry(force_refresh).await;
    AppLogger::op_end(
        "gateway",
        &res.as_ref().map(|v| v.scenes.len()),
        |n| format!("Scene registry loaded ({} entries).", n),
    );
    res
}
#[tauri::command]
pub async fn download_gateway_bytes(url: String) -> Result<Vec<u8>, String> {
    let res = GatewayService::download_gateway_bytes(&url).await;
    AppLogger::op_end(
        "gateway",
        &res.as_ref().map(|b| b.len()),
        |n| format!("Hub download done (host {}, {} bytes).", AppLogger::host_of(&url), n),
    );
    res
}
