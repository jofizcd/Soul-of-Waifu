use serde::{Deserialize, Serialize};
fn default_emotion() -> String {
    "Calm".to_string()
}
fn default_intensity() -> i32 {
    3
}
fn default_tension() -> String {
    "None.".to_string()
}
fn default_agenda() -> String {
    "Observing and responding.".to_string()
}
fn default_focus() -> String {
    "The current conversation.".to_string()
}
fn default_role() -> String {
    "User".to_string()
}
fn default_trust() -> String {
    "Neutral".to_string()
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MemoryFactItem {
    pub text: String,
    #[serde(default)]
    pub date: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryMood {
    #[serde(default)]
    pub warmth: f32,
    #[serde(default)]
    pub energy: f32,
}
impl Default for MemoryMood {
    fn default() -> Self {
        Self { warmth: 0.0, energy: 0.0 }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MemoryPromiseItem {
    pub text: String,
    #[serde(default)]
    pub date: String,
    #[serde(default = "default_promise_status")]
    pub status: String,
}
fn default_promise_status() -> String {
    "open".to_string()
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryBecomingItem {
    #[serde(default)]
    pub date: String,
    #[serde(default)]
    pub before: String,
    pub after: String,
    #[serde(default)]
    pub episode: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryEpisodeMeta {
    #[serde(default)]
    pub importance: Option<f64>,
    #[serde(default)]
    pub valence: String,
    #[serde(default = "default_episode_status")]
    pub status: String,
    #[serde(default)]
    pub superseded_by: String,
    #[serde(default)]
    pub last_access: i64,
    #[serde(default)]
    pub access_count: u64,
}
fn default_episode_status() -> String {
    "active".to_string()
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryInternalState {
    #[serde(default = "default_emotion")]
    pub primary_emotion: String,
    #[serde(default = "default_intensity")]
    pub intensity: i32,
    #[serde(default = "default_tension")]
    pub psychological_tension: String,
    #[serde(default)]
    pub emotional_decay_counter: i32,
}
impl Default for MemoryInternalState {
    fn default() -> Self {
        Self {
            primary_emotion: default_emotion(),
            intensity: default_intensity(),
            psychological_tension: default_tension(),
            emotional_decay_counter: 0,
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryCognitiveDrive {
    #[serde(default = "default_agenda")]
    pub active_agenda: String,
    #[serde(default = "default_focus")]
    pub immediate_focus: String,
}
impl Default for MemoryCognitiveDrive {
    fn default() -> Self {
        Self {
            active_agenda: default_agenda(),
            immediate_focus: default_focus(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryHealingLogItem {
    #[serde(default)]
    pub date: String,
    pub text: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulMemoryCharState {
    #[serde(default)]
    pub schema_version: i32,
    pub character: String,
    #[serde(default)]
    pub core_identity: Vec<MemoryFactItem>,
    #[serde(default)]
    pub internal_state: MemoryInternalState,
    #[serde(default)]
    pub mood: MemoryMood,
    #[serde(default)]
    pub want: String,
    #[serde(default)]
    pub fear: String,
    #[serde(default)]
    pub habit_forming: String,
    #[serde(default)]
    pub latest_realization: String,
    #[serde(default)]
    pub cognitive_drive: MemoryCognitiveDrive,
    #[serde(default)]
    pub cognitive_dissonance: String,
    #[serde(default)]
    pub debts: Vec<MemoryFactItem>,
    #[serde(default)]
    pub healing_log: Vec<MemoryHealingLogItem>,
    #[serde(default)]
    pub becoming: Vec<MemoryBecomingItem>,
}
impl SoulMemoryCharState {
    pub fn new(character: &str) -> Self {
        Self {
            schema_version: 3,
            character: character.to_string(),
            core_identity: Vec::new(),
            internal_state: MemoryInternalState::default(),
            mood: MemoryMood::default(),
            want: String::new(),
            fear: String::new(),
            habit_forming: String::new(),
            latest_realization: String::new(),
            cognitive_drive: MemoryCognitiveDrive::default(),
            cognitive_dissonance: "None.".to_string(),
            debts: Vec::new(),
            healing_log: Vec::new(),
            becoming: Vec::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulMemoryUserState {
    #[serde(default)]
    pub schema_version: i32,
    pub user: String,
    #[serde(default = "default_role")]
    pub role_in_story: String,
    #[serde(default)]
    pub known_attributes: String,
    #[serde(default = "default_trust")]
    pub trust_level: String,
    #[serde(default = "default_trust_score")]
    pub trust_score: i32,
    #[serde(default = "default_intimacy_score")]
    pub intimacy_score: i32,
    #[serde(default)]
    pub days_known: i32,
    #[serde(default)]
    pub last_seen: String,
    #[serde(default)]
    pub dynamic_description: String,
    #[serde(default)]
    pub unspoken_tension: String,
    #[serde(default)]
    pub preferences_habits: Vec<MemoryFactItem>,
    #[serde(default)]
    pub shared_milestones_promises: Vec<MemoryFactItem>,
    #[serde(default)]
    pub promises: Vec<MemoryPromiseItem>,
}
fn default_trust_score() -> i32 {
    5
}
fn default_intimacy_score() -> i32 {
    2
}
impl SoulMemoryUserState {
    pub fn new(user: &str) -> Self {
        Self {
            schema_version: 3,
            user: user.to_string(),
            role_in_story: default_role(),
            known_attributes: "None.".to_string(),
            trust_level: default_trust(),
            trust_score: default_trust_score(),
            intimacy_score: default_intimacy_score(),
            days_known: 0,
            last_seen: String::new(),
            dynamic_description: "No dynamic registered.".to_string(),
            unspoken_tension: "None.".to_string(),
            preferences_habits: Vec::new(),
            shared_milestones_promises: Vec::new(),
            promises: Vec::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryTopicItem {
    pub name: String,
    pub file_name: String,
    pub content: String,
    pub modified_at: String,
    pub is_diary: bool,
    #[serde(default)]
    pub importance: Option<f64>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulMemoryResponse {
    pub memory_md: String,
    pub user_md: String,
    pub char_state: SoulMemoryCharState,
    pub user_state: SoulMemoryUserState,
    pub topics: Vec<MemoryTopicItem>,
    pub agent_logs: String,
    pub last_prompt: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemorySearchResult {
    #[serde(default)]
    pub diary_index: Option<usize>,
    #[serde(default)]
    pub excerpt: bool,
    pub id: String,
    pub title: String,
    pub content: String,
    pub score: f64,
    pub date: String,
    #[serde(default)]
    pub degraded: bool,
    #[serde(default)]
    pub importance: f64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SoulMemoryDeltaMessage {
    pub role: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    pub content: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    #[serde(default, rename = "ref", skip_serializing_if = "Option::is_none")]
    pub message_ref: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrepareMemoryUpdateResponse {
    pub delta_messages: Vec<SoulMemoryDeltaMessage>,
    pub memory_index: String,
    pub user_profile: String,
    pub relevant_topics: Vec<MemorySearchResult>,
    pub batch_ready: bool,
    pub mode: i32,
    pub batch_size: usize,
    pub last_count: u64,
    pub msg_count: usize,
    pub processed_until: u64,
    pub has_more: bool,
    pub batch_stamp: Option<String>,
}
#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SoulMemoryBatchChange {
    Save { file_type: String, content: String },
    Delete { file_name: String },
    Diary { content: String },
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryBatchProgress {
    pub accumulated: usize,
    pub batch_size: usize,
    pub ready: bool,
    pub msg_count: usize,
    pub last_count: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemorySaveResult {
    pub file_type: String,
    pub path: String,
    pub source_chars: usize,
    pub written_chars: usize,
    pub truncated: bool,
    pub overflow_lines: usize,
    pub overflow_file: Option<String>,
    pub unparsed_sections: Vec<String>,
    pub content: String,
}
