use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use crate::services::app_logger::AppLogger;
use crate::services::path_resolver::PathResolver;
use crate::services::StorageService;
const CONSENT_REL: &str = "app/configuration/consent.json";
const LOG_TARGET: &str = "consent";
pub const DOCUMENTS: &[(&str, &str)] = &[("eula", "docs/EULA.txt")];
pub const MINIMUM_AGE: u8 = 18;
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsentDocument {
    pub id: String,
    pub title: String,
    pub available: bool,
    pub required: bool,
    pub body: String,
    #[serde(default)]
    pub searched_path: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsentStatus {
    pub required: bool,
    pub accepted: bool,
    pub app_version: String,
    pub accepted_at: Option<i64>,
    pub accepted_app_version: Option<String>,
    pub stale: bool,
    pub documents: Vec<ConsentDocument>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsentRecord {
    pub accepted_at: i64,
    pub app_version: String,
    pub documents_digest: String,
    pub age_confirmed: bool,
    #[serde(default)]
    pub terms_read: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsentRequest {
    pub age_confirmed: bool,
    pub terms_read: bool,
}
pub struct ConsentService;
fn consent_path() -> PathBuf {
    PathResolver::resolve_write(CONSENT_REL)
}
fn documents_digest() -> String {
    use md5::Digest;
    let mut h = md5::Md5::new();
    for (id, rel) in DOCUMENTS {
        h.update(id.as_bytes());
        match std::fs::read(PathResolver::resolve(rel)) {
            Ok(bytes) => {
                h.update(&(bytes.len() as u64).to_le_bytes());
                h.update(&bytes);
            }
            Err(_) => {
                h.update(b"<missing>");
            }
        }
    }
    format!("{:x}", md5::Digest::finalize(h))
}
fn read_record() -> Option<ConsentRecord> {
    let path = consent_path();
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}
fn titles() -> Vec<(&'static str, &'static str)> {
    vec![(
        "eula",
        "Soul of Waifu End-User License Agreement (EULA / SoW-SAL 1.0)",
    )]
}
impl ConsentService {
    pub fn documents() -> Vec<ConsentDocument> {
        titles()
            .into_iter()
            .zip(DOCUMENTS.iter())
            .map(|((id, title), (_, rel))| {
                let full = PathResolver::resolve(rel);
                let searched = full.to_string_lossy().to_string();
                match std::fs::read_to_string(&full) {
                    Ok(body) => ConsentDocument {
                        id: id.to_string(),
                        title: title.to_string(),
                        available: true,
                        required: true,
                        body,
                        searched_path: searched,
                    },
                    Err(e) => {
                        AppLogger::error(
                            LOG_TARGET,
                            &format!("Consent document {} missing at {}: {}", id, full.display(), e),
                        );
                        ConsentDocument {
                            id: id.to_string(),
                            title: title.to_string(),
                            available: false,
                            required: true,
                            body: String::new(),
                            searched_path: searched,
                        }
                    }
                }
            })
            .collect()
    }
    pub fn status() -> ConsentStatus {
        let docs = Self::documents();
        let all_present = docs.iter().all(|d| d.available);
        let digest = documents_digest();
        let record = read_record();
        let stale = record
            .as_ref()
            .map(|r| r.documents_digest != digest)
            .unwrap_or(false);
        let accepted = record
            .as_ref()
            .map(|r| r.age_confirmed && r.terms_read)
            .unwrap_or(false);
        ConsentStatus {
            required: !accepted || stale || !all_present,
            accepted: accepted && !stale && all_present,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            accepted_at: record.as_ref().map(|r| r.accepted_at),
            accepted_app_version: record.as_ref().map(|r| r.app_version.clone()),
            stale,
            documents: docs,
        }
    }
    pub fn accept(req: &ConsentRequest) -> Result<ConsentStatus, String> {
        if !req.age_confirmed {
            return Err(format!(
                "You must confirm you are {} or older to use this software.",
                MINIMUM_AGE
            ));
        }
        if !req.terms_read {
            return Err(
                "The license documents must be displayed before consent can be recorded."
                    .to_string(),
            );
        }
        let status = Self::status();
        let missing: Vec<&str> = status
            .documents
            .iter()
            .filter(|d| !d.available)
            .map(|d| d.id.as_str())
            .collect();
        if !missing.is_empty() {
            return Err(format!(
                "Cannot record consent: these documents are missing from the installation: {}.",
                missing.join(", ")
            ));
        }
        let record = ConsentRecord {
            accepted_at: chrono::Utc::now().timestamp(),
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            documents_digest: documents_digest(),
            age_confirmed: req.age_confirmed,
            terms_read: req.terms_read,
        };
        StorageService::atomic_write_json(&consent_path(), &record)
            .map_err(|e| format!("Could not save consent: {}", e))?;
        AppLogger::info(LOG_TARGET, "License terms accepted.");
        Ok(Self::status())
    }
    pub fn revoke() -> Result<ConsentStatus, String> {
        let path = consent_path();
        if path.exists() {
            std::fs::remove_file(&path).map_err(|e| e.to_string())?;
            AppLogger::info(LOG_TARGET, "License consent withdrawn.");
        }
        Ok(Self::status())
    }
}
