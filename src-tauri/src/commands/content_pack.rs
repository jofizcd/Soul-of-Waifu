use tauri::AppHandle;
use crate::services::content_pack::{ContentPackService, ContentPackStatus};
use crate::services::AppLogger;

#[tauri::command]
pub fn get_content_pack_status() -> Result<ContentPackStatus, String> {
    Ok(ContentPackService::status())
}

#[tauri::command]
pub async fn download_content_pack(app: AppHandle) -> Result<String, String> {
    AppLogger::info("models", "Content pack download started.");
    let res = ContentPackService::download_pack(Some(app)).await;
    AppLogger::op_end("models", &res, |_| "Content pack download done.".to_string());
    res
}

#[tauri::command]
pub fn cancel_content_pack_download() -> Result<(), String> {
    ContentPackService::cancel_download()
}
