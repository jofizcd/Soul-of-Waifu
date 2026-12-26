use base64::Engine;
use md5::{Digest, Md5};
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Write};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};
use crate::models::{
    BotbooruAccount, BotbooruAuthResult, BotbooruTagItem, ChubSearchResult, ChubSearchResultItem,
    ChubTagItem, TavernCardV2Data, TavernCardV2Package,
};
use serde::Deserialize;
use crate::services::path_resolver::PathResolver;
use crate::services::storage::StorageService;
use std::sync::{Arc, Mutex, OnceLock};
const BOTBOORU_TAGS_URL: &str = "https://botbooru.com/tags/";
const BOTBOORU_TAGS_TTL_SECS: u64 = 1800;
#[derive(Debug, Clone, Deserialize)]
struct RawBotbooruTag {
    #[serde(default)]
    name: String,
    #[serde(default)]
    category: String,
    #[serde(default)]
    count: u64,
    #[serde(default)]
    count_nsfw: u64,
    #[serde(default)]
    count_nsfl: u64,
    #[serde(default)]
    alias_of: Option<String>,
}
#[derive(Debug, Clone)]
struct BotbooruTagEntry {
    name: String,
    name_lower: String,
    category: String,
    count: u64,
    count_nsfw: u64,
    count_nsfl: u64,
    alias_of: Option<String>,
}
impl BotbooruTagEntry {
    fn visible_count(&self, include_nsfw: bool) -> u64 {
        if include_nsfw {
            self.count.saturating_sub(self.count_nsfl)
        } else {
            self.count
                .saturating_sub(self.count_nsfw)
                .saturating_sub(self.count_nsfl)
        }
    }
}
struct BotbooruTagCache {
    fetched_at: std::time::Instant,
    tags: Arc<Vec<BotbooruTagEntry>>,
}
static BOTBOORU_TAG_CACHE: OnceLock<Mutex<Option<BotbooruTagCache>>> = OnceLock::new();
pub struct CardsService;
#[derive(Debug, Clone, Default)]
pub struct ChubCardDownload {
    pub png_bytes: Vec<u8>,
    pub avatar: Option<(String, String)>,
}
impl CardsService {
    pub fn is_webp_image(bytes: &[u8]) -> bool {
        bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP"
    }
    pub fn fallback_avatar_rel(full_path: &str) -> String {
        format!("app/cache/avatars/{}_avatar.webp", Self::avatar_file_stem(full_path))
    }
    pub fn avatar_file_stem(name: &str) -> String {
        let safe = PathResolver::sanitize_file_component(name);
        let hash = format!("{:x}", Md5::digest(name.as_bytes()));
        format!("{}_{}", safe, &hash[..8.min(hash.len())])
    }
    pub fn encode_url_segment(input: &str) -> String {
        let bytes = input.as_bytes();
        let mut out = String::with_capacity(input.len());
        let mut i = 0;
        while i < bytes.len() {
            let b = bytes[i];
            if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b'~' || b == b'/' {
                out.push(b as char);
                i += 1;
            } else if b == b'%' && i + 2 < bytes.len() && bytes[i + 1].is_ascii_hexdigit() && bytes[i + 2].is_ascii_hexdigit() {
                out.push_str(&input[i..i + 3]);
                i += 3;
            } else {
                out.push_str(&format!("%{:02X}", b));
                i += 1;
            }
        }
        out
    }
}
fn validate_package_scene(scene: &serde_json::Value) -> Result<(), String> {
    let id_ok = scene
        .get("id")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .is_some();
    let title_ok = scene
        .get("title")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .is_some();
    if !id_ok || !title_ok {
        return Err("Invalid .soul_stage scene: object needs non-empty string \"id\" and \"title\"".to_string());
    }
    if let Err(e) = serde_json::from_value::<crate::models::SoulStageScene>(scene.clone()) {
        return Err(format!("Invalid .soul_stage scene structure: {}", e));
    }
    Ok(())
}
pub const STAGE_PACKAGE_FORMAT: &str = "soul-stage-package";
pub const STAGE_PACKAGE_VERSION: u32 = 1;
fn stage_export_timestamp() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}
fn validate_package_manifest(manifest: Option<&serde_json::Value>) -> Result<(), String> {
    let Some(m) = manifest else {
        return Ok(());
    };
    let format_ok = m.get("format").and_then(|v| v.as_str()) == Some(STAGE_PACKAGE_FORMAT);
    let version = m.get("version").and_then(|v| v.as_u64()).unwrap_or(0);
    if !format_ok || version != STAGE_PACKAGE_VERSION as u64 {
        return Err(format!(
            "Unsupported .soul_stage package version (expected {} format \"{}\", found version {} format {:?})",
            STAGE_PACKAGE_VERSION,
            STAGE_PACKAGE_FORMAT,
            version,
            m.get("format").and_then(|v| v.as_str()).unwrap_or("?"),
        ));
    }
    Ok(())
}
#[derive(serde::Serialize, Clone)]
pub struct StagePackage {
    pub scene: serde_json::Value,
    pub session: Option<serde_json::Value>,
}
impl CardsService {
    pub fn parse_png_bytes(bytes: &[u8]) -> Result<serde_json::Value, String> {
        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(bytes) {
            if val.get("spec").is_some() || val.get("data").is_some() || val.get("name").is_some() {
                return Ok(val);
            }
        }
        let png_sig = [137, 80, 78, 71, 13, 10, 26, 10];
        if bytes.len() < 8 || &bytes[0..8] != png_sig {
            return Err("File is neither a valid JSON card nor a valid PNG image".to_string());
        }
        let mut offset = 8;
        while offset + 8 <= bytes.len() {
            let length = u32::from_be_bytes(bytes[offset..offset + 4].try_into().unwrap()) as usize;
            let chunk_type = &bytes[offset + 4..offset + 8];
            offset += 8;
            if offset + length > bytes.len() {
                break;
            }
            let chunk_data = &bytes[offset..offset + length];
            offset += length + 4;
            if chunk_type == b"tEXt" {
                if let Some(null_idx) = chunk_data.iter().position(|&b| b == 0) {
                    let keyword = String::from_utf8_lossy(&chunk_data[..null_idx]);
                    if keyword == "chara" || keyword == "ccv3" {
                        let text = &chunk_data[null_idx + 1..];
                        if let Ok(decoded) = base64::engine::general_purpose::STANDARD.decode(text) {
                            if let Ok(json_val) = serde_json::from_slice::<serde_json::Value>(&decoded) {
                                return Ok(json_val);
                            }
                        }
                    }
                }
            } else if chunk_type == b"iTXt" {
                if let Some(null_idx) = chunk_data.iter().position(|&b| b == 0) {
                    let keyword = String::from_utf8_lossy(&chunk_data[..null_idx]);
                    if keyword == "chara" || keyword == "ccv3" {
                        let mut cur = null_idx + 1;
                        let mut null_count = 1;
                        while cur < chunk_data.len() && null_count < 5 {
                            if chunk_data[cur] == 0 {
                                null_count += 1;
                            }
                            cur += 1;
                        }
                        if cur < chunk_data.len() {
                            let text = &chunk_data[cur..];
                            if let Ok(decoded) = base64::engine::general_purpose::STANDARD.decode(text) {
                                if let Ok(json_val) = serde_json::from_slice::<serde_json::Value>(&decoded) {
                                    return Ok(json_val);
                                }
                            }
                            if let Ok(json_val) = serde_json::from_slice::<serde_json::Value>(text) {
                                return Ok(json_val);
                            }
                        }
                    }
                }
            }
        }
        Err("No character metadata chunk ('chara' or 'ccv3') found in PNG image".to_string())
    }
    pub fn import_card_file(file_path: &str) -> Result<serde_json::Value, String> {
        let p = PathResolver::resolve(file_path);
        if !p.exists() {
            return Err(format!("File not found: {:?}", p));
        }
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if ext == "json" {
            Self::import_json_card(&p)
        } else {
            Self::import_png_card(file_path)
        }
    }
    fn import_json_card(path: &std::path::Path) -> Result<serde_json::Value, String> {
        let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
        let mut val: serde_json::Value = serde_json::from_str(&text)
            .map_err(|e| format!("Invalid JSON card: {}", e))?;
        let looks_like_card = val.get("spec").is_some()
            || val.get("data").is_some()
            || val.get("name").is_some();
        if !looks_like_card {
            return Err("JSON file is not a character card (no 'spec', 'data' or 'name').".to_string());
        }
        let avatar = val
            .get("data")
            .and_then(|d| d.get("character_avatar"))
            .or_else(|| val.get("character_avatar"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let data_url = val
            .get("data")
            .and_then(|d| d.get("avatar_data_url"))
            .or_else(|| val.get("avatar_data_url"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let (character_avatar, avatar_data_url) = if avatar.starts_with("data:") {
            (String::new(), avatar.clone())
        } else {
            (avatar.clone(), data_url.clone())
        };
        val["character_avatar"] = serde_json::Value::String(character_avatar.clone());
        val["avatar_data_url"] = serde_json::Value::String(avatar_data_url.clone());
        if let Some(data_obj) = val.get_mut("data").and_then(|d| d.as_object_mut()) {
            data_obj.insert("character_avatar".to_string(), serde_json::Value::String(character_avatar));
            data_obj.insert("avatar_data_url".to_string(), serde_json::Value::String(avatar_data_url));
        }
        Ok(val)
    }
    pub fn import_png_card(file_path: &str) -> Result<serde_json::Value, String> {
        let p = PathResolver::resolve(file_path);
        if !p.exists() {
            return Err(format!("File not found: {:?}", p));
        }
        let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
        let mut val = Self::parse_png_bytes(&bytes)?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        let data_url = format!("data:image/png;base64,{}", b64);
        val["character_avatar"] = serde_json::Value::String(String::new());
        val["avatar_data_url"] = serde_json::Value::String(data_url.clone());
        if let Some(data_obj) = val.get_mut("data").and_then(|d| d.as_object_mut()) {
            data_obj.insert("character_avatar".to_string(), serde_json::Value::String(String::new()));
            data_obj.insert("avatar_data_url".to_string(), serde_json::Value::String(data_url));
        }
        Ok(val)
    }
    pub fn export_png_card(char_name: &str, target_path: &str) -> Result<String, String> {
        let shard = StorageService::get_character_shard(char_name)?;
        let mut card_data = TavernCardV2Data {
            name: char_name.to_string(),
            description: shard.character_description.clone(),
            personality: shard.character_personality.clone(),
            scenario: shard.scenario.clone(),
            first_mes: shard.first_message.clone(),
            mes_example: shard.example_messages.clone().unwrap_or_default(),
            creator_notes: shard
                .extra
                .get("creator_notes")
                .or_else(|| shard.extra.get("character_notes"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            character_version: shard
                .extra
                .get("character_version")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| Some(env!("CARGO_PKG_VERSION").to_string())),
            system_prompt: shard
                .extra
                .get("system_prompt")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| shard.selected_system_prompt_preset.clone()),
            post_history_instructions: shard
                .extra
                .get("post_history_instructions")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            tags: shard
                .extra
                .get("tags")
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default(),
            alternate_greetings: shard.alternate_greetings.clone(),
            extensions: shard
                .extra
                .get("extensions")
                .and_then(|v| v.as_object())
                .map(|obj| obj.iter().map(|(k, v)| (k.clone(), v.clone())).collect()),
            character_book: shard.extra.get("character_book").cloned(),
            extra: HashMap::new(),
        };
        if let Some(title) = shard
            .character_title
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            card_data.extra.insert(
                "character_title".to_string(),
                serde_json::Value::String(title.to_string()),
            );
        }
        let package = TavernCardV2Package {
            spec: "chara_card_v2".to_string(),
            spec_version: "2.0".to_string(),
            data: card_data,
        };
        let json_bytes = serde_json::to_vec_pretty(&package).map_err(|e| e.to_string())?;
        let target = PathResolver::resolve_write(target_path);
        PathResolver::ensure_parent_dir(&target).map_err(|e| e.to_string())?;
        if target.extension().map(|e| e == "json").unwrap_or(false) {
            std::fs::write(&target, &json_bytes).map_err(|e| e.to_string())?;
            return Ok(target.to_string_lossy().to_string());
        }
        let b64_payload = base64::engine::general_purpose::STANDARD.encode(&json_bytes);
        let mut base_png = Vec::new();
        if let Some(av_path) = &shard.character_avatar {
            let full_av = PathResolver::resolve(av_path);
            if full_av.exists() {
                if let Ok(data) = std::fs::read(&full_av) {
                    if data.len() >= 8 && &data[0..8] == [137, 80, 78, 71, 13, 10, 26, 10] {
                        base_png = data;
                    }
                }
            }
        }
        if base_png.is_empty() {
            base_png = Self::generate_minimal_png();
        }
        let final_png = Self::inject_text_chunk(&base_png, "chara", &b64_payload)?;
        std::fs::write(&target, final_png).map_err(|e| e.to_string())?;
        Ok(target.to_string_lossy().to_string())
    }
    pub fn generate_minimal_png() -> Vec<u8> {
        let mut png = Vec::new();
        png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);
        let mut ihdr_data = Vec::new();
        ihdr_data.extend_from_slice(&1u32.to_be_bytes());
        ihdr_data.extend_from_slice(&1u32.to_be_bytes());
        ihdr_data.push(8);
        ihdr_data.push(6);
        ihdr_data.push(0);
        ihdr_data.push(0);
        ihdr_data.push(0);
        Self::append_chunk(&mut png, b"IHDR", &ihdr_data);
        let idat_data = vec![
            0x78, 0x01, 0x01, 0x05, 0x00, 0xfa, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x01,
        ];
        Self::append_chunk(&mut png, b"IDAT", &idat_data);
        Self::append_chunk(&mut png, b"IEND", &[]);
        png
    }
    fn append_chunk(output: &mut Vec<u8>, chunk_type: &[u8; 4], data: &[u8]) {
        output.extend_from_slice(&(data.len() as u32).to_be_bytes());
        output.extend_from_slice(chunk_type);
        output.extend_from_slice(data);
        let crc = Self::calculate_png_crc(chunk_type, data);
        output.extend_from_slice(&crc.to_be_bytes());
    }
    fn calculate_png_crc(chunk_type: &[u8; 4], data: &[u8]) -> u32 {
        let mut crc: u32 = 0xffffffff;
        let update = |crc: &mut u32, byte: u8| {
            let mut c = (*crc ^ (byte as u32)) & 0xff;
            for _ in 0..8 {
                if c & 1 != 0 {
                    c = 0xedb88320 ^ (c >> 1);
                } else {
                    c >>= 1;
                }
            }
            *crc = c ^ (*crc >> 8);
        };
        for &b in chunk_type {
            update(&mut crc, b);
        }
        for &b in data {
            update(&mut crc, b);
        }
        crc ^ 0xffffffff
    }
    fn inject_text_chunk(png: &[u8], keyword: &str, text: &str) -> Result<Vec<u8>, String> {
        let png_sig = [137, 80, 78, 71, 13, 10, 26, 10];
        if png.len() < 8 || &png[0..8] != png_sig {
            return Err("Invalid PNG data".to_string());
        }
        let mut offset = 8;
        let mut chunks_to_keep: Vec<(usize, usize)> = Vec::new();
        let mut iend_offset = None;
        while offset + 8 <= png.len() {
            let length = u32::from_be_bytes(png[offset..offset + 4].try_into().unwrap()) as usize;
            let chunk_end = offset + 12 + length;
            if chunk_end > png.len() {
                break;
            }
            let chunk_type = &png[offset + 4..offset + 8];
            if chunk_type == b"IEND" {
                iend_offset = Some(offset);
                break;
            }

            let mut is_old_card = false;
            if chunk_type == b"tEXt" || chunk_type == b"iTXt" {
                let data = &png[offset + 8..offset + 8 + length];
                if let Some(pos) = data.iter().position(|&b| b == 0) {
                    if let Ok(kw) = std::str::from_utf8(&data[..pos]) {
                        if kw == "chara" || kw == "ccv3" {
                            is_old_card = true;
                        }
                    }
                }
            }

            if !is_old_card {
                chunks_to_keep.push((offset, chunk_end));
            }
            offset = chunk_end;
        }

        let iend_pos = iend_offset.ok_or_else(|| "PNG missing IEND".to_string())?;

        let mut text_data = Vec::new();
        text_data.extend_from_slice(keyword.as_bytes());
        text_data.push(0);
        text_data.extend_from_slice(text.as_bytes());

        let mut output = Vec::with_capacity(png.len() + text_data.len() + 12);
        output.extend_from_slice(&png[..8]);
        for (start, end) in chunks_to_keep {
            output.extend_from_slice(&png[start..end]);
        }
        Self::append_chunk(&mut output, b"tEXt", &text_data);
        output.extend_from_slice(&png[iend_pos..iend_pos + 12]);
        Ok(output)
    }
    pub fn export_soul_stage(
        scene_json: &str,
        session_json: Option<&str>,
        target_path: &str,
    ) -> Result<String, String> {
        let scene: serde_json::Value =
            serde_json::from_str(scene_json).map_err(|e| format!("Invalid scene JSON: {}", e))?;
        let scene_id = scene
            .get("id")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Invalid scene JSON: missing string \"id\"".to_string())?;
        if scene
            .get("title")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .is_none()
        {
            return Err("Invalid scene JSON: missing string \"title\"".to_string());
        }
        let session: Option<serde_json::Value> = match session_json {
            Some(raw) if !raw.trim().is_empty() => Some(
                serde_json::from_str(raw).map_err(|e| format!("Invalid session JSON: {}", e))?,
            ),
            _ => None,
        };
        if let Some(sess) = &session {
            let sess_scene = sess
                .get("sceneId")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if !sess_scene.is_empty() && sess_scene != scene_id {
                return Err(format!(
                    "Session belongs to scene \"{}\" but the package is for \"{}\"",
                    sess_scene, scene_id
                ));
            }
        }
        let target = PathResolver::resolve_write(target_path);
        PathResolver::ensure_parent_dir(&target).map_err(|e| e.to_string())?;
        let file = File::create(&target).map_err(|e| e.to_string())?;
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        let scene_bytes = serde_json::to_vec_pretty(&scene).map_err(|e| e.to_string())?;
        let manifest = serde_json::json!({
            "format": STAGE_PACKAGE_FORMAT,
            "version": STAGE_PACKAGE_VERSION,
            "exported_at": stage_export_timestamp(),
        });
        zip.start_file("manifest.json", options).map_err(|e| e.to_string())?;
        zip.write_all(&serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
        zip.start_file("scene.json", options).map_err(|e| e.to_string())?;
        zip.write_all(&scene_bytes).map_err(|e| e.to_string())?;
        if let Some(sess) = session {
            let session_bytes = serde_json::to_vec_pretty(&sess).map_err(|e| e.to_string())?;
            zip.start_file("session.json", options).map_err(|e| e.to_string())?;
            zip.write_all(&session_bytes).map_err(|e| e.to_string())?;
        }
        zip.finish().map_err(|e| e.to_string())?;
        Ok(target.to_string_lossy().to_string())
    }
    pub fn import_soul_stage(file_path: &str) -> Result<StagePackage, String> {
        let p = PathResolver::resolve(file_path);
        if !p.exists() {
            return Err(format!("File not found: {:?}", p));
        }
        let file = File::open(&p).map_err(|e| e.to_string())?;
        let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;
        let manifest = match archive.by_name("manifest.json") {
            Ok(mut f) => {
                let mut raw = String::new();
                f.read_to_string(&mut raw).map_err(|e| e.to_string())?;
                let v: serde_json::Value =
                    serde_json::from_str(&raw).map_err(|e| format!("Failed to parse manifest.json: {}", e))?;
                Some(v)
            }
            Err(_) => None,
        };
        validate_package_manifest(manifest.as_ref())?;
        let mut content = String::new();
        archive
            .by_name("scene.json")
            .map_err(|_| "Invalid .soul_stage: missing scene.json".to_string())?
            .read_to_string(&mut content)
            .map_err(|e| e.to_string())?;
        let scene: serde_json::Value =
            serde_json::from_str(&content).map_err(|e| format!("Failed to parse scene.json: {}", e))?;
        validate_package_scene(&scene)?;
        let session = match archive.by_name("session.json") {
            Ok(mut f) => {
                let mut raw = String::new();
                f.read_to_string(&mut raw).map_err(|e| e.to_string())?;
                let v: serde_json::Value =
                    serde_json::from_str(&raw).map_err(|e| format!("Failed to parse session.json: {}", e))?;
                Some(v)
            }
            Err(_) => None,
        };
        Ok(StagePackage { scene, session })
    }
    pub fn map_chub_sort(sort: &str) -> &'static str {
        match sort.trim().to_lowercase().as_str() {
            "default" | "по умолчанию" => "default",
            "trending" | "в тренде" => "trending",
            "download_count" | "popular" | "популярные" => "download_count",
            "rating" | "высокий рейтинг" => "rating",
            "created_at" | "recent" | "new" | "новые" => "created_at",
            "star_count" | "favorites" => "star_count",
            "n_favorites" | "избранное" => "n_favorites",
            _ => "download_count",
        }
    }
    pub fn normalize_chub_topics(raw: &str) -> String {
        raw.split(',')
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_lowercase())
            .collect::<Vec<_>>()
            .join(",")
    }
    pub fn build_chub_search_url(
        query: &str,
        page: u32,
        nsfw: bool,
        sort: &str,
        topics: &str,
        exclude_topics: &str,
    ) -> String {
        const FIRST: u32 = 50;
        let mut sort_api = Self::map_chub_sort(sort);
        if !query.trim().is_empty() && sort_api == "trending" {
            sort_api = "default";
        }
        let page = page.max(1);
        let mut url = format!(
            "https://gateway.chub.ai/search?first={}&page={}&namespace=characters&search={}&include_forks=true&nsfw={}&nsfw_only=false&nsfl=false&asc=false&min_ai_rating=0&min_tokens=100&max_tokens=100000&chub=true&exclude_mine=true&sort={}&inclusive_or=false&recommended_verified=false&venus=true&count=true",
            FIRST,
            page,
            urlencoding(query),
            if nsfw { "true" } else { "false" },
            sort_api,
        );
        let t = Self::normalize_chub_topics(topics);
        if !t.is_empty() && !t.eq_ignore_ascii_case("все теги") && !t.eq_ignore_ascii_case("all") {
            url.push_str(&format!("&topics={}", urlencoding(&t)));
        }
        let ex = Self::normalize_chub_topics(exclude_topics);
        if !ex.is_empty() {
            url.push_str(&format!("&excludetopics={}", urlencoding(&ex)));
        }
        url
    }
    pub async fn search_chub_cards(
        query: &str,
        page: u32,
        nsfw: bool,
        sort: &str,
        topics: &str,
        exclude_topics: &str,
    ) -> Result<ChubSearchResult, String> {
        const FIRST: u32 = 50;
        let page = page.max(1);
        let url = Self::build_chub_search_url(query, page, nsfw, sort, topics, exclude_topics);
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .get(&url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
            .map_err(|e| format!("Chub search request failed: {}. Check connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Chub search returned status {}", resp.status()));
        }
        let json_val: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Chub response: {}", e))?;
        Ok(Self::parse_chub_search_value(&json_val, page, FIRST))
    }
    pub fn build_chub_tags_url(query: &str, limit: u32) -> String {
        let limit = limit.clamp(1, 100);
        format!(
            "https://gateway.chub.ai/tags?search={}&limit={}",
            urlencoding(query.trim()),
            limit
        )
    }
    pub fn parse_chub_tags_value(json_val: &serde_json::Value) -> Vec<ChubTagItem> {
        let mut items = Vec::new();
        if let Some(tags) = json_val.get("tags").and_then(|t| t.as_array()) {
            for tag in tags {
                let name = tag
                    .get("name")
                    .and_then(|n| n.as_str())
                    .map(|s| s.trim())
                    .unwrap_or("");
                if name.is_empty() {
                    continue;
                }
                let project_count = tag
                    .get("non_private_projects_count")
                    .and_then(|c| c.as_u64())
                    .unwrap_or(0);
                items.push(ChubTagItem {
                    name: name.to_string(),
                    project_count,
                });
            }
        }
        items
    }
    pub async fn search_chub_tags(query: &str, limit: u32) -> Result<Vec<ChubTagItem>, String> {
        let url = Self::build_chub_tags_url(query, limit);
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(8))
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .get(&url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
            .map_err(|e| format!("Chub tags request failed: {}. Check connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Chub tags returned status {}", resp.status()));
        }
        let json_val: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Chub tags response: {}", e))?;
        Ok(Self::parse_chub_tags_value(&json_val))
    }
    pub fn parse_chub_search_value(
        json_val: &serde_json::Value,
        page: u32,
        first: u32,
    ) -> ChubSearchResult {
        let mut items = Vec::new();
        let data_obj = json_val.get("data").unwrap_or(json_val);
        if let Some(nodes) = data_obj
            .get("nodes")
            .and_then(|n| n.as_array())
            .or_else(|| json_val.get("nodes").and_then(|n| n.as_array()))
        {
            for node in nodes {
                let full_path = node
                    .get("fullPath")
                    .and_then(|p| p.as_str())
                    .unwrap_or("")
                    .to_string();
                if full_path.is_empty() {
                    continue;
                }
                let name = node
                    .get("name")
                    .and_then(|n| n.as_str())
                    .unwrap_or("Unnamed")
                    .to_string();
                let desc_raw = node
                    .get("description")
                    .and_then(|d| d.as_str())
                    .unwrap_or("");
                let tag_raw = node
                    .get("tagline")
                    .and_then(|d| d.as_str())
                    .unwrap_or("");
                let desc = if desc_raw.trim().is_empty() {
                    tag_raw.to_string()
                } else {
                    desc_raw.to_string()
                };
                let stars = node.get("starCount").and_then(|s| s.as_u64()).unwrap_or(0);
                let downloads = node
                    .get("downloadCount")
                    .and_then(|d| d.as_u64())
                    .unwrap_or_else(|| node.get("nChats").and_then(|d| d.as_u64()).unwrap_or(0));
                let avatar_url = node
                    .get("avatar_url")
                    .and_then(|a| a.as_str())
                    .map(|s| s.to_string())
                    .or_else(|| {
                        Some(format!(
                            "https://avatars.charhub.io/avatars/{}/avatar.webp",
                            full_path
                        ))
                    });
                let id = node
                    .get("id")
                    .map(|i| {
                        if let Some(s) = i.as_str() {
                            s.to_string()
                        } else {
                            i.to_string()
                        }
                    });
                let topics = node
                    .get("topics")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|x| x.as_str().map(|s| s.to_string()))
                            .collect()
                    })
                    .unwrap_or_default();
                items.push(ChubSearchResultItem {
                    id,
                    full_path,
                    name,
                    avatar_url,
                    star_count: stars,
                    download_count: downloads,
                    description: desc,
                    n_favorites: node.get("n_favorites").and_then(|v| v.as_u64()).unwrap_or(0),
                    n_tokens: node.get("nTokens").and_then(|v| v.as_u64()).unwrap_or(0),
                    topics,
                });
            }
        }
        let total = data_obj
            .get("total_count")
            .or_else(|| data_obj.get("totalCount"))
            .or_else(|| data_obj.get("count"))
            .or_else(|| json_val.get("total"))
            .or_else(|| json_val.get("count"))
            .and_then(|t| t.as_u64())
            .unwrap_or(items.len() as u64);
        let has_more = (items.len() as u64) >= first as u64
            && (page as u64) * (first as u64) < total;
        ChubSearchResult {
            nodes: items,
            has_more,
            total_count: total,
        }
    }
    pub fn map_botbooru_sort(sort: &str) -> &'static str {
        match sort.trim().to_lowercase().as_str() {
            "views" | "просмотры" => "views",
            "downloads" | "popular" | "популярные" => "downloads",
            "favorites" | "fav" | "избранное" => "favorites",
            "random" | "случайные" => "random",
            "curated" | "кураторская" => "curated",
            _ => "latest",
        }
    }
    fn normalize_botbooru_tag(raw: &str) -> String {
        raw.trim()
            .trim_start_matches(|c: char| c == '-' || c == '~' || c == '+')
            .split_whitespace()
            .collect::<Vec<_>>()
            .join("_")
            .to_lowercase()
    }
    pub fn build_botbooru_search_url(
        query: &str,
        page: u32,
        nsfw: bool,
        nsfl: bool,
        sort: &str,
        tag: &str,
        exclude_tags: &str,
        time_window: &str,
        curated_sort: &str,
    ) -> String {
        let page = page.max(1);
        let limit = 50;
        let offset = (page - 1) * limit;
        let sort_param = Self::map_botbooru_sort(sort);
        let sfw_only = if nsfw { "false" } else { "true" };
        let mut q_parts = Vec::new();
        let q_clean = query.trim();
        if !q_clean.is_empty() {
            q_parts.push(q_clean.to_string());
        }
        let tag_clean = tag.trim();
        if !tag_clean.is_empty()
            && !tag_clean.eq_ignore_ascii_case("все теги")
            && !tag_clean.eq_ignore_ascii_case("all tags")
            && !tag_clean.eq_ignore_ascii_case("all")
        {
            for part in tag_clean.split(',') {
                let normalized = Self::normalize_botbooru_tag(part);
                if !normalized.is_empty() {
                    q_parts.push(normalized);
                }
            }
        }
        for part in exclude_tags.split(',') {
            let normalized = Self::normalize_botbooru_tag(part);
            if !normalized.is_empty() {
                q_parts.push(format!("-{}", normalized));
            }
        }
        if !nsfl {
            q_parts.push("-nsfl".to_string());
        }
        let mut url = format!(
            "https://botbooru.com/posts/?limit={}&offset={}&sort={}&sfw_only={}",
            limit, offset, sort_param, sfw_only
        );
        if !q_parts.is_empty() {
            let joined = q_parts.join(" ");
            url.push_str(&format!("&q={}", urlencoding(&joined)));
        }
        if matches!(sort_param, "favorites" | "views" | "downloads") {
            let window = match time_window.trim().to_lowercase().as_str() {
                "day" => "day",
                "week" => "week",
                "month" => "month",
                _ => "all",
            };
            url.push_str(&format!("&time_window={}", window));
        }
        if sort_param == "curated" {
            let curated = match curated_sort.trim().to_lowercase().as_str() {
                "score" => "score",
                "followed" => "followed",
                "random" => "random",
                _ => "recent",
            };
            url.push_str(&format!("&curated_sort={}", curated));
        }
        url
    }
    pub async fn search_botbooru_cards(
        query: &str,
        page: u32,
        nsfw: bool,
        nsfl: bool,
        sort: &str,
        tag: &str,
        exclude_tags: &str,
        token: &str,
        time_window: &str,
        curated_sort: &str,
    ) -> Result<serde_json::Value, String> {
        let url = Self::build_botbooru_search_url(
            query,
            page,
            nsfw,
            nsfl,
            sort,
            tag,
            exclude_tags,
            time_window,
            curated_sort,
        );
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .build()
            .map_err(|e| e.to_string())?;
        let mut req = client
            .get(&url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .header("Accept", "application/json");
        let token = token.trim();
        if !token.is_empty() {
            req = req.header("Authorization", format!("Bearer {}", token));
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("Botbooru search request failed: {}. Check connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Botbooru search returned status {}", resp.status()));
        }
        let json_val: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Botbooru response: {}", e))?;
        Ok(json_val)
    }
    fn parse_botbooru_account(v: &serde_json::Value) -> BotbooruAccount {
        let obj = v
            .get("user")
            .filter(|u| u.is_object())
            .or_else(|| v.get("data").filter(|u| u.is_object()))
            .unwrap_or(v);
        BotbooruAccount {
            id: obj.get("id").and_then(|x| x.as_u64()),
            username: obj
                .get("username")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
            show_nsfw: obj.get("show_nsfw").and_then(|x| x.as_bool()).unwrap_or(false),
            show_nsfl: obj.get("show_nsfl").and_then(|x| x.as_bool()).unwrap_or(false),
            use_tag_weights: obj
                .get("use_tag_weights")
                .and_then(|x| x.as_bool())
                .unwrap_or(false),
        }
    }
    async fn botbooru_fetch_account(
        client: &reqwest::Client,
        token: &str,
    ) -> Result<BotbooruAuthResult, String> {
        let resp = client
            .get("https://botbooru.com/auth/me")
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .header("Accept", "application/json")
            .header("Authorization", format!("Bearer {}", token.trim()))
            .send()
            .await
            .map_err(|e| format!("Botbooru auth request failed: {}. Check connection.", e))?;
        if resp.status().as_u16() == 401 || resp.status().as_u16() == 403 {
            return Err("BOTBOORU_TOKEN_REJECTED".to_string());
        }
        if !resp.status().is_success() {
            return Err(format!("Botbooru auth returned status {}", resp.status()));
        }
        let json_val: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Botbooru account: {}", e))?;
        let refreshed = json_val
            .get("refreshed_token")
            .and_then(|t| t.as_str())
            .filter(|s| !s.trim().is_empty())
            .map(|s| s.to_string());
        Ok(BotbooruAuthResult {
            token: refreshed.unwrap_or_else(|| token.trim().to_string()),
            account: Self::parse_botbooru_account(&json_val),
        })
    }
    pub async fn botbooru_me(token: &str) -> Result<BotbooruAuthResult, String> {
        if token.trim().is_empty() {
            return Err("BOTBOORU_TOKEN_REJECTED".to_string());
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .map_err(|e| e.to_string())?;
        Self::botbooru_fetch_account(&client, token).await
    }
    pub async fn botbooru_set_show_nsfw(
        token: &str,
        enabled: bool,
    ) -> Result<BotbooruAuthResult, String> {
        let token = token.trim();
        if token.is_empty() {
            return Err("BOTBOORU_TOKEN_REJECTED".to_string());
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .patch("https://botbooru.com/auth/me")
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .header("Accept", "application/json")
            .header("Content-Type", "application/json")
            .header("Authorization", format!("Bearer {}", token))
            .json(&serde_json::json!({ "show_nsfw": enabled }))
            .send()
            .await
            .map_err(|e| format!("Botbooru account update failed: {}. Check connection.", e))?;
        if resp.status().as_u16() == 401 || resp.status().as_u16() == 403 {
            return Err("BOTBOORU_TOKEN_REJECTED".to_string());
        }
        if !resp.status().is_success() {
            return Err(format!("Botbooru account update returned status {}", resp.status()));
        }
        Self::botbooru_fetch_account(&client, token).await
    }
    fn parse_botbooru_tags(raw: Vec<RawBotbooruTag>) -> Vec<BotbooruTagEntry> {
        raw.into_iter()
            .filter_map(|t| {
                let name = t.name.trim().to_string();
                if name.is_empty() {
                    return None;
                }
                Some(BotbooruTagEntry {
                    name_lower: name.to_lowercase(),
                    name,
                    category: t.category,
                    count: t.count,
                    count_nsfw: t.count_nsfw,
                    count_nsfl: t.count_nsfl,
                    alias_of: t.alias_of.filter(|a| !a.trim().is_empty()),
                })
            })
            .collect()
    }
    async fn load_botbooru_tags() -> Result<Arc<Vec<BotbooruTagEntry>>, String> {
        let cache = BOTBOORU_TAG_CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(guard) = cache.lock() {
            if let Some(entry) = guard.as_ref() {
                if entry.fetched_at.elapsed().as_secs() < BOTBOORU_TAGS_TTL_SECS {
                    return Ok(entry.tags.clone());
                }
            }
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(25))
            .build()
            .map_err(|e| e.to_string())?;
        let response = client
            .get(BOTBOORU_TAGS_URL)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .header("Accept", "application/json")
            .send()
            .await;
        let resp = match response {
            Ok(resp) if resp.status().is_success() => resp,
            Ok(resp) => {
                if let Ok(guard) = cache.lock() {
                    if let Some(entry) = guard.as_ref() {
                        return Ok(entry.tags.clone());
                    }
                }
                return Err(format!("Botbooru tags returned status {}", resp.status()));
            }
            Err(e) => {
                if let Ok(guard) = cache.lock() {
                    if let Some(entry) = guard.as_ref() {
                        return Ok(entry.tags.clone());
                    }
                }
                return Err(format!(
                    "Botbooru tags request failed: {}. Check connection.",
                    e
                ));
            }
        };
        let raw: Vec<RawBotbooruTag> = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Botbooru tags: {}", e))?;
        let tags = Arc::new(Self::parse_botbooru_tags(raw));
        if let Ok(mut guard) = cache.lock() {
            *guard = Some(BotbooruTagCache {
                fetched_at: std::time::Instant::now(),
                tags: tags.clone(),
            });
        }
        Ok(tags)
    }
    fn filter_botbooru_tags(
        tags: &[BotbooruTagEntry],
        query: &str,
        limit: usize,
        include_nsfw: bool,
    ) -> Vec<BotbooruTagItem> {
        let limit = limit.clamp(1, 200);
        let q_raw = query
            .trim()
            .trim_start_matches(|c: char| c == '-' || c == '~' || c == '+');
        let q = q_raw
            .split_whitespace()
            .collect::<Vec<_>>()
            .join("_")
            .to_lowercase();
        let usable = |t: &BotbooruTagEntry| -> bool {
            let n = t.name.as_str();
            if n.is_empty()
                || n.starts_with('-')
                || n.starts_with('~')
                || n.starts_with('#')
            {
                return false;
            }
            !n.chars().any(|c| c.is_whitespace() || c == ',')
        };
        let word_needle = format!("_{}", q);
        let match_tier = |name_lower: &str| -> Option<u8> {
            if q.is_empty() {
                return Some(1);
            }
            if name_lower == q {
                Some(0)
            } else if name_lower.starts_with(&q) {
                Some(1)
            } else if name_lower.contains(&word_needle) {
                Some(2)
            } else {
                None
            }
        };
        let mut canonical_by_name: HashMap<String, usize> = HashMap::new();
        for (i, t) in tags.iter().enumerate() {
            if t.alias_of.is_some() || !usable(t) {
                continue;
            }
            match canonical_by_name.get(&t.name_lower) {
                Some(&prev)
                    if tags[prev].visible_count(include_nsfw)
                        >= t.visible_count(include_nsfw) => {}
                _ => {
                    canonical_by_name.insert(t.name_lower.clone(), i);
                }
            }
        }
        let mut picked: HashMap<String, (usize, u8, u64)> = HashMap::new();
        if q.is_empty() {
            for (name, &idx) in &canonical_by_name {
                let visible = tags[idx].visible_count(include_nsfw);
                picked.insert(name.clone(), (idx, 1, visible));
            }
        } else {
            for (name, &idx) in &canonical_by_name {
                if let Some(tier) = match_tier(name) {
                    let visible = tags[idx].visible_count(include_nsfw);
                    picked.insert(name.clone(), (idx, tier, visible));
                }
            }
            for t in tags.iter() {
                let Some(master) = t.alias_of.as_deref() else {
                    continue;
                };
                if !usable(t) || t.name_lower != q {
                    continue;
                }
                let master_lower = master.trim().to_lowercase();
                let Some(&master_idx) = canonical_by_name.get(&master_lower) else {
                    continue;
                };
                if picked.contains_key(&master_lower) {
                    continue;
                }
                let m = &tags[master_idx];
                if let Some(tier) = match_tier(&m.name_lower) {
                    picked.insert(
                        master_lower,
                        (master_idx, tier, m.visible_count(include_nsfw)),
                    );
                }
            }
        }
        let mut results: Vec<(u8, u64, usize)> = picked
            .into_values()
            .map(|(idx, tier, visible)| (tier, visible, idx))
            .collect();
        results.sort_by(|a, b| {
            a.0.cmp(&b.0)
                .then_with(|| b.1.cmp(&a.1))
                .then_with(|| tags[a.2].name.len().cmp(&tags[b.2].name.len()))
                .then_with(|| tags[a.2].name.cmp(&tags[b.2].name))
                .then_with(|| tags[a.2].category.cmp(&tags[b.2].category))
        });
        results.truncate(limit);
        results
            .into_iter()
            .map(|(_, visible, idx)| {
                let t = &tags[idx];
                BotbooruTagItem {
                    name: t.name.clone(),
                    category: t.category.clone(),
                    project_count: visible,
                }
            })
            .collect()
    }
    pub async fn search_botbooru_tags(
        query: &str,
        limit: u32,
        include_nsfw: bool,
    ) -> Result<Vec<BotbooruTagItem>, String> {
        let tags = Self::load_botbooru_tags().await?;
        Ok(Self::filter_botbooru_tags(&tags, query, limit as usize, include_nsfw))
    }
    pub fn build_botbooru_lorebook_search_url(
        query: &str,
        page: u32,
        nsfw: bool,
        sort: &str,
    ) -> String {
        let page = page.max(1);
        let limit = 50;
        let offset = (page - 1) * limit;
        let sort_param = Self::map_botbooru_sort(sort);
        let sfw_only = if nsfw { "false" } else { "true" };
        let mut url = format!(
            "https://botbooru.com/api/lorebooks?limit={}&offset={}&sort={}&sfw_only={}",
            limit, offset, sort_param, sfw_only
        );
        let q = query.trim();
        if !q.is_empty() {
            url.push_str(&format!("&q={}", urlencoding(q)));
        }
        url
    }
    pub async fn search_botbooru_lorebooks(
        query: &str,
        page: u32,
        nsfw: bool,
        sort: &str,
    ) -> Result<serde_json::Value, String> {
        let url = Self::build_botbooru_lorebook_search_url(query, page, nsfw, sort);
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .get(&url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
            .map_err(|e| format!("Botbooru lorebook search request failed: {}. Check connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Botbooru lorebook search returned status {}", resp.status()));
        }
        let json_val: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Botbooru lorebook response: {}", e))?;
        Ok(json_val)
    }
    pub async fn download_botbooru_lorebook(number: u64) -> Result<Vec<u8>, String> {
        let url = format!(
            "https://botbooru.com/api/lorebooks/{}/download.json",
            number
        );
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .get(&url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
            .map_err(|e| format!("Botbooru lorebook download failed: {}. Check connection.", e))?;
        if !resp.status().is_success() {
            return Err(format!("Botbooru lorebook returned status {}", resp.status()));
        }
        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("Botbooru lorebook download failed: {}", e))?;
        if bytes.len() > 50 * 1024 * 1024 {
            return Err("Botbooru lorebook is too large (max 50 MB).".to_string());
        }
        let mut value: serde_json::Value = serde_json::from_slice(&bytes)
            .map_err(|e| format!("Failed to parse Botbooru lorebook: {}", e))?;
        if !value.is_object() {
            return Err("Botbooru lorebook has an unexpected format".to_string());
        }
        if let Some(serde_json::Value::Object(map)) = value.get("entries") {
            value["entries"] =
                serde_json::Value::Array(map.values().cloned().collect());
        }
        serde_json::to_vec(&value).map_err(|e| format!("Failed to serialize Botbooru lorebook: {}", e))
    }
    pub async fn download_chub_card(full_path: &str) -> Result<ChubCardDownload, String> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(|e| e.to_string())?;
        let card_url = format!(
            "https://avatars.charhub.io/avatars/{}/chara_card_v2.png",
            Self::encode_url_segment(full_path)
        );
        let resp = client
            .get(&card_url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await;
        if let Ok(res) = resp {
            if res.status().is_success() {
                if let Ok(bytes) = res.bytes().await {
                    return Ok(ChubCardDownload { png_bytes: bytes.to_vec(), avatar: None });
                }
            }
        }
        let def_url = format!("https://api.chub.ai/api/characters/{}?full=true", Self::encode_url_segment(full_path));
        let def_resp = client
            .get(&def_url)
            .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
            .send()
            .await
            .map_err(|e| format!("Failed to fetch Chub card definition: {}", e))?;
        if !def_resp.status().is_success() {
            return Err(format!("Chub card definition returned status {}", def_resp.status()));
        }
        let def_json: serde_json::Value = def_resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Chub definition: {}", e))?;
        let node = def_json.get("node").unwrap_or(&def_json);
        let def = node.get("definition").unwrap_or(node);
        let name = def.get("name").and_then(|s| s.as_str()).unwrap_or("Chub Character");
        let description = def.get("description").and_then(|s| s.as_str()).unwrap_or("");
        let personality = def.get("personality").and_then(|s| s.as_str()).unwrap_or("");
        let scenario = def.get("scenario").and_then(|s| s.as_str()).unwrap_or("");
        let first_mes = def.get("first_mes").and_then(|s| s.as_str()).unwrap_or("");
        let mes_example = def.get("mes_example").and_then(|s| s.as_str()).unwrap_or("");
        let creator_notes = def
            .get("creator_notes")
            .or_else(|| def.get("creator_comment"))
            .or_else(|| node.get("creator_notes"))
            .and_then(|s| s.as_str())
            .map(|s| s.to_string());
        let system_prompt = def
            .get("system_prompt")
            .or_else(|| node.get("system_prompt"))
            .and_then(|s| s.as_str())
            .map(|s| s.to_string());
        let post_history_instructions = def
            .get("post_history_instructions")
            .or_else(|| node.get("post_history_instructions"))
            .and_then(|s| s.as_str())
            .map(|s| s.to_string());
        let tags: Vec<String> = def
            .get("tags")
            .or_else(|| node.get("tags"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        let alternate_greetings: Vec<String> = def
            .get("alternate_greetings")
            .or_else(|| node.get("alternate_greetings"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        let character_book = def
            .get("character_book")
            .or_else(|| def.get("embedded_lorebook"))
            .or_else(|| def.get("characterBook"))
            .or_else(|| node.get("character_book"))
            .or_else(|| node.get("embedded_lorebook"))
            .cloned();
        let extensions = def
            .get("extensions")
            .or_else(|| node.get("extensions"))
            .and_then(|v| serde_json::from_value(v.clone()).ok());
        let package = TavernCardV2Package {
            spec: "chara_card_v2".to_string(),
            spec_version: "2.0".to_string(),
            data: TavernCardV2Data {
                name: name.to_string(),
                description: description.to_string(),
                personality: personality.to_string(),
                scenario: scenario.to_string(),
                first_mes: first_mes.to_string(),
                mes_example: mes_example.to_string(),
                creator_notes,
                character_version: Some(env!("CARGO_PKG_VERSION").to_string()),
                system_prompt,
                post_history_instructions,
                tags,
                alternate_greetings,
                extensions,
                character_book,
                extra: HashMap::new(),
            },
        };
        let json_bytes = serde_json::to_vec(&package).map_err(|e| e.to_string())?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&json_bytes);
        let avatar: Option<(String, String)> = {
            let mut out: Option<(String, String)> = None;
            let av_url = format!("https://avatars.charhub.io/avatars/{}/avatar.webp", Self::encode_url_segment(full_path));
            if let Ok(res) = client.get(&av_url).send().await {
                if res.status().is_success() {
                    if let Ok(b) = res.bytes().await {
                        let bb = b.to_vec();
                        if Self::is_webp_image(&bb) {
                            let av_rel = Self::fallback_avatar_rel(full_path);
                            let dest = PathResolver::resolve_write(&av_rel);
                            if PathResolver::ensure_parent_dir(&dest).is_ok()
                                && std::fs::write(&dest, &bb).is_ok()
                            {
                                let data_url = format!(
                                    "data:image/webp;base64,{}",
                                    base64::engine::general_purpose::STANDARD.encode(&bb)
                                );
                                out = Some((av_rel, data_url));
                            }
                        }
                    }
                }
            }
            out
        };
        let base_png = Self::generate_minimal_png();
        let png_bytes = Self::inject_text_chunk(&base_png, "chara", &b64)?;
        Ok(ChubCardDownload { png_bytes, avatar })
    }
    pub fn parse_card_url(input: &str) -> Option<(String, String, Option<String>)> {
        let t = input.trim();
        if t.is_empty() {
            return None;
        }
        let normalized = if t.starts_with("http://") || t.starts_with("https://") {
            t.to_string()
        } else {
            format!("https://{}", t)
        };
        let after_scheme = normalized.splitn(2, "://").nth(1)?;
        let slash = after_scheme.find('/').unwrap_or(after_scheme.len());
        let host = after_scheme[..slash].to_lowercase();
        let path_full = if slash < after_scheme.len() {
            &after_scheme[slash..]
        } else {
            "/"
        };
        let path_no_q = path_full.split(['?', '#']).next()?;
        if path_no_q.to_lowercase().ends_with(".png") {
            return Some(("direct-png".to_string(), normalized, None));
        }
        let parts: Vec<&str> = path_no_q.split('/').filter(|s| !s.is_empty()).collect();
        if host.contains("botbooru") {
            let post_idx = parts.iter().position(|p| p.eq_ignore_ascii_case("post") || p.eq_ignore_ascii_case("posts"));
            let dl_idx = parts.iter().position(|p| p.eq_ignore_ascii_case("png") || p.eq_ignore_ascii_case("download"));
            let card_id = if let Some(idx) = post_idx {
                parts.get(idx + 1).copied()
            } else if let Some(idx) = dl_idx {
                parts.get(idx + 1).copied()
            } else if let Some(first) = parts.first() {
                if first.chars().all(|c| c.is_ascii_digit()) { Some(*first) } else { None }
            } else {
                None
            };
            if let Some(id) = card_id {
                let clean_id = id.split('?').next().unwrap_or(id);
                if !clean_id.is_empty() {
                    let dl = format!("https://botbooru.com/download/png/{}", Self::encode_url_segment(clean_id));
                    return Some(("botbooru".to_string(), dl, None));
                }
            }
        }
        if host == "realm.risuai.net" {
            let ["character", card_id] = parts.as_slice() else { return None };
            if uuid::Uuid::parse_str(card_id).is_err()
                && !(card_id.len() == 64 && card_id.bytes().all(|b| b.is_ascii_hexdigit()))
            {
                return None;
            }
            let dl = format!(
                "https://realm.risuai.net/api/v1/download/png-v3/{}",
                card_id
            );
            return Some(("risu".to_string(), dl, None));
        }
        if matches!(host.as_str(), "jannyai.com" | "www.jannyai.com" | "janitorai.com" | "www.janitorai.com") {
            let [route, slug, ..] = parts.as_slice() else { return None };
            if !matches!(*route, "character" | "characters") {
                return None;
            }
            let id = uuid::Uuid::parse_str(slug.get(..36)?).ok()?;
            if !matches!(slug.as_bytes().get(36), None | Some(b'_' | b'-')) {
                return None;
            }
            return Some((
                "janny".to_string(),
                "https://api.jannyai.com/api/v1/download".to_string(),
                Some(id.to_string()),
            ));
        }
        if host.contains("chub") {
            let full: Option<String> = {
                let idx = parts.iter().position(|p| p.eq_ignore_ascii_case("characters"));
                match idx {
                    Some(i) if parts.len() >= i + 3 => {
                        Some(format!("{}/{}", parts[i + 1], parts[i + 2]))
                    }
                    None if parts.len() >= 2 => Some(format!("{}/{}", parts[0], parts[1])),
                    _ => None,
                }
            };
            let full = full?;
            let mut it = full.splitn(2, '/');
            let a = it.next().unwrap_or("");
            let b = it.next().unwrap_or("");
            if a.is_empty() || b.is_empty() {
                return None;
            }
            let dl = format!(
                "https://api.chub.ai/api/characters/download?format=chara_card&fullPath={}/{}",
                Self::encode_url_segment(a), Self::encode_url_segment(b)
            );
            return Some(("chub".to_string(), dl, Some(full)));
        }
        if parts.len() >= 2 {
            let a = parts[parts.len() - 2];
            let b = parts[parts.len() - 1];
            if a.is_empty() || b.is_empty() {
                return None;
            }
            let dl = format!(
                "https://api.chub.ai/api/characters/download?format=chara_card&fullPath={}/{}",
                Self::encode_url_segment(a), Self::encode_url_segment(b)
            );
            return Some((
                "chub-fallback".to_string(),
                dl,
                Some(format!("{}/{}", a, b)),
            ));
        }
        None
    }
    pub async fn import_card_from_url(url: &str) -> Result<serde_json::Value, String> {
        let (kind, download_url, full_path) =
            Self::parse_card_url(url).ok_or_else(|| {
                "IMPORT_URL_UNSUPPORTED: use a Chub AI, RisuAI Realm, JannyAI or JanitorAI character link, or a direct PNG link.".to_string()
            })?;

        let url_lower = download_url.to_lowercase();
        if url_lower.contains("localhost")
            || url_lower.contains("127.0.0.1")
            || url_lower.contains("::1")
            || url_lower.contains("0.0.0.0")
            || url_lower.contains("192.168.")
            || url_lower.contains("10.")
            || url_lower.contains("172.16.")
            || url_lower.contains("169.254.")
        {
            return Err("IMPORT_URL_FORBIDDEN: Private network addresses are not allowed.".to_string());
        }

        let mut chub_avatar: Option<(String, String)> = None;
        let png_bytes: Vec<u8> = if (kind == "chub" || kind == "chub-fallback")
            && url.to_lowercase().contains("chub")
            && !url.to_lowercase().contains("avatars.charhub.io")
        {
            let fp = full_path.clone().unwrap_or_default();
            let dl = Self::download_chub_card(&fp).await?;
            chub_avatar = dl.avatar;
            dl.png_bytes
        } else {
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .map_err(|e| e.to_string())?;
            let mut resp = if kind == "janny" {
                let ticket: serde_json::Value = client.post(&download_url)
                    .json(&serde_json::json!({ "characterId": full_path }))
                    .send().await
                    .map_err(|e| format!("JannyAI request failed: {e}"))?
                    .error_for_status()
                    .map_err(|e| format!("JannyAI rejected the download: {e}"))?
                    .json().await
                    .map_err(|e| format!("Invalid JannyAI response: {e}"))?;
                let url = ticket["downloadUrl"].as_str()
                    .filter(|_| ticket["status"].as_str() == Some("ok"))
                    .ok_or("JannyAI does not have a downloadable copy of this character.")?;
                Self::fetch_janny_png(url).await?
            } else {
                client.get(&download_url)
                    .header("User-Agent", concat!("SoulOfWaifu/", env!("CARGO_PKG_VERSION")))
                    .send().await
                    .map_err(|e| format!("Card download failed: {e}. Check the link and connection."))?
            };
            if !resp.status().is_success() {
                let source = if kind == "risu" { "RisuAI Realm" } else if kind == "janny" { "JannyAI" } else { "Card host" };
                return Err(format!("{source} download returned HTTP {}.", resp.status()));
            }
            if let Some(len) = resp.content_length() {
                if len > 50 * 1024 * 1024 {
                    return Err("Card file is too large (max 50 MB).".to_string());
                }
            }
            let mut bytes = Vec::new();
            while let Some(chunk) = resp.chunk().await.map_err(|e| format!("Card download failed: {e}"))? {
                if bytes.len() + chunk.len() > 50 * 1024 * 1024 {
                    return Err("Card file is too large (max 50 MB).".to_string());
                }
                bytes.extend_from_slice(&chunk);
            }
            const PNG_SIG: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];
            if bytes.len() < 8 || &bytes[0..8] != PNG_SIG {
                return Err(
                    "IMPORT_URL_NOT_CARD: link did not return a card (PNG with embedded data expected).".to_string(),
                );
            }
            bytes
        };
        let tmp_rel = format!(
            "app/data/sandbox/card_import_{}.png",
            &uuid::Uuid::new_v4().to_string().replace('-', "")[..8]
        );
        let tmp_path = PathResolver::resolve_write(&tmp_rel);
        PathResolver::ensure_parent_dir(&tmp_path).map_err(|e| e.to_string())?;
        std::fs::write(&tmp_path, &png_bytes).map_err(|e| e.to_string())?;
        let imported = Self::import_png_card(
            &tmp_path.to_string_lossy().replace('\\', "/"),
        );
        let _ = std::fs::remove_file(&tmp_path);
        let mut imported = imported?;
        if let Some((av_rel, data_url)) = chub_avatar {
            imported["character_avatar"] = serde_json::Value::String(av_rel.clone());
            imported["avatar_data_url"] = serde_json::Value::String(data_url.clone());
            if let Some(data_obj) = imported.get_mut("data").and_then(|d| d.as_object_mut()) {
                data_obj.insert("character_avatar".to_string(), serde_json::Value::String(av_rel));
                data_obj.insert("avatar_data_url".to_string(), serde_json::Value::String(data_url));
            }
        }
        Ok(imported)
    }
    async fn fetch_janny_png(raw_url: &str) -> Result<reqwest::Response, String> {
        let mut url = reqwest::Url::parse(raw_url).map_err(|_| "Invalid JannyAI file URL")?;
        for _ in 0..5 {
            let host = url.domain().filter(|host| host.contains('.'))
                .filter(|_| url.scheme() == "https" && url.port_or_known_default() == Some(443)
                    && url.username().is_empty() && url.password().is_none())
                .ok_or("Invalid JannyAI file host")?;
            let addresses: Vec<_> = tokio::time::timeout(
                std::time::Duration::from_secs(5), tokio::net::lookup_host((host, 443))
            ).await.map_err(|_| "JannyAI file host lookup timed out")?
                .map_err(|_| "Could not resolve JannyAI file host")?.collect();
            if addresses.is_empty() || addresses.iter().any(|addr| match addr.ip() {
                std::net::IpAddr::V4(ip) => {
                    let [a, b, _, _] = ip.octets();
                    ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_documentation()
                        || a == 0 || a >= 224 || (a == 100 && (64..=127).contains(&b))
                        || (a == 192 && b == 0) || (a == 198 && (b == 18 || b == 19))
                }
                std::net::IpAddr::V6(ip) => {
                    let [a, b, ..] = ip.segments();
                    a & 0xe000 != 0x2000 || a == 0x2002 || (a == 0x2001 && (b < 0x0200 || b == 0x0db8))
                }
            }) {
                return Err("JannyAI file host resolved to a restricted address".to_string());
            }
            let response = reqwest::Client::builder()
                .no_proxy()
                .redirect(reqwest::redirect::Policy::none())
                .resolve_to_addrs(host, &addresses)
                .timeout(std::time::Duration::from_secs(30))
                .build().map_err(|e| e.to_string())?
                .get(url.clone()).send().await.map_err(|e| format!("JannyAI file download failed: {}", e.without_url()))?;
            if !response.status().is_redirection() {
                return Ok(response);
            }
            let location = response.headers().get(reqwest::header::LOCATION)
                .and_then(|value| value.to_str().ok()).ok_or("Invalid JannyAI file redirect")?;
            url = url.join(location).map_err(|_| "Invalid JannyAI file redirect")?;
        }
        Err("Too many JannyAI file redirects".to_string())
    }
}
fn urlencoding(input: &str) -> String {
    let mut out = String::new();
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' || b == b'~' {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}
