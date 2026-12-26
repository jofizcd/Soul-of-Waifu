use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TavernCardV2Data {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub personality: String,
    #[serde(default)]
    pub scenario: String,
    #[serde(default)]
    pub first_mes: String,
    #[serde(default)]
    pub mes_example: String,
    #[serde(default)]
    pub creator_notes: Option<String>,
    #[serde(default)]
    pub character_version: Option<String>,
    #[serde(default)]
    pub system_prompt: Option<String>,
    #[serde(default)]
    pub post_history_instructions: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub alternate_greetings: Vec<String>,
    #[serde(default)]
    pub extensions: Option<HashMap<String, serde_json::Value>>,
    #[serde(default)]
    pub character_book: Option<serde_json::Value>,
    #[serde(flatten)]
    pub extra: HashMap<String, serde_json::Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TavernCardV2Package {
    pub spec: String,
    pub spec_version: String,
    pub data: TavernCardV2Data,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChubSearchResultItem {
    pub id: Option<String>,
    pub full_path: String,
    pub name: String,
    pub avatar_url: Option<String>,
    #[serde(default)]
    pub star_count: u64,
    #[serde(default)]
    pub download_count: u64,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub n_favorites: u64,
    #[serde(default)]
    pub n_tokens: u64,
    #[serde(default)]
    pub topics: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChubSearchResult {
    pub nodes: Vec<ChubSearchResultItem>,
    pub has_more: bool,
    pub total_count: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChubTagItem {
    pub name: String,
    #[serde(default)]
    pub project_count: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BotbooruTagItem {
    pub name: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub project_count: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BotbooruAccount {
    #[serde(default)]
    pub id: Option<u64>,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub show_nsfw: bool,
    #[serde(default)]
    pub show_nsfl: bool,
    #[serde(default)]
    pub use_tag_weights: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BotbooruAuthResult {
    pub token: String,
    #[serde(default)]
    pub account: BotbooruAccount,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SoulRegistryEntry {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub download_url: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SoulRegistryResult {
    #[serde(default)]
    pub characters: Vec<SoulRegistryEntry>,
    #[serde(default)]
    pub from_cache: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SharedLorebookEntry {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub entry_count: u64,
    #[serde(default)]
    pub download_url: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SharedLorebooksResult {
    #[serde(default)]
    pub lorebooks: Vec<SharedLorebookEntry>,
    #[serde(default)]
    pub from_cache: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SharedSceneEntry {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub starting_location: String,
    #[serde(default)]
    pub download_url: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SharedScenesResult {
    #[serde(default)]
    pub scenes: Vec<SharedSceneEntry>,
    #[serde(default)]
    pub from_cache: bool,
}
