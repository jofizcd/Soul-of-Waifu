use crate::services::app_logger::AppLogger;
#[tauri::command]
pub fn get_app_logs(lines: Option<usize>) -> Result<Vec<String>, String> {
    Ok(AppLogger::tail(lines.unwrap_or(300)))
}
#[tauri::command]
pub fn get_logs_dir() -> Result<String, String> {
    Ok(AppLogger::dir().to_string_lossy().to_string())
}
#[tauri::command]
pub fn open_logs_dir() -> Result<String, String> {
    AppLogger::open_dir()
}
#[tauri::command]
pub fn clear_app_logs() -> Result<String, String> {
    AppLogger::clear()
}
#[tauri::command]
pub fn append_frontend_log(level: String, target: String, message: String) -> Result<(), String> {
    let lvl = match level.to_uppercase().as_str() {
        "ERROR" | "ERR" => "ERROR",
        "WARN" | "WARNING" => "WARNING",
        "DEBUG" => "DEBUG",
        _ => "INFO",
    };
    AppLogger::log(lvl, &format!("frontend:{}", target), &message);
    Ok(())
}
