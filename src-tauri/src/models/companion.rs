use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub cpu_usage_percent: f64,
    pub ram_used_mb: u64,
    pub ram_total_mb: u64,
    pub os_platform: String,
    pub timestamp: String,
}
