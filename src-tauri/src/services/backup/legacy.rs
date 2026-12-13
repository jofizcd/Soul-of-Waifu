use super::{PathResolver, SETTINGS_REL};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};

const INDEX: &str = "app/configuration/characters.json";
const CHARS: &str = "app/configuration/characters/";

fn settings(doc: &mut Value) -> Result<(), String> {
    let existing = std::fs::read(PathResolver::resolve_write(SETTINGS_REL))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .unwrap_or_else(|| json!({}));
    if !doc.is_object() {
        return Err("Invalid legacy settings".into());
    }
    for (section, keys) in [
        (
            "main_settings",
            &[
                "app_theme",
                "app_theme_name",
                "gui_theme",
                "window_theme",
                "ui_appearance",
                "model_background_type",
                "model_background_color",
                "model_background_image",
                "chat_background_image",
                "chatWallpaper",
                "stageBackground",
            ][..],
        ),
        (
            "user_data",
            &["current_theme", "hub_sort_mode", "hub_tag_filter"][..],
        ),
    ] {
        if doc[section].is_null() {
            doc[section] = json!({})
        }
        let map = doc[section]
            .as_object_mut()
            .ok_or("Malformed legacy settings section")?;
        for key in keys {
            map.remove(*key);
            if let Some(value) = existing[section].get(*key) {
                map.insert(key.to_string(), value.clone());
            }
        }
    }
    for k in ["lorebooks", "personas", "presets"] {
        if doc["user_data"][k].is_null() {
            doc["user_data"][k] = json!({})
        }
        if let (Some(dst), Some(old)) = (
            doc["user_data"][k].as_object_mut(),
            existing["user_data"][k].as_object(),
        ) {
            for (name, value) in old {
                dst.entry(name.clone()).or_insert_with(|| value.clone());
            }
        }
    }
    serde_json::from_value::<crate::models::settings::SettingsData>(doc.clone())
        .map_err(|e| format!("Legacy settings: {e}"))?;
    Ok(())
}
fn normalize(shard: &mut Value, name: &str) -> Result<(), String> {
    if !shard.is_object() {
        return Err("Invalid legacy character".into());
    }
    shard["character_name"] = json!(name);
    let current = shard["current_chat"].as_str().unwrap_or("").to_owned();
    if shard["chats"].is_null() {
        shard["chats"] = json!({})
    }
    let chats = shard["chats"].as_object_mut().ok_or("Invalid chats")?;
    for (id, c) in chats.iter_mut() {
        if !c.is_object() {
            return Err("Invalid chat".into());
        }
        if !c["name"].is_string() {
            c["name"] = json!(id)
        }
        if c["chat_history"].is_null() {
            c["chat_history"] = json!([])
        }
        if c["chat_content"].is_null() {
            c["chat_content"] = json!({})
        }
        if c["chat_content"].as_object().is_some_and(|o| o.is_empty()) {
            let mut messages = json!({});
            let mut seq = 0;
            for turn in c["chat_history"].as_array().into_iter().flatten() {
                for (field, user) in [("user", true), ("character", false)] {
                    if let Some(text) = turn[field].as_str().filter(|s| !s.trim().is_empty()) {
                        seq += 1;
                        let mid = format!("legacy-{seq}");
                        messages[&mid] = json!({"message_id":mid,"sequence_number":seq,"author_name":if user{"User"}else{name},"is_user":user,"current_variant_id":"v1","variants":[{"variant_id":"v1","text":text}]});
                    }
                }
            }
            c["chat_content"] = messages;
        }
    }
    if !chats.contains_key(&current) {
        let selected = chats
            .iter()
            .max_by_key(|(_, c)| c["chat_content"].as_object().map_or(0, |m| m.len()))
            .map(|(id, _)| id.clone())
            .unwrap_or_else(|| "default".into());
        shard["current_chat"] = json!(selected);
    }
    serde_json::from_value::<crate::models::character::CharacterShard>(shard.clone())
        .map_err(|e| format!("Legacy character {name}: {e}"))?;
    Ok(())
}
pub(super) fn prepare(files: &mut BTreeMap<String, Value>) -> Result<(), String> {
    if let Some(doc) = files.get_mut(SETTINGS_REL) {
        settings(doc)?;
    }
    if !files.contains_key(INDEX) && !files.keys().any(|k| k.starts_with(CHARS)) {
        return Ok(());
    }
    let mut index = files
        .remove(INDEX)
        .unwrap_or_else(|| json!({"version":2,"character_list":{}}));
    index["version"] = json!(2);
    let list = index["character_list"]
        .as_object_mut()
        .ok_or("Invalid character list")?;
    let mut linked = HashSet::new();
    for (name, entry) in list.iter_mut() {
        let rel = entry["__shard__"]
            .as_str()
            .ok_or("Missing character file reference")?
            .replace('\\', "/");
        let path = format!(
            "app/configuration/{}",
            rel.trim_start_matches("app/configuration/")
        );
        if !path.starts_with(CHARS) || !files.contains_key(&path) {
            return Err(format!("Missing character file in backup: {path}"));
        }
        entry["__shard__"] = json!(&path["app/configuration/".len()..]);
        normalize(files.get_mut(&path).unwrap(), name)?;
        linked.insert(path);
    }
    for (path, doc) in files
        .iter_mut()
        .filter(|(k, _)| k.starts_with(CHARS) && !linked.contains(*k))
    {
        let stem = path.trim_start_matches(CHARS).trim_end_matches(".json");
        let base = stem
            .rsplit_once('_')
            .filter(|(_, hash)| hash.len() == 8 && hash.bytes().all(|b| b.is_ascii_hexdigit()))
            .map_or(stem, |(n, _)| n);
        let mut name = doc["character_name"]
            .as_str()
            .filter(|n| !n.trim().is_empty())
            .unwrap_or(base)
            .to_string();
        if list.contains_key(&name) {
            name = stem.to_owned()
        }
        if list.contains_key(&name) {
            return Err("Duplicate legacy character".into());
        }
        normalize(doc, &name)?;
        list.insert(
            name,
            json!({"__shard__":&path["app/configuration/".len()..]}),
        );
    }
    files.insert(INDEX.into(), index);
    Ok(())
}
pub(super) fn core(path: &str) -> bool {
    path == SETTINGS_REL
        || path == INDEX
        || (path.starts_with(CHARS)
            && path.ends_with(".json")
            && !path[CHARS.len()..].contains('/'))
}
