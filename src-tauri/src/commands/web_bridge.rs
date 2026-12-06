use crate::services::web_bridge::{WebBridgeService, WebServerStatus};
use crate::services::AppLogger;
#[tauri::command]
pub async fn toggle_web_server(app: tauri::AppHandle, enabled: bool, port: Option<u16>) -> Result<WebServerStatus, String> {
    let res = WebBridgeService::toggle_server(Some(app), enabled, port).await;
    AppLogger::op_end(
        "web",
        &res.as_ref().map(|s| s.port),
        |port| format!("Phone web server {} (port {}).", if enabled { "started" } else { "stopped" }, port),
    );
    res
}
#[tauri::command]
pub fn get_web_server_status() -> Result<WebServerStatus, String> {
    WebBridgeService::get_status()
}
#[tauri::command]
pub fn regenerate_web_server_token() -> Result<WebServerStatus, String> {
    WebBridgeService::regenerate_token()
}
#[tauri::command]
pub async fn open_in_browser(app: tauri::AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn broadcast_web_bridge_event(event_type: String, data: serde_json::Value) -> Result<(), String> {
    WebBridgeService::broadcast_event(&event_type, data);
    Ok(())
}
