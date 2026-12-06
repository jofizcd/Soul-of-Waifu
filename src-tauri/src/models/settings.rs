use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UserPersona {
    #[serde(default)]
    pub user_name: String,
    #[serde(default)]
    pub user_description: String,
    #[serde(default)]
    pub user_avatar: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub name: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub avatar: String,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
impl UserPersona {
    pub fn display_name(&self) -> &str {
        if !self.user_name.trim().is_empty() {
            self.user_name.trim()
        } else {
            self.name.trim()
        }
    }
    pub fn avatar_value(&self) -> &str {
        if !self.user_avatar.trim().is_empty() {
            self.user_avatar.trim()
        } else {
            self.avatar.trim()
        }
    }
    pub fn description_value(&self) -> &str {
        if !self.user_description.trim().is_empty() {
            self.user_description.trim()
        } else {
            self.description.trim()
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SystemPromptPreset {
    #[serde(default)]
    pub prompt: String,
    #[serde(default)]
    pub order: Vec<String>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UserData {
    #[serde(default)]
    pub default_persona: String,
    #[serde(default)]
    pub default_preset: String,
    #[serde(default)]
    pub personas: HashMap<String, UserPersona>,
    #[serde(default)]
    pub presets: HashMap<String, SystemPromptPreset>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub prompt_lounge: String,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SettingsData {
    #[serde(default)]
    pub main_settings: serde_json::Map<String, serde_json::Value>,
    #[serde(default)]
    pub user_data: UserData,
    #[serde(flatten)]
    pub extra: serde_json::Map<String, serde_json::Value>,
}
pub type ApiKeysData = HashMap<String, serde_json::Value>;
