use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SowPackManifest {
    pub schema_version: u32,
    pub app_version: String,
    pub format: String,
    pub created_at: String,
    pub contents: HashMap<String, bool>,
    pub counts: HashMap<String, usize>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResult {
    pub applied: usize,
    pub relocated: usize,
    pub safety_snapshot: String,
    pub schema_version: u32,
    pub app_version: String,
    pub migrated_steps: Vec<String>,
    pub migration_notes: Vec<String>,
    pub restart_recommended: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetySnapshotItem {
    pub id: String,
    pub filename: String,
    pub path: String,
    pub created_at: String,
    pub size_bytes: u64,
    pub files_count: usize,
}
