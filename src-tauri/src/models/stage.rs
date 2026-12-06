use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DangerClock {
    pub id: String,
    pub name: String,
    pub segments: u32,
    pub filled: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finisher: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hidden: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolved: Option<bool>,
    #[serde(default = "default_true")]
    pub is_active: bool,
}
fn default_true() -> bool {
    true
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestObjective {
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub completed: Option<bool>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestReward {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bonus_stat: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bonus_value: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gold: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item_name: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestItem {
    pub id: String,
    pub title: String,
    pub description: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub objectives: Option<Vec<QuestObjective>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub requires_item: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reward: Option<QuestReward>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulStageScene {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub starting_bg: String,
    #[serde(default)]
    pub party_characters: Vec<String>,
    #[serde(default)]
    pub party: Vec<serde_json::Value>,
    #[serde(default)]
    pub gm_directive: String,
    #[serde(default)]
    pub clocks: Vec<DangerClock>,
    #[serde(default)]
    pub quests: Vec<QuestItem>,
    #[serde(default = "default_true")]
    pub dice_rolls_enabled: bool,
    #[serde(default)]
    pub created_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schema_version: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub genre: Option<String>,
    #[serde(default)]
    pub npcs: Vec<serde_json::Value>,
    #[serde(default)]
    pub factions: Vec<serde_json::Value>,
    #[serde(default)]
    pub abilities: Vec<serde_json::Value>,
    #[serde(default)]
    pub beats: Vec<serde_json::Value>,
    #[serde(default)]
    pub arcs: Vec<serde_json::Value>,
    #[serde(default)]
    pub announce_queue: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub starting_location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_of_day: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gm_tone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub narrator_style: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub starting_ambient: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disable_ambient: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lorebooks: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub opening_narration: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backdrop_prompt: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub solo_mode: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub conversation_method: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub persona: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_actor_depth: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub npc_cap: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock_bg: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub difficulty: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start_state: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resource_definitions: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location_map: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enabled_modules: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ruleset: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub atmosphere: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub world_context: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub legacy_extra: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_played: Option<String>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
