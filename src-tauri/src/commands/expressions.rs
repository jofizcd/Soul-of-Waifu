use crate::services::expressions::{
    ExpressionsService, VisualModelEntry, EMOTION_IMAGES_DIR, SOWLIVE_MODELS_DIR, VRM_MODELS_DIR,
};
use crate::services::AppLogger;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
pub fn resolve_emotion_image(folder: String, emotion: String) -> Result<Option<String>, String> {
    Ok(ExpressionsService::read_emotion_image_data_url(&folder, &emotion))
}

#[tauri::command]
pub fn list_vrm_models() -> Result<Vec<VisualModelEntry>, String> {
    Ok(ExpressionsService::list_vrm_models())
}

#[tauri::command]
pub fn list_sowlive_models() -> Result<Vec<VisualModelEntry>, String> {
    Ok(ExpressionsService::list_sowlive_models())
}

#[tauri::command]
pub fn delete_sowlive_model(path: String) -> Result<(), String> {
    AppLogger::info("sowlive", &format!("delete model: {path}"));
    ExpressionsService::delete_sowlive_model(&path)
}

#[tauri::command]
pub fn list_emotion_image_folders() -> Result<Vec<VisualModelEntry>, String> {
    Ok(ExpressionsService::list_emotion_image_folders())
}

#[tauri::command]
pub fn list_background_images() -> Result<Vec<VisualModelEntry>, String> {
    Ok(ExpressionsService::list_background_images())
}

#[tauri::command]
pub async fn detect_emotion(text: String) -> Result<String, String> {
    let res = tokio::task::spawn_blocking(move || {
        ExpressionsService::detect_emotion(&text)
    })
    .await
    .map_err(|e| e.to_string());
    AppLogger::op_err("visual", &res.as_ref().map(|_| ()));
    res
}

#[tauri::command]
pub async fn open_visual_models_folder(app: AppHandle, kind: Option<String>) -> Result<(), String> {
    let target = match kind.as_deref() {
        Some("images") => EMOTION_IMAGES_DIR,
        Some("sowlive") => SOWLIVE_MODELS_DIR,
        Some("vrm") | _ => VRM_MODELS_DIR,
    };
    let dir = crate::services::path_resolver::PathResolver::resolve_write(target);
    let _ = std::fs::create_dir_all(&dir);
    AppLogger::info(
        "visual",
        &format!("open_visual_models_folder: kind={kind:?} target={target} path={}", dir.display()),
    );
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Cannot open folder: {e}"))?;
    Ok(())
}
