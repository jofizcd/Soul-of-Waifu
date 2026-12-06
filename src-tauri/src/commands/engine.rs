use std::collections::HashMap;
use tauri::AppHandle;
use crate::services::engine_updater::{EngineStatus, EngineUpdateInfo, EngineUpdaterService};
use crate::services::AppLogger;
#[tauri::command]
pub fn get_engine_versions() -> Result<HashMap<String, String>, String> {
    Ok(EngineUpdaterService::get_versions())
}
#[tauri::command]
pub fn get_engine_status() -> Result<HashMap<String, EngineStatus>, String> {
    Ok(EngineUpdaterService::engine_statuses())
}
#[tauri::command]
pub async fn check_engine_update(backend: String, variant: Option<String>) -> Result<EngineUpdateInfo, String> {
    let res = EngineUpdaterService::check_update_with_variant(&backend, variant.as_deref()).await;
    AppLogger::op_err("updater", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub async fn update_engine(app: AppHandle, backend: String, variant: Option<String>) -> Result<String, String> {
    AppLogger::info("updater", &format!("Engine update started (backend {}, variant {:?}).", backend, variant));
    let res = EngineUpdaterService::update_engine_with_variant(&backend, variant.as_deref(), Some(app)).await;
    AppLogger::op_end("updater", &res, |_| format!("Engine update done (backend {}).", backend));
    res
}
