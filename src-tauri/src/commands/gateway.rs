use crate::models::{SharedLorebooksResult, SharedScenesResult, SoulRegistryResult};
use crate::services::gateway::GatewayService;
use crate::services::AppLogger;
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
