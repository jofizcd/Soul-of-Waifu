use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AmbientTrackInfo {
    pub id: String,
    pub title: String,
    pub file_name: String,
    pub path: String,
    pub size_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AmbientStatus {
    pub is_playing: bool,
    pub current_track: Option<String>,
    pub volume: f32,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VrmServerStatus {
    pub is_running: bool,
    pub host: String,
    pub port: u16,
    pub url: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RvcModelInfo {
    pub id: String,
    pub name: String,
    pub pth_path: String,
    pub index_path: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RvcParams {
    pub f0up_key: i32,
    pub index_rate: f32,
    pub protect: f32,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TtsSpeakResult {
    pub success: bool,
    pub message: String,
    pub audio_path: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDeviceInfo {
    pub index: i32,
    pub name: String,
    pub channels: u32,
    pub default_sample_rate: f64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SttTranscribeResult {
    pub success: bool,
    pub text: String,
    pub engine: String,
    pub duration_ms: u64,
    pub audio_ms: u64,
    pub vad: String,
    pub has_speech: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VadStatus {
    pub installed: bool,
    pub path: String,
    pub license: String,
}
