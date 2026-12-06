use tauri::AppHandle;
use crate::services::model_downloader::ModelDownloaderService;
use crate::services::AppLogger;
#[tauri::command]
pub async fn download_hf_model(
    app: AppHandle,
    repo: String,
    filename: String,
    models_dir: Option<String>,
) -> Result<String, String> {
    AppLogger::info("models", &format!("Model download started ({}/{}).", repo, AppLogger::base_name(&filename)));
    let res = ModelDownloaderService::download_hf_model(&repo, &filename, models_dir.as_deref(), Some(app)).await;
    AppLogger::op_end("models", &res, |_| format!("Model download done ({}/{}).", repo, AppLogger::base_name(&filename)));
    res
}
#[tauri::command]
pub fn cancel_hf_download() -> Result<(), String> {
    ModelDownloaderService::cancel_download()
}
#[tauri::command]
pub fn delete_local_model(full_path: String, models_dir: Option<String>) -> Result<(), String> {
    let res = ModelDownloaderService::delete_model(&full_path, models_dir.as_deref());
    AppLogger::op_end("models", &res, |_| format!("Model deleted ({}).", AppLogger::base_name(&full_path)));
    res
}
#[tauri::command]
pub fn open_models_dir(app: AppHandle, path: Option<String>) -> Result<String, String> {
    ModelDownloaderService::open_models_dir(app, path.as_deref())
}
