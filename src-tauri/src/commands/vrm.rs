use crate::models::VrmServerStatus;
use crate::services::vrm_server::VrmServerService;
use crate::services::AppLogger;
#[tauri::command]
pub fn vrm_server_start(preferred_port: Option<u16>) -> Result<VrmServerStatus, String> {
    let res = VrmServerService::start_server(preferred_port);
    AppLogger::op_end("vrm", &res.as_ref().map(|_| ()), |_| "VRM model server started.".to_string());
    res
}
#[tauri::command]
pub fn vrm_server_stop() -> Result<(), String> {
    let res = VrmServerService::stop_server();
    AppLogger::op_end("vrm", &res, |_| "VRM model server stopped.".to_string());
    res
}
#[tauri::command]
pub fn vrm_server_get_status() -> Result<VrmServerStatus, String> {
    VrmServerService::get_status()
}
#[tauri::command]
pub fn vrm_get_model_url(model_rel_path: String) -> Result<String, String> {
    VrmServerService::get_model_url(&model_rel_path)
}
