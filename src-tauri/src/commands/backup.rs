use crate::models::{RestoreResult, SafetySnapshotItem};
use crate::services::backup::{BackupService, PackInspection};
use crate::services::AppLogger;
#[tauri::command]
pub fn create_backup(target_path: String, groups: Vec<String>) -> Result<String, String> {
    let res = BackupService::create_backup(&target_path, &groups);
    AppLogger::op_err("backup", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub fn restore_backup(archive_path: String) -> Result<RestoreResult, String> {
    let res = BackupService::restore_backup(&archive_path);
    AppLogger::op_err("backup", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub fn list_backups() -> Result<Vec<SafetySnapshotItem>, String> {
    Ok(BackupService::list_snapshots())
}
#[tauri::command]
pub fn list_safety_snapshots() -> Result<Vec<SafetySnapshotItem>, String> {
    Ok(BackupService::list_snapshots())
}
#[tauri::command]
pub fn inspect_pack(archive_path: String) -> Result<PackInspection, String> {
    let res = BackupService::inspect_pack(&archive_path);
    AppLogger::op_err("backup", &res.as_ref().map(|_| ()));
    res
}
#[tauri::command]
pub fn rollback_snapshot(snapshot_path: String) -> Result<(), String> {
    let res = BackupService::restore_backup(&snapshot_path);
    AppLogger::op_err("backup", &res.as_ref().map(|_| ()));
    res.map(|_| ())
}
#[tauri::command]
pub fn delete_safety_snapshot(snapshot_path: String) -> Result<(), String> {
    let res = BackupService::delete_snapshot(&snapshot_path);
    AppLogger::op_err("backup", &res);
    res
}
#[tauri::command]
pub fn relaunch_app(app: tauri::AppHandle) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Err("Dev build: in-app restart is disabled under `pnpm tauri dev` — the dev server that serves the frontend belongs to that dev session and dies with it, so a restarted window would only show a localhost error page. Stop the dev session (Ctrl+C) and start it again; in production builds (bundled frontend) in-app restart works.".to_string());
    }
    let exe = std::env::current_exe().map_err(|e| format!("Cannot locate app binary: {}", e))?;
    crate::services::AppLogger::info("backup", &format!("Relaunching app from {}.", exe.display()));
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new(&exe)
            .args(std::env::args_os().skip(1))
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| {
                format!(
                    "Cannot start new app process ({}): {}. Close and reopen the app manually, otherwise restored files will be overwritten.",
                    exe.display(),
                    e
                )
            })?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::process::Command::new(&exe)
            .args(std::env::args_os().skip(1))
            .spawn()
            .map_err(|e| format!("Cannot start new app process ({}): {}", exe.display(), e))?;
    }
    app.cleanup_before_exit();
    std::process::exit(0);
}
