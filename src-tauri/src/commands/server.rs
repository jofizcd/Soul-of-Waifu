use tauri::AppHandle;
use crate::models::{LocalGgufModelItem, LocalServerStatus, SystemGpuInfo, SystemHardwareInfo};
use crate::services::benchmark::{BenchmarkService, BenchResult};
use crate::services::local_server::LocalServerService;
use crate::services::AppLogger;
#[tauri::command]
pub async fn scan_local_models(models_dir: Option<String>) -> Result<Vec<LocalGgufModelItem>, String> {
    tokio::task::spawn_blocking(move || {
        Ok(LocalServerService::scan_local_models_in(models_dir.as_deref()))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn start_local_server(
    app: AppHandle,
    config: crate::models::LocalServerLaunchConfig,
) -> Result<LocalServerStatus, String> {
    AppLogger::info("server", "Local LLM server start requested.");
    let res = LocalServerService::start_server(&config, Some(app)).await;
    AppLogger::op_end("server", &res.as_ref().map(|s| s.port), |port| {
        format!("Local LLM server starting (port {}).", port)
    });
    res
}
#[tauri::command]
pub async fn stop_local_server() -> Result<(), String> {
    let res = LocalServerService::stop_server().await;
    AppLogger::op_end("server", &res, |_| "Local LLM server stopped.".to_string());
    res
}
#[tauri::command]
pub async fn get_local_server_status() -> Result<LocalServerStatus, String> {
    LocalServerService::get_status_probed().await
}
#[tauri::command]
pub async fn check_local_server_health(port: Option<u16>) -> Result<bool, String> {
    Ok(LocalServerService::check_health(port).await)
}
#[tauri::command]
pub fn detect_gpu_vram() -> Result<u32, String> {
    Ok(LocalServerService::detect_gpu_vram_gb())
}
#[tauri::command]
pub async fn probe_backend_devices(backend: String) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || Ok(LocalServerService::probe_backend_devices(&backend)))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn detect_system_gpu_info() -> Result<SystemGpuInfo, String> {
    Ok(LocalServerService::detect_system_gpu_info())
}
#[tauri::command]
pub fn list_system_gpus() -> Result<Vec<SystemGpuInfo>, String> {
    Ok(LocalServerService::detect_system_gpus())
}
#[tauri::command]
pub fn get_system_hardware_info() -> Result<SystemHardwareInfo, String> {
    Ok(LocalServerService::detect_system_hardware_info())
}
#[tauri::command]
pub async fn run_benchmark(
    app: AppHandle,
    model_path: String,
    engine: String,
    gpu_layers: u32,
    prompt_tokens: u32,
    gen_tokens: u32,
    main_gpu: Option<i32>,
    tensor_split: Option<String>,
) -> Result<BenchResult, String> {
    let p = if prompt_tokens == 0 { 512 } else { prompt_tokens };
    let n = if gen_tokens == 0 { 128 } else { gen_tokens };
    let split = tensor_split.unwrap_or_default();
    AppLogger::info(
        "bench",
        &format!("Benchmark started (model {}, engine {}).", AppLogger::base_name(&model_path), engine),
    );
    let res = BenchmarkService::run_benchmark(&model_path, &engine, gpu_layers, p, n, main_gpu, &split, Some(app)).await;
    AppLogger::op_end("bench", &res.as_ref().map(|_| ()), |_| {
        format!("Benchmark done (model {}).", AppLogger::base_name(&model_path))
    });
    res
}
