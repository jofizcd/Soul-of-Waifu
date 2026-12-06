use serde::{Deserialize, Serialize};
use std::collections::HashMap;
fn default_neutral() -> String {
    "neutral".to_string()
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CharacterIndexEntry {
    pub __shard__: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub character_avatar: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CharactersIndex {
    pub version: u32,
    pub character_list: HashMap<String, CharacterIndexEntry>,
}
impl Default for CharactersIndex {
    fn default() -> Self {
        Self {
            version: 2,
            character_list: HashMap::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SowVariableSchema {
    pub id: String,
    pub name: String,
    pub r#type: String,
    pub default: serde_json::Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prompt_template: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MessageVariant {
    pub variant_id: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thought: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShardChatMessage {
    pub message_id: String,
    pub sequence_number: u64,
    pub author_name: String,
    pub is_user: bool,
    pub current_variant_id: String,
    pub variants: Vec<MessageVariant>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thought: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub emotion: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timestamp: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub variables_state_before: Option<HashMap<String, serde_json::Value>>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChatHistoryTurn {
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub character: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChatAuthorNote {
    #[serde(default)]
    pub content: String,
    #[serde(default = "default_note_depth")]
    pub depth: u32,
}
fn default_note_depth() -> u32 {
    3
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShardChatSession {
    pub name: String,
    #[serde(default)]
    pub created_at: String,
    #[serde(default = "default_neutral")]
    pub current_emotion: String,
    #[serde(default)]
    pub summary_text: String,
    #[serde(default)]
    pub last_summarized_sequence: u64,
    #[serde(default)]
    pub chat_history: Vec<ChatHistoryTurn>,
    #[serde(default)]
    pub chat_content: HashMap<String, ShardChatMessage>,
    #[serde(default)]
    pub variables_state: HashMap<String, serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_notes: Option<ChatAuthorNote>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_branch: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_chat_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fork_message_id: Option<String>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
impl Default for ShardChatSession {
    fn default() -> Self {
        Self {
            name: "default".to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
            current_emotion: "neutral".to_string(),
            summary_text: String::new(),
            last_summarized_sequence: 0,
            chat_history: Vec::new(),
            chat_content: HashMap::new(),
            variables_state: HashMap::new(),
            author_notes: None,
            is_branch: None,
            parent_chat_id: None,
            fork_message_id: None,
            extra: HashMap::new(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CharacterShard {
    #[serde(default)]
    pub shard_format_version: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub character_name: Option<String>,
    #[serde(default)]
    pub character_avatar: Option<String>,
    #[serde(default)]
    pub character_title: Option<String>,
    #[serde(default)]
    pub character_description: String,
    #[serde(default)]
    pub character_personality: String,
    #[serde(default)]
    pub first_message: String,
    #[serde(default)]
    pub scenario: String,
    #[serde(default)]
    pub example_messages: Option<String>,
    #[serde(default)]
    pub alternate_greetings: Vec<String>,
    #[serde(default)]
    pub selected_persona: Option<String>,
    #[serde(default)]
    pub selected_system_prompt_preset: Option<String>,
    #[serde(default)]
    pub selected_lorebook: Option<String>,
    #[serde(default)]
    pub selected_lorebooks: Vec<String>,
    #[serde(default)]
    pub current_text_to_speech: Option<String>,
    #[serde(default)]
    pub voice_type: Option<String>,
    #[serde(default)]
    pub rvc_enabled: Option<bool>,
    #[serde(default)]
    pub rvc_file: Option<String>,
    #[serde(default)]
    pub current_sow_system_mode: Option<String>,
    #[serde(default)]
    pub expression_images_folder: Option<String>,
    #[serde(default)]
    pub vrm_model_file: Option<String>,
    #[serde(default)]
    pub conversation_method: Option<String>,
    #[serde(default)]
    pub character_information: Option<String>,
    #[serde(default)]
    pub sow_variables: Vec<SowVariableSchema>,
    #[serde(default)]
    pub created_at: Option<String>,
    #[serde(default = "default_current_chat")]
    pub current_chat: String,
    #[serde(default)]
    pub chats: HashMap<String, ShardChatSession>,
    #[serde(default)]
    pub last_opened: Option<String>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
fn default_current_chat() -> String {
    "default".to_string()
}
pub const SHARD_FORMAT_VERSION: u32 = 3;
