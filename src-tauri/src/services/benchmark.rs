use std::path::PathBuf;
use std::process::Stdio;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::process::Command;
use crate::services::local_server::LocalServerService;
use crate::services::path_resolver::PathResolver;
pub const BENCH_PROGRESS_EVENT: &str = "bench://progress";
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchResult {
    pub pp_s: f64,
    pub pp_std: f64,
    pub pp_test: String,
    pub tg_s: f64,
    pub tg_std: f64,
    pub tg_test: String,
    pub backend: String,
    pub model_path: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchProgress {
    pub stage: String,
    pub message: String,
}
fn bench_slot() -> &'static Mutex<bool> {
    static SLOT: OnceLock<Mutex<bool>> = OnceLock::new();
    SLOT.get_or_init(|| Mutex::new(false))
}
pub struct BenchmarkService;
impl BenchmarkService {
    pub fn bench_executable(engine_key: &str) -> PathBuf {
        #[cfg(target_os = "windows")]
        const BENCH_BIN: &str = "llama-bench.exe";
        #[cfg(not(target_os = "windows"))]
        const BENCH_BIN: &str = "llama-bench";
        PathResolver::resolve_owned(&format!("app/utils/ai_clients/backend/{}/{}", engine_key, BENCH_BIN))
    }
    pub fn build_bench_args(
        model_path: &str,
        gpu_layers: u32,
        prompt_tokens: u32,
        gen_tokens: u32,
        main_gpu: Option<i32>,
        tensor_split: &str,
    ) -> Vec<String> {
        let mut args = vec![
            "-m".to_string(), model_path.to_string(),
            "-p".to_string(), prompt_tokens.to_string(),
            "-n".to_string(), gen_tokens.to_string(),
            "-ngl".to_string(), gpu_layers.to_string(),
        ];
        args.extend(LocalServerService::gpu_placement_args_auto(
            main_gpu.unwrap_or(-1),
            tensor_split,
        ));
        args
    }
    pub fn parse_bench_output(output: &str, model_path: &str) -> Option<BenchResult> {
        let mut pp: Option<(String, f64, f64, String)> = None;
        let mut tg: Option<(String, f64, f64, String)> = None;
        for line in output.lines() {
            let line = line.trim();
            if !line.starts_with('|') || !line.ends_with('|') {
                continue;
            }
            let cells: Vec<String> = line
                .trim_matches('|')
                .split('|')
                .map(|c| c.trim().to_string())
                .collect();
            if cells.len() < 2 {
                continue;
            }
            let test_cell = cells.iter().find(|c| {
                let l = c.to_lowercase();
                (l.starts_with("pp") || l.starts_with("tg")) && l[2..].chars().next().map(|ch| ch.is_ascii_digit()).unwrap_or(false)
            });
            let test = match test_cell {
                Some(t) => t.clone(),
                None => continue,
            };
            let speed_cell = cells.last().cloned().unwrap_or_default();
            let (val, std) = parse_speed_cell(&speed_cell)?;
            let backend = cells.get(3).cloned().unwrap_or_default();
            if test.to_lowercase().starts_with("pp") {
                if pp.is_none() {
                    pp = Some((test, val, std, backend));
                }
            } else if tg.is_none() {
                tg = Some((test, val, std, backend));
            }
        }
        let (pp_test, pp_s, pp_std, backend) = pp?;
        let (tg_test, tg_s, tg_std, _) = tg?;
        Some(BenchResult { pp_s, pp_std, pp_test, tg_s, tg_std, tg_test, backend, model_path: model_path.to_string() })
    }
    fn emit(app: &Option<AppHandle>, stage: &str, message: &str) {
        if let Some(handle) = app {
            let _ = handle.emit(BENCH_PROGRESS_EVENT, BenchProgress {
                stage: stage.to_string(),
                message: message.to_string(),
            });
        }
    }
    pub async fn run_benchmark(
        model_path: &str,
        engine_key: &str,
        gpu_layers: u32,
        prompt_tokens: u32,
        gen_tokens: u32,
        main_gpu: Option<i32>,
        tensor_split: &str,
        app: Option<AppHandle>,
    ) -> Result<BenchResult, String> {
        {
            let mut slot = bench_slot().lock().map_err(|e| e.to_string())?;
            if *slot {
                return Err("BENCH_RUNNING: a benchmark is already in progress.".to_string());
            }
            *slot = true;
        }
        struct SlotGuard;
        impl Drop for SlotGuard {
            fn drop(&mut self) {
                if let Ok(mut slot) = bench_slot().lock() {
                    *slot = false;
                }
            }
        }
        let _guard = SlotGuard;
        {
            let st = LocalServerService::get_status().map_err(|e| e.to_string())?;
            if st.status == "running" || st.status == "starting" {
                return Err("SERVER_RUNNING: stop the llama.cpp server before benchmarking (VRAM conflict).".to_string());
            }
        }
        if !PathBuf::from(model_path).is_file() {
            let resolved = PathResolver::resolve(model_path);
            if !resolved.is_file() {
                return Err(format!("MODEL_NOT_FOUND: \"{}\".", model_path));
            }
        }
        let (engine_ok, missing) = crate::services::engine_updater::EngineUpdaterService::bench_ready(engine_key);
        if !engine_ok {
            return Err(format!(
                "BENCH_ENGINE_NOT_INSTALLED: the \"{}\" engine is incomplete. Missing: {}. Download it in Settings → LLM Settings → Update engine.",
                engine_key,
                if missing.is_empty() { "unknown files".to_string() } else { missing.join(", ") }
            ));
        }
        let exe = Self::bench_executable(engine_key);
        if !exe.is_file() {
            return Err(format!(
                "BENCH_NOT_FOUND: \"{}\". Update the \"{}\" engine first (Settings → Update).",
                exe.to_string_lossy(), engine_key
            ));
        }
        let args = Self::build_bench_args(model_path, gpu_layers, prompt_tokens, gen_tokens, main_gpu, tensor_split);
        Self::emit(&app, "running", &format!("Benchmarking {} (pp{} / tg{}) …", short_name(model_path), prompt_tokens, gen_tokens));
        let working_dir = exe.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| PathBuf::from("."));
        let mut bench_cmd = Command::new(&exe);
        bench_cmd.args(&args).current_dir(&working_dir)
            .stdout(Stdio::piped()).stderr(Stdio::piped());
        #[cfg(target_os = "windows")]
        bench_cmd.creation_flags(0x08000000);
        let out = tokio::time::timeout(
            Duration::from_secs(600),
            bench_cmd.output(),
        )
        .await
        .map_err(|_| "BENCH_TIMEOUT: llama-bench did not finish within 10 minutes.".to_string())?
        .map_err(|e| format!("Failed to launch llama-bench: {}", e))?;
        let combined = format!("{}\n{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
        match Self::parse_bench_output(&combined, model_path) {
            Some(result) => {
                Self::emit(&app, "done", &format!("pp {:.1} t/s • tg {:.1} t/s", result.pp_s, result.tg_s));
                Ok(result)
            }
            None => {
                let tail: String = combined.lines().rev().take(12).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
                Self::emit(&app, "error", "Benchmark produced no parseable table.");
                Err(format!("BENCH_PARSE_FAILED: no pp/tg rows in llama-bench output. Tail:\n{}", tail.chars().take(1500).collect::<String>()))
            }
        }
    }
}
fn short_name(path: &str) -> String {
    path.replace('\\', "/").rsplit('/').next().unwrap_or(path).to_string()
}
fn parse_speed_cell(cell: &str) -> Option<(f64, f64)> {
    let nums: Vec<f64> = cell
        .split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-'))
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse::<f64>().ok())
        .collect();
    match nums.as_slice() {
        [v, s, ..] => Some((*v, *s)),
        [v] => Some((*v, 0.0)),
        _ => None,
    }
}
