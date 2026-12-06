use crate::models::{AmbientStatus, AmbientTrackInfo};
use crate::services::ambient::AmbientService;
use crate::services::AppLogger;
#[tauri::command]
pub fn ambient_play(track_name: String, volume: Option<f32>) -> Result<(), String> {
    let res = AmbientService::play(&track_name, volume);
    AppLogger::op_end("ambient", &res, |_| format!("Ambient track started ({}).", track_name));
    res
}
#[tauri::command]
pub fn ambient_stop() -> Result<(), String> {
    let res = AmbientService::stop();
    AppLogger::op_end("ambient", &res, |_| "Ambient playback stopped.".to_string());
    res
}
#[tauri::command]
pub fn ambient_set_volume(volume: f32) -> Result<(), String> {
    AmbientService::set_volume(volume)
}
#[tauri::command]
pub fn ambient_set_output(device: String) -> Result<(), String> {
    let res = AmbientService::set_output(&device);
    AppLogger::op_end("ambient", &res, |_| format!("Ambient output routed ({}).", device));
    res
}
#[tauri::command]
pub fn ambient_list_tracks() -> Result<Vec<AmbientTrackInfo>, String> {
    Ok(AmbientService::list_tracks())
}
#[tauri::command]
pub fn ambient_get_status() -> Result<AmbientStatus, String> {
    AmbientService::get_status()
}
