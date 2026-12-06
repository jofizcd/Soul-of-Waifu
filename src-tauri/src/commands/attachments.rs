use crate::services::{AppLogger, PathResolver};
const MAX_ATTACHMENT_BYTES: usize = 24 * 1024 * 1024;
const MAX_STEM_CHARS: usize = 80;
pub fn safe_file_name(raw: &str) -> String {
    let normalized = raw.replace('\\', "/");
    let base = normalized.rsplit('/').next().unwrap_or("").trim();
    let base = base.trim_matches('.');
    if base.is_empty() {
        return "file".to_string();
    }
    let (stem, ext) = match base.rfind('.') {
        Some(i) if i > 0 => (&base[..i], &base[i..]),
        _ => (base, ""),
    };
    let clean_stem: String = stem
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let clean_stem = clean_stem.trim_matches('_');
    let stem: String = clean_stem.chars().take(MAX_STEM_CHARS).collect();
    let stem = stem.trim_matches('_');
    let stem = if stem.is_empty() { "file" } else { stem };
    let ext: String = ext
        .chars()
        .take(16)
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' {
                c
            } else {
                '_'
            }
        })
        .collect();
    format!("{stem}{ext}")
}
fn resolve_attachment_path(character_name: &str, relative: &str) -> Result<std::path::PathBuf, String> {
    let rel = relative.trim().replace('\\', "/");
    if rel.is_empty() {
        return Err("ATTACH_PATH_EMPTY".to_string());
    }
    if rel.starts_with('/') || rel.contains(':') {
        return Err(
            "ATTACH_PATH_NOT_RELATIVE: only a path inside the character folder is allowed".to_string(),
        );
    }
    if rel.split('/').any(|seg| seg == ".." || seg.is_empty()) {
        return Err("ATTACH_PATH_TRAVERSAL: `..` is not allowed in a stored attachment path".to_string());
    }
    if !rel.starts_with("attachments/") {
        return Err(
            "ATTACH_PATH_SCOPE: only `attachments/<message>/<file>` references are allowed".to_string(),
        );
    }
    if character_name.trim().is_empty() {
        return Err("ATTACH_NO_CHARACTER".to_string());
    }
    let stem = PathResolver::unique_stem(character_name);
    let candidates = vec![
        format!("app/data/attachments/{stem}/{}", rel.trim_start_matches("attachments/")),
        format!("app/data/attachments/{stem}/{rel}"),
        format!("app/data/{stem}/{rel}"),
    ];
    for candidate in candidates {
        let full = PathResolver::resolve(&candidate);
        if full.is_file() {
            return Ok(full);
        }
    }
    Err(format!(
        "ATTACH_FILE_MISSING: no attachment for {rel} under app/data/attachments/{stem}/"
    ))
}
#[tauri::command]
pub fn save_chat_attachment(
    character_name: String,
    message_id: String,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    if bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err(format!(
            "ATTACH_TOO_LARGE: {} bytes exceeds the {} MiB backend cap",
            bytes.len(),
            MAX_ATTACHMENT_BYTES / (1024 * 1024)
        ));
    }
    if character_name.trim().is_empty() {
        return Err("ATTACH_NO_CHARACTER".to_string());
    }
    let safe_msg: String = message_id
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if safe_msg.trim_matches('_').is_empty() {
        return Err("ATTACH_BAD_MESSAGE_ID".to_string());
    }
    let stem = PathResolver::unique_stem(&character_name);
    let dir = PathResolver::resolve_write(&format!("app/data/attachments/{stem}/{safe_msg}"));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe = safe_file_name(&file_name);
    let target = {
        let candidate = dir.join(&safe);
        if !candidate.is_file() {
            candidate
        } else {
            let (stem_part, ext_part) = match safe.rfind('.') {
                Some(i) if i > 0 => (safe[..i].to_string(), safe[i..].to_string()),
                _ => (safe.clone(), String::new()),
            };
            let mut n = 2u32;
            loop {
                let next = dir.join(format!("{stem_part}_{n}{ext_part}"));
                if !next.is_file() {
                    break next;
                }
                n += 1;
                if n > 9999 {
                    return Err("ATTACH_TOO_MANY_FILES".to_string());
                }
            }
        }
    };
    if !target.starts_with(&dir) {
        return Err("ATTACH_PATH_TRAVERSAL".to_string());
    }
    std::fs::write(&target, &bytes).map_err(|e| e.to_string())?;
    let file = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file")
        .to_string();
    let rel = format!("attachments/{safe_msg}/{file}");
    let res: Result<(), String> = Ok(());
    AppLogger::op_end("attachments", &res, |_| {
        format!("saved {rel} ({} bytes)", bytes.len())
    });
    Ok(rel)
}
#[tauri::command]
pub fn resolve_chat_attachment(character_name: String, relative: String) -> Result<String, String> {
    let full = resolve_attachment_path(&character_name, &relative)?;
    Ok(full.to_string_lossy().replace('\\', "/"))
}
#[tauri::command]
pub fn read_chat_attachment(character_name: String, relative: String) -> Result<Vec<u8>, String> {
    let full = resolve_attachment_path(&character_name, &relative)?;
    let meta = std::fs::metadata(&full).map_err(|e| e.to_string())?;
    if meta.len() > MAX_ATTACHMENT_BYTES as u64 {
        return Err("ATTACH_TOO_LARGE: stored file exceeds the read cap".to_string());
    }
    std::fs::read(&full).map_err(|e| e.to_string())
}
