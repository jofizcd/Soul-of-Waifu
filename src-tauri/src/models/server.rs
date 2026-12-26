use serde::{Deserialize, Serialize};
use crate::services::gguf::GgufMetadata;
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalGgufModelItem {
    pub id: String,
    pub file_name: String,
    pub full_path: String,
    pub size_bytes: u64,
    pub size_formatted: String,
    pub quantization: String,
    pub is_loaded: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gguf: Option<GgufMetadata>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemGpuInfo {
    #[serde(default)]
    pub index: u32,
    pub gpu_name: String,
    pub vendor: String,
    pub vram_gb: u32,
    pub is_supported: bool,
    pub compute_backend_recommended: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemHardwareInfo {
    pub ram_total_gb: u32,
    pub ram_total_bytes: u64,
    pub primary_gpu_name: String,
    pub primary_vram_gb: u32,
    pub gpus: Vec<SystemGpuInfo>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalServerStatus {
    pub status: String,
    pub pid: Option<u32>,
    pub port: u16,
    pub launch_args: Vec<String>,
    pub active_model_path: Option<String>,
    pub gpu_layers: u32,
    pub context_size: u32,
    pub error_message: Option<String>,
    pub loading_stage: Option<String>,
    #[serde(default)]
    pub reachable: Option<bool>,
    #[serde(default)]
    pub offloaded_layers: Option<u32>,
    #[serde(default)]
    pub total_layers: Option<u32>,
    #[serde(default)]
    pub warning_message: Option<String>,
    #[serde(default)]
    pub prompt_progress: Option<f32>,
    #[serde(default)]
    pub processed_tokens: Option<u32>,
    #[serde(default)]
    pub stderr_tail: Option<String>,
    #[serde(default)]
    pub slot_isolation_active: Option<bool>,
    #[serde(default)]
    pub slot_count: Option<u32>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalServerLaunchConfig {
    pub model_path: String,
    pub compute_device: String,
    pub gpu_backend: String,
    pub gpu_layers: u32,
    pub context_size: i32,
    pub enable_flash_attention: bool,
    pub enable_mlock: bool,
    pub kv_cache_type: String,
    #[serde(default)] pub micro_batch_size: u32,
    #[serde(default)] pub value_cache_type: String,
    pub prompt_batch_size: u32,
    pub cpu_threads: u32,
    pub cpu_moe_layers: u32,
    #[serde(default)] pub moe_cache_mib:u32,
    #[serde(default)] pub moe_cache_cpu_share:f32,
    pub chat_template: String,
    pub enable_reasoning_mode: bool,
    pub reasoning_effort: String,
    #[serde(default)]
    pub draft_model: String,
    #[serde(default = "default_draft_max")]
    pub draft_max: u32,
    #[serde(default)]
    pub mmproj_path: String,
    pub custom_args: String,
    #[serde(default)]
    pub port: Option<u16>,
    #[serde(default = "default_main_gpu")]
    pub main_gpu: i32,
    #[serde(default)]
    pub tensor_split: String,
    #[serde(default)]
    pub isolate_background_slots: bool,
}
pub const LOCAL_SERVER_DEFAULT_PORT: u16 = 48596;
fn default_main_gpu() -> i32 {
    -1
}
fn default_draft_max() -> u32 {
    16
}
impl LocalServerLaunchConfig {
    pub fn effective_port(&self) -> u16 {
        match self.port {
            Some(p) if p > 0 => p,
            _ => LOCAL_SERVER_DEFAULT_PORT,
        }
    }
    pub fn test_config(model_path: &str, gpu_layers: u32, context_size: i32) -> Self {
        Self {
            model_path: model_path.to_string(),
            compute_device: "GPU".to_string(),
            gpu_backend: "CUDA (NVIDIA)".to_string(),
            gpu_layers,
            context_size,
            enable_flash_attention: true,
            enable_mlock: false,
            kv_cache_type: "f16".to_string(),
            micro_batch_size: 512,
            value_cache_type: "auto".into(),
            prompt_batch_size: 0,
            cpu_threads: 0,
            cpu_moe_layers: 0, moe_cache_mib:0, moe_cache_cpu_share:0.0,
            chat_template: "Auto".to_string(),
            enable_reasoning_mode: false,
            reasoning_effort: "none".to_string(),
            draft_model: "".to_string(),
            draft_max: default_draft_max(),
            mmproj_path: "".to_string(),
            custom_args: "".to_string(),
            port: None,
            main_gpu: -1,
            tensor_split: "".to_string(),
            isolate_background_slots: false,
        }
    }
}
