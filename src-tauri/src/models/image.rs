use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImageGenRequest {
    pub provider: Option<String>,
    pub prompt: String,
    pub negative_prompt: Option<String>,
    pub prefix_prompt: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub steps: Option<u32>,
    pub cfg_scale: Option<f32>,
    pub seed: Option<i64>,
    pub sampler_name: Option<String>,
    pub api_url: Option<String>,
    pub api_key: Option<String>,
    pub checkpoint: Option<String>,
    pub workflow_json: Option<String>,
    pub override_params: Option<bool>,
    pub character_name: String,
    pub message_id: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImageGenResponse {
    pub relative_path: String,
    pub full_path: String,
    pub byte_size: usize,
    pub prompt_sent: String,
    pub provider: String,
    pub seed: i64,
}
