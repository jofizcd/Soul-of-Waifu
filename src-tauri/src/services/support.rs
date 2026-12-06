use serde::{Deserialize, Serialize};
use crate::services::app_logger::AppLogger;
use crate::services::migration::{MigrationRunner, CURRENT_DATA_FORMAT, LEGACY_DATA_FORMAT};
use crate::services::path_resolver::PathResolver;
pub const SUPPORT_DISCORD_INVITE: &str = "https://discord.com/invite/6vFtQGVfxM";
pub const SUPPORT_REPO: &str = "https://github.com/jofizcd/Soul-of-Waifu";
pub const SUPPORT_SECURITY: &str =
    "https://github.com/jofizcd/Soul-of-Waifu/security/advisories/new";
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupportReport {
    pub markdown: String,
    pub app_version: String,
    pub os: String,
    pub arch: String,
    pub data_format_version: u32,
    pub channel: String,
    pub log_lines_included: usize,
    pub redaction_notes: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupportBuildInfo {
    pub app_version: String,
    pub os: String,
    pub os_version: String,
    pub arch: String,
    pub channel: String,
    pub data_format_version: u32,
    pub data_format_known: bool,
    pub log_dir: String,
    pub data_root: String,
    pub write_root_is_program_folder: bool,
}
pub struct SupportService;
impl SupportService {
    pub fn channel() -> String {
        if cfg!(debug_assertions) {
            return "dev".to_string();
        }
        "stable".to_string()
    }
    pub fn build_info() -> SupportBuildInfo {
        let manifest = MigrationRunner::read_manifest();
        let data_root = PathResolver::resolve_write("app");
        let program_root = PathResolver::get_app_root();
        SupportBuildInfo {
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            os: std::env::consts::OS.to_string(),
            os_version: os_version(),
            arch: std::env::consts::ARCH.to_string(),
            channel: Self::channel(),
            data_format_version: manifest.data_format_version,
            data_format_known: manifest.data_format_version > LEGACY_DATA_FORMAT
                && manifest.data_format_version <= CURRENT_DATA_FORMAT,
            log_dir: PathResolver::resolve_write("logs")
                .to_string_lossy()
                .to_string(),
            data_root: data_root.to_string_lossy().to_string(),
            write_root_is_program_folder: data_root.starts_with(&program_root),
        }
    }
    pub fn build_report(log_lines: usize) -> SupportReport {
        let info = Self::build_info();
        let wanted = log_lines.clamp(20, 500);
        let raw = AppLogger::tail(wanted);
        let (redacted, notes) = redact_log_lines(&raw);
        let mut md = String::new();
        md.push_str("**Soul of Waifu — problem report**\n\n");
        md.push_str("```\n");
        md.push_str(&format!("version        {}\n", info.app_version));
        md.push_str(&format!("channel        {}\n", info.channel));
        md.push_str(&format!("os             {} ({})\n", info.os, info.os_version));
        md.push_str(&format!("arch           {}\n", info.arch));
        md.push_str(&format!(
            "data format    {} (expected {})\n",
            info.data_format_version, CURRENT_DATA_FORMAT
        ));
        if info.write_root_is_program_folder {
            md.push_str("data root      program folder (portable layout)\n");
        }
        md.push_str("\n--- what happened ---\n\n");
        md.push_str("<describe what you did and what you expected>\n\n");
        md.push_str("--- last log lines ---\n\n");
        if redacted.is_empty() {
            md.push_str("(no log lines available)\n");
        } else {
            md.push_str(&redacted.join("\n"));
            md.push('\n');
        }
        md.push_str("```\n");
        md.push_str(&format!(
            "\nGenerated locally by Soul of Waifu v{}. Nothing was uploaded: this block is only in your clipboard until you paste it.",
            info.app_version
        ));
        SupportReport {
            markdown: md,
            app_version: info.app_version,
            os: info.os,
            arch: info.arch,
            data_format_version: info.data_format_version,
            channel: info.channel,
            log_lines_included: redacted.len(),
            redaction_notes: notes,
        }
    }
    pub fn title(report: &SupportReport) -> String {
        format!(
            "[{}] v{} on {} {} ({} log lines)",
            report.channel, report.app_version, report.os, report.arch, report.log_lines_included
        )
    }
}
fn os_version() -> String {
    let v = sysinfo::System::os_version().unwrap_or_default().trim().to_string();
    if v.is_empty() {
        "unknown".to_string()
    } else {
        v
    }
}
pub fn redact_log_lines(lines: &[String]) -> (Vec<String>, Vec<String>) {
    let mut out = Vec::with_capacity(lines.len());
    let mut notes: Vec<String> = Vec::new();
    let mut note = |s: &str| {
        if !notes.iter().any(|n| n == s) {
            notes.push(s.to_string());
        }
    };
    for line in lines {
        let redacted = redact_log_line(line, &mut |m| note(m));
        if !redacted.trim().is_empty() {
            out.push(redacted);
        }
    }
    if !notes.is_empty() {
        out.push(format!("[redacted in report: {}]", notes.join(", ")));
    }
    (out, notes)
}
pub fn redact_log_line(line: &str, note: &mut dyn FnMut(&str)) -> String {
    let mut s = line.to_string();
    let rules: &[(&str, &str)] = &[
        (r"\([^(),;:=\r\n*]{1,80}\)", "(*)"),
        (
            r#"(?i)\b(model|tokenizer|model_path|exe|path|file|dir|dir_path|log_dir|dll|binary)\s*=\s*[^\s,;"'*][^\s,;"']*"#,
            "$1=*",
        ),
        (r#"[A-Za-z]:\\[^\s,\])"']*"#, "*"),
        (r#"\\\\[^\s,\])"']+"#, "*"),
        (r"(?:/[\w.\-]+){2,}/?", "*"),
        (r#"(https?://[^\s?]+)\?[^\s"']+"#, "$1"),
        (r"(?i)%[A-Za-z_]+%\\", ""),
        (r"/(?:home|Users)/[^/\s]+", "/*"),
    ];
    for (pat, rep) in rules {
        match regex::Regex::new(pat) {
            Ok(re) => {
                if re.is_match(&s) {
                    note(pat);
                    s = re.replace_all(&s, *rep).into_owned();
                }
            }
            Err(e) => {
                crate::services::AppLogger::error(
                    "support",
                    &format!("Redaction rule {:?} is invalid: {}", pat, e),
                );
            }
        }
    }
    let quoted = regex::Regex::new(r#"(?i)\b(you|she|he|assistant|user|char)\s*:\s*[^\r\n]{4,}"#);
    match quoted {
        Ok(re) if re.is_match(&s) => {
            note("possible chat text");
            s = re.replace_all(&s, "[message removed]").into_owned();
        }
        _ => {}
    }
    s
}
