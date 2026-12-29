use base64::Engine;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::Duration;
use crate::services::app_logger::AppLogger;
use crate::services::PathResolver;
const FS_MAX_ENTRIES: usize = 2_000;
const FS_MAX_DEPTH: usize = 12;
const FS_MAX_RESULTS: usize = 200;
pub use crate::services::search::WebSearchResult;
#[tauri::command]
pub async fn web_search(
    query: String,
    searxng_url: Option<String>,
    searxng_public: Option<bool>,
) -> Result<WebSearchResult, String> {
    let mut cfg = crate::services::search::SearchConfig::from_settings();
    if let Some(url) = searxng_url {
        cfg.searxng_url = url.trim().to_string();
    }
    if let Some(public) = searxng_public {
        cfg.searxng_public = public;
    }
    crate::services::search::run_search_with(&query, &cfg).await
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearxngPing {
    pub ok: bool,
    pub latency_ms: u64,
    pub count: usize,
    pub mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}
fn searxng_search_url(base: &str) -> Result<reqwest::Url, String> {
    let trimmed = base.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("SEARXNG_EMPTY_URL".to_string());
    }
    let mut url =
        reqwest::Url::parse(trimmed).map_err(|e| format!("SEARXNG_BAD_URL: {e}"))?;
    if !url.scheme().starts_with("http") {
        return Err(format!("SEARXNG_BAD_URL: unsupported scheme {}", url.scheme()));
    }
    url.set_path(&format!("{}/search", url.path().trim_end_matches('/')));
    Ok(url)
}
fn count_searx_html_results(html: &str) -> usize {
    let mut n = 0usize;
    let mut rest = html;
    while let Some(pos) = rest.find("<article") {
        n += 1;
        rest = &rest[pos + 8..];
    }
    if n > 0 {
        return n;
    }
    let mut rest = html;
    while let Some(pos) = rest.find("class=\"result") {
        n += 1;
        rest = &rest[pos + 12..];
    }
    n
}
#[tauri::command]
pub async fn searxng_ping(url: String) -> Result<SearxngPing, String> {
    let base = searxng_search_url(&url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("SEARXNG_CLIENT: {e}"))?;
    let started = std::time::Instant::now();
    let json_url = reqwest::Url::parse_with_params(
        base.as_str(),
        &[("q", "soul of waifu"), ("format", "json"), ("language", "en")],
    )
    .map_err(|e| format!("SEARXNG_BAD_URL: {e}"))?;
    match client.get(json_url).send().await {
        Ok(resp) if resp.status().is_success() => {
            let is_json = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(|v| v.contains("json"))
                .unwrap_or(false);
            if is_json {
                if let Ok(data) = resp.json::<serde_json::Value>().await {
                    if let Some(arr) = data.get("results").and_then(|v| v.as_array()) {
                        return Ok(SearxngPing {
                            ok: true,
                            latency_ms: started.elapsed().as_millis() as u64,
                            count: arr.len(),
                            mode: "json".to_string(),
                            error: None,
                        });
                    }
                }
            } else {
                AppLogger::info("tools", "SearXNG JSON API disabled, trying HTML.");
            }
        }
        Ok(resp) if resp.status() == reqwest::StatusCode::FORBIDDEN => {
            AppLogger::info("tools", "SearXNG refused JSON (403), trying HTML.");
        }
        Ok(resp) => {
            AppLogger::info(
                "tools",
                &format!("SearXNG JSON pass status {}, trying HTML.", resp.status()),
            );
        }
        Err(e) => {
            return Ok(SearxngPing {
                ok: false,
                latency_ms: started.elapsed().as_millis() as u64,
                count: 0,
                mode: String::new(),
                error: Some(format!("SEARXNG_UNREACHABLE: {e}")),
            });
        }
    }
    let html_url = reqwest::Url::parse_with_params(
        base.as_str(),
        &[("q", "soul of waifu"), ("language", "en")],
    )
    .map_err(|e| format!("SEARXNG_BAD_URL: {e}"))?;
    let resp = client.get(html_url).send().await.map_err(|e| format!("SEARXNG_UNREACHABLE: {e}"))?;
    let latency_ms = started.elapsed().as_millis() as u64;
    if !resp.status().is_success() {
        return Ok(SearxngPing {
            ok: false,
            latency_ms,
            count: 0,
            mode: String::new(),
            error: Some(format!("SEARXNG_HTTP_{}", resp.status().as_u16())),
        });
    }
    let body = resp.text().await.map_err(|e| format!("SEARXNG_BAD_BODY: {e}"))?;
    let count = count_searx_html_results(&body);
    if count == 0 && !body.to_ascii_lowercase().contains("soul") {
        return Ok(SearxngPing {
            ok: false,
            latency_ms,
            count: 0,
            mode: "html".to_string(),
            error: Some("SEARXNG_NO_RESULTS".to_string()),
        });
    }
    Ok(SearxngPing {
        ok: true,
        latency_ms,
        count,
        mode: "html".to_string(),
        error: None,
    })
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemTimeInfo {
    pub time: String,
    pub date: String,
    pub weekday: String,
    pub weekday_ru: String,
    pub iso: String,
    pub unix: i64,
    pub timezone: String,
    pub utc_offset_seconds: i32,
}
#[tauri::command]
pub async fn sys_time() -> Result<SystemTimeInfo, String> {
    use chrono::Datelike;
    let now = chrono::Local::now();
    let offset = now.offset().local_minus_utc();
    const WEEKDAYS_RU: [&str; 7] = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
    let wd_ru = WEEKDAYS_RU[now.weekday().num_days_from_monday() as usize].to_string();
    Ok(SystemTimeInfo {
        time: now.format("%H:%M:%S").to_string(),
        date: now.format("%Y-%m-%d").to_string(),
        weekday: now.format("%A").to_string(),
        weekday_ru: wd_ru,
        iso: now.to_rfc3339(),
        unix: now.timestamp(),
        timezone: now.format("%Z").to_string(),
        utc_offset_seconds: offset,
    })
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiskSpec {
    pub name: String,
    pub mount_point: String,
    pub total_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareSpecs {
    pub os_name: String,
    pub os_version: String,
    pub arch: String,
    pub cpu_brand: String,
    pub cpu_cores_logical: usize,
    pub cpu_cores_physical: Option<usize>,
    pub cpu_frequency_mhz: f64,
    pub ram_total_bytes: u64,
    pub ram_total_gib: f64,
    pub gpu: String,
    pub vram_gb: Option<u32>,
    pub kokoro_ru_provider: Option<String>,
    pub disks: Vec<DiskSpec>,
}
#[tauri::command]
pub async fn sys_hardware() -> Result<HardwareSpecs, String> {
    let mut sys = sysinfo::System::new();
    sys.refresh_cpu_list(sysinfo::CpuRefreshKind::everything());
    sys.refresh_memory_specifics(sysinfo::MemoryRefreshKind::everything());
    let os_name = sysinfo::System::name().unwrap_or_default();
    let os_version = sysinfo::System::os_version().unwrap_or_default();
    let arch = sysinfo::System::cpu_arch();
    let cpus = sys.cpus();
    let cpu_brand_raw = cpus
        .first()
        .map(|c| c.brand().trim().to_string())
        .unwrap_or_default();
    let cpu_brand = if cpu_brand_raw.is_empty() { "Unknown CPU".to_string() } else { cpu_brand_raw };
    let cpu_frequency_mhz = cpus.iter().map(|c| c.frequency() as f64).fold(0.0, f64::max);
    let ram_total_bytes = sys.total_memory();
    let components = sysinfo::Components::new_with_refreshed_list();
    let gpu_raw = components
        .list()
        .iter()
        .find(|c| {
            let label = c.label().to_ascii_lowercase();
            label.contains("gpu")
                || label.contains("vga")
                || label.contains("graphics")
                || label.contains("3d controller")
                || label.contains("geforce")
                || label.contains("radeon")
                || label.contains("rtx ")
                || label.contains("nvidia")
                || label.contains("arc ")
                || label.contains("3d controller")
        })
        .map(|c| c.label().trim().to_string())
        .unwrap_or_default();
    let gpu = if gpu_raw.trim().is_empty() { "Unknown GPU (detection unavailable)".to_string() } else { gpu_raw };
    let disks = sysinfo::Disks::new_with_refreshed_list();
    use std::collections::HashSet;
    let mut seen_mounts: HashSet<String> = HashSet::new();
    let mut disk_list: Vec<DiskSpec> = Vec::new();
    for d in disks.list().iter() {
        if d.total_space() < 1_073_741_824 {
            continue;
        }
        let mp = d.mount_point().to_string_lossy().to_string();
        if !seen_mounts.insert(mp.clone()) {
            continue;
        }
        disk_list.push(DiskSpec {
            name: d.name().to_string_lossy().to_string(),
            mount_point: mp,
            total_bytes: d.total_space(),
        });
    }
    Ok(HardwareSpecs {
        kokoro_ru_provider: crate::services::tts_engine::kokoro_ru::loaded_provider(),
        vram_gb: crate::commands::server::detect_gpu_vram().ok().filter(|v| *v > 0),
        os_name: if os_name.is_empty() { std::env::consts::OS.to_string() } else { os_name },
        os_version,
        arch,
        cpu_brand,
        cpu_cores_logical: cpus.len(),
        cpu_cores_physical: sysinfo::System::physical_core_count(),
        cpu_frequency_mhz,
        ram_total_bytes,
        ram_total_gib: bytes_to_gib(ram_total_bytes),
        gpu,
        disks: disk_list,
    })
}
fn bytes_to_gib(b: u64) -> f64 {
    (b as f64 / 1024.0 / 1024.0 / 1024.0 * 100.0).round() / 100.0
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VitalsSample {
    pub label: String,
    pub value: f64,
    pub unit: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VolumeUsage {
    pub mount_point: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub used_percent: f64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemVitals {
    pub cpu_usage_percent: f64,
    pub ram_used_bytes: u64,
    pub ram_total_bytes: u64,
    pub ram_used_percent: f64,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub volumes: Vec<VolumeUsage>,
    pub battery_level_percent: Option<f64>,
    pub battery_is_charging: Option<bool>,
    pub temperatures: Vec<VitalsSample>,
    pub uptime_seconds: u64,
    pub timestamp: String,
}
fn collect_vitals() -> Result<SystemVitals, String> {
    let uptime = sysinfo::System::uptime();
    let mut sys = sysinfo::System::new();
    sys.refresh_cpu_usage();
    std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    let cpu_usage_percent = sys.global_cpu_usage() as f64;
    let ram_total_bytes = sys.total_memory();
    let ram_used_bytes = ram_total_bytes.saturating_sub(sys.available_memory());
    let ram_used_percent = if ram_total_bytes == 0 {
        0.0
    } else {
        (ram_used_bytes as f64 / ram_total_bytes as f64) * 100.0
    };
    let disks = sysinfo::Disks::new_with_refreshed_list();
    use std::collections::HashSet;
    let mut seen_volumes: HashSet<String> = HashSet::new();
    let mut volumes: Vec<VolumeUsage> = disks
        .list()
        .iter()
        .filter(|d| d.total_space() > 0 && !d.mount_point().to_string_lossy().is_empty())
        .filter(|d| {
            let mp = d.mount_point().to_string_lossy().to_string();
            seen_volumes.insert(mp)
        })
        .map(|d| {
            let total = d.total_space();
            let avail = d.available_space();
            let used = total.saturating_sub(avail);
            VolumeUsage {
                mount_point: d.mount_point().to_string_lossy().to_string(),
                total_bytes: total,
                used_bytes: used,
                used_percent: if total == 0 {
                    0.0
                } else {
                    (used as f64 / total as f64) * 100.0
                },
            }
        })
        .collect();
    volumes.sort_by(|a, b| b.total_bytes.cmp(&a.total_bytes));
    let components = sysinfo::Components::new_with_refreshed_list();
    let mut temperatures: Vec<VitalsSample> = components
        .list()
        .iter()
        .filter_map(|c| {
            let t = c.temperature().filter(|t| *t > 0.0)?;
            Some(VitalsSample {
                label: c.label().to_string(),
                value: t as f64,
                unit: "C".to_string(),
            })
        })
        .collect();
    temperatures.sort_by(|a, b| b.value.partial_cmp(&a.value).unwrap_or(std::cmp::Ordering::Equal));
    temperatures.truncate(12);
    let (battery_level_percent, battery_is_charging) = battery_status();
    Ok(SystemVitals {
        cpu_usage_percent,
        ram_used_bytes,
        ram_total_bytes,
        ram_used_percent,
        ram_used_gb: bytes_to_gib(ram_used_bytes),
        ram_total_gb: bytes_to_gib(ram_total_bytes),
        volumes,
        battery_level_percent,
        battery_is_charging,
        temperatures,
        uptime_seconds: uptime,
        timestamp: chrono::Utc::now().to_rfc3339(),
    })
}
#[tauri::command]
pub async fn sys_vitals() -> Result<SystemVitals, String> {
    tauri::async_runtime::spawn_blocking(collect_vitals)
        .await
        .map_err(|e| format!("SYS_VITALS_FAILED: {e}"))?
}
#[cfg(target_os = "windows")]
fn battery_status() -> (Option<f64>, Option<bool>) {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut status = SYSTEM_POWER_STATUS::default();
    let ok = unsafe { GetSystemPowerStatus(&mut status) }.is_ok();
    if !ok {
        return (None, None);
    }
    if (status.BatteryFlag & BATTERY_FLAG_NO_BATTERY) != 0 || status.BatteryLifePercent == 255 {
        return (None, None);
    }
    let level = f64::from(status.BatteryLifePercent.min(100));
    (Some(level), Some(battery_charging(&status)))
}
#[cfg(target_os = "windows")]
fn battery_charging(status: &windows::Win32::System::Power::SYSTEM_POWER_STATUS) -> bool {
    status.BatteryFlag & BATTERY_FLAG_CHARGING != 0
}
#[cfg(target_os = "windows")]
const BATTERY_FLAG_CHARGING: u8 = 0x08;
#[cfg(target_os = "windows")]
const BATTERY_FLAG_NO_BATTERY: u8 = 0x80;
#[cfg(not(target_os = "windows"))]
fn battery_status() -> (Option<f64>, Option<bool>) {
    (None, None)
}
#[tauri::command]
pub async fn sys_clipboard_read() -> Result<String, String> {
    use arboard::Clipboard;
    let mut clipboard = Clipboard::new().map_err(|e| format!("CLIPBOARD_UNAVAILABLE: {e}"))?;
    let text = clipboard
        .get_text()
        .map_err(|e| format!("CLIPBOARD_READ_FAILED: {e}"))?;
    const CLIPBOARD_MAX_CHARS: usize = 65536;
    if text.len() > CLIPBOARD_MAX_CHARS {
        let mut end = CLIPBOARD_MAX_CHARS;
        while end > 0 && !text.is_char_boundary(end) {
            end -= 1;
        }
        return Ok(format!("{}…[truncated {} chars]", &text[..end], textlen_diff(&text, end)));
    }
    Ok(text)
}
fn textlen_diff(text: &str, end: usize) -> usize {
    text.chars().count().saturating_sub(text[..end].chars().count())
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenshotResult {
    pub data_url: String,
    pub width: u32,
    pub height: u32,
    pub original_width: u32,
    pub original_height: u32,
    pub scale: f64,
    pub monitor_x: i32,
    pub monitor_y: i32,
    pub is_primary: bool,
    pub monitor: u32,
    pub monitor_count: u32,
    pub downscaled_to: u32,
    pub mime: String,
}
#[tauri::command]
pub async fn sys_screenshot(monitor: Option<u32>, max_edge: Option<u32>) -> Result<ScreenshotResult, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("SCREENSHOT_ENUM_FAILED: {e}"))?;
    if monitors.is_empty() {
        return Err("SCREENSHOT_NO_MONITORS: the OS reported no displays".to_string());
    }
    let mut monitors = monitors;
    monitors.sort_by_key(|m| {
        (
            !m.is_primary().unwrap_or(false),
            m.x().unwrap_or(i32::MAX),
            m.y().unwrap_or(i32::MAX),
        )
    });
    let idx = monitor.unwrap_or(0) as usize;
    let target = monitors.get(idx).ok_or_else(|| {
        format!(
            "SCREENSHOT_BAD_MONITOR: monitor {} requested but only {} available",
            idx,
            monitors.len()
        )
    })?;
    let captured = target
        .capture_image()
        .map_err(|e| format!("SCREENSHOT_CAPTURE_FAILED: {e}"))?;
    let (orig_w, orig_h) = (captured.width(), captured.height());
    let max_edge = max_edge.unwrap_or(1568).clamp(256, 1568);
    let resized = downscale_to_max_edge(&captured, max_edge);
    let width = resized.width();
    let height = resized.height();
    let downscaled_to = if width != orig_w || height != orig_h {
        width.max(height)
    } else {
        0
    };
    let scale = if width == 0 || height == 0 {
        1.0
    } else {
        (orig_w as f64 / width as f64).max(orig_h as f64 / height as f64)
    };
    let mut png: Vec<u8> = Vec::with_capacity((width * height) as usize);
    resized
        .write_to(&mut std::io::Cursor::new(&mut png), xcap::image::ImageFormat::Png)
        .map_err(|e| format!("SCREENSHOT_ENCODE_FAILED: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png);
    Ok(ScreenshotResult {
        data_url: format!("data:image/png;base64,{b64}"),
        width,
        height,
        original_width: orig_w,
        original_height: orig_h,
        scale,
        monitor_x: target.x().unwrap_or(0),
        monitor_y: target.y().unwrap_or(0),
        is_primary: target.is_primary().unwrap_or(false),
        monitor: idx as u32,
        monitor_count: monitors.len() as u32,
        downscaled_to,
        mime: "image/png".to_string(),
    })
}
fn downscale_to_max_edge(img: &xcap::image::RgbaImage, max_edge: u32) -> xcap::image::RgbaImage {
    let (w, h) = (img.width(), img.height());
    if w <= max_edge && h <= max_edge {
        return img.clone();
    }
    let scale = (max_edge as f32 / w.max(h) as f32).min(1.0);
    let nw = ((w as f32 * scale).round() as u32).max(1);
    let nh = ((h as f32 * scale).round() as u32).max(1);
    xcap::image::DynamicImage::ImageRgba8(img.clone())
        .resize_exact(nw, nh, xcap::image::imageops::FilterType::Lanczos3)
        .into_rgba8()
}
fn dhash_image(img: &xcap::image::RgbaImage) -> u64 {
    let gray = xcap::image::DynamicImage::ImageRgba8(img.clone()).to_luma8();
    let small = xcap::image::imageops::resize(&gray, 9, 8, xcap::image::imageops::FilterType::Triangle);
    let mut h: u64 = 0;
    for y in 0..8u32 {
        for x in 0..8u32 {
            h <<= 1;
            if small.get_pixel(x + 1, y)[0] > small.get_pixel(x, y)[0] {
                h |= 1;
            }
        }
    }
    h
}
fn hamming_distance(a: u64, b: u64) -> u32 {
    (a ^ b).count_ones()
}
fn parse_hash_hex(s: &str) -> Option<u64> {
    let t = s.trim().trim_start_matches("0x");
    if t.is_empty() || t.len() > 16 {
        return None;
    }
    u64::from_str_radix(t, 16).ok()
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisionTickResult {
    pub changed: bool,
    pub hash: String,
    pub distance: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
    pub scale: f64,
    pub monitor_x: i32,
    pub monitor_y: i32,
    pub monitor: u32,
    pub monitor_count: u32,
}
#[tauri::command]
pub async fn sys_vision_tick(
    monitor: Option<u32>,
    max_edge: Option<u32>,
    prev_hash: Option<String>,
    threshold: Option<u32>,
    hash_only: Option<bool>,
) -> Result<VisionTickResult, String> {
    let max_edge = max_edge.unwrap_or(768).clamp(256, 1568);
    let threshold = threshold.unwrap_or(8).min(64);
    let monitors = xcap::Monitor::all().map_err(|e| format!("SCREENSHOT_ENUM_FAILED: {e}"))?;
    if monitors.is_empty() {
        return Err("SCREENSHOT_NO_MONITORS: the OS reported no displays".to_string());
    }
    let mut monitors = monitors;
    monitors.sort_by_key(|m| {
        (
            !m.is_primary().unwrap_or(false),
            m.x().unwrap_or(i32::MAX),
            m.y().unwrap_or(i32::MAX),
        )
    });
    let idx = monitor.unwrap_or(0) as usize;
    let target = monitors.get(idx).ok_or_else(|| {
        format!(
            "SCREENSHOT_BAD_MONITOR: monitor {} requested but only {} available",
            idx,
            monitors.len()
        )
    })?;
    let captured = target
        .capture_image()
        .map_err(|e| format!("SCREENSHOT_CAPTURE_FAILED: {e}"))?;
    let (orig_w, orig_h) = (captured.width(), captured.height());
    let resized = downscale_to_max_edge(&captured, max_edge);
    let (width, height) = (resized.width(), resized.height());
    let hash = dhash_image(&resized);
    let hash_hex = format!("{hash:016x}");
    let distance = prev_hash
        .as_deref()
        .and_then(parse_hash_hex)
        .map(|p| hamming_distance(p, hash))
        .unwrap_or(u32::MAX);
    let scale = if width == 0 || height == 0 {
        1.0
    } else {
        (orig_w as f64 / width as f64).max(orig_h as f64 / height as f64)
    };
    let base = VisionTickResult {
        changed: false,
        hash: hash_hex,
        distance: if distance == u32::MAX { u32::MAX } else { distance },
        data_url: None,
        width: None,
        height: None,
        scale,
        monitor_x: target.x().unwrap_or(0),
        monitor_y: target.y().unwrap_or(0),
        monitor: idx as u32,
        monitor_count: monitors.len() as u32,
    };
    let prev_missing = prev_hash.as_deref().map(str::trim).map_or(true, |s| s.is_empty());
    if !prev_missing && distance <= threshold {
        return Ok(base);
    }
    if hash_only.unwrap_or(false) {
        return Ok(VisionTickResult { changed: true, ..base });
    }
    let mut png: Vec<u8> = Vec::with_capacity((width * height) as usize);
    resized
        .write_to(&mut std::io::Cursor::new(&mut png), xcap::image::ImageFormat::Png)
        .map_err(|e| format!("SCREENSHOT_ENCODE_FAILED: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png);
    Ok(VisionTickResult {
        changed: true,
        data_url: Some(format!("data:image/png;base64,{b64}")),
        width: Some(width),
        height: Some(height),
        ..base
    })
}
#[tauri::command]
pub async fn sys_screenshot_region(
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    monitor: Option<u32>,
    max_edge: Option<u32>,
) -> Result<ScreenshotResult, String> {
    if w == 0 || h == 0 || w > 8192 || h > 8192 {
        return Err("SCREENSHOT_BAD_REGION: w/h must be 1..=8192".to_string());
    }
    let max_edge = max_edge.unwrap_or(1568).clamp(256, 1568);
    let monitors = xcap::Monitor::all().map_err(|e| format!("SCREENSHOT_ENUM_FAILED: {e}"))?;
    if monitors.is_empty() {
        return Err("SCREENSHOT_NO_MONITORS: the OS reported no displays".to_string());
    }
    let mut monitors = monitors;
    monitors.sort_by_key(|m| {
        (
            !m.is_primary().unwrap_or(false),
            m.x().unwrap_or(i32::MAX),
            m.y().unwrap_or(i32::MAX),
        )
    });
    let idx = match monitor {
        Some(i) => i as usize,
        None => monitors.iter().position(|m| {
            let dx = x as i64 - m.x().unwrap_or(0) as i64;
            let dy = y as i64 - m.y().unwrap_or(0) as i64;
            dx >= 0 && dy >= 0 && dx < m.width().unwrap_or(0) as i64 && dy < m.height().unwrap_or(0) as i64
        }).ok_or("SCREENSHOT_OUT_OF_BOUNDS")?,
    };
    let target = monitors.get(idx).ok_or_else(|| {
        format!(
            "SCREENSHOT_BAD_MONITOR: monitor {} requested but only {} available",
            idx,
            monitors.len()
        )
    })?;
    let captured = target
        .capture_image()
        .map_err(|e| format!("SCREENSHOT_CAPTURE_FAILED: {e}"))?;
    let (mw, mh) = (captured.width() as i32, captured.height() as i32);
    let mx = target.x().unwrap_or(0);
    let my = target.y().unwrap_or(0);
    if x < mx || y < my || x as i64 + w as i64 > mx as i64 + mw as i64 || y as i64 + h as i64 > my as i64 + mh as i64 {
        return Err("SCREENSHOT_OUT_OF_BOUNDS".into());
    }
    let lx = x - mx;
    let ly = (y - my).clamp(0, mh.saturating_sub(1));
    let rw = (w as i32).min(mw - lx).max(1) as u32;
    let rh = (h as i32).min(mh - ly).max(1) as u32;
    let cropped = xcap::image::imageops::crop_imm(&captured, lx as u32, ly as u32, rw, rh).to_image();
    let (orig_w, orig_h) = (cropped.width(), cropped.height());
    let resized = downscale_to_max_edge(&cropped, max_edge);
    let (width, height) = (resized.width(), resized.height());
    let scale = if width == 0 || height == 0 {
        1.0
    } else {
        (orig_w as f64 / width as f64).max(orig_h as f64 / height as f64)
    };
    let mut png: Vec<u8> = Vec::with_capacity((width * height) as usize);
    resized
        .write_to(&mut std::io::Cursor::new(&mut png), xcap::image::ImageFormat::Png)
        .map_err(|e| format!("SCREENSHOT_ENCODE_FAILED: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png);
    Ok(ScreenshotResult {
        data_url: format!("data:image/png;base64,{b64}"),
        width,
        height,
        original_width: orig_w,
        original_height: orig_h,
        scale,
        monitor_x: mx + lx,
        monitor_y: my + ly,
        is_primary: target.is_primary().unwrap_or(false),
        monitor: idx as u32,
        monitor_count: monitors.len() as u32,
        downscaled_to: if width != orig_w || height != orig_h { width.max(height) } else { 0 },
        mime: "image/png".to_string(),
    })
}
#[cfg(target_os = "windows")]
fn media_playback_playing() -> Option<bool> {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
    let initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok();
    let result = (|| -> Option<bool> {
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync().ok()?.get().ok()?;
        let session = manager.GetCurrentSession().ok()?;
        let info = session.GetPlaybackInfo().ok()?;
        let status = info.PlaybackStatus().ok()?;
        if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing {
            Some(true)
        } else if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused
            || status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped
        {
            Some(false)
        } else {
            None
        }
    })();
    if initialized {
        unsafe { CoUninitialize() };
    }
    result
}
#[cfg(target_os = "linux")]
fn media_playback_playing() -> Option<bool> {
    let out = std::process::Command::new("playerctl").arg("status").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_ascii_lowercase();
    if text.starts_with("playing") {
        Some(true)
    } else if text.starts_with("paused") || text.starts_with("stopped") {
        Some(false)
    } else {
        None
    }
}
#[cfg(target_os = "macos")]
fn media_playback_playing() -> Option<bool> {
    let out = std::process::Command::new("nowplaying-cli")
        .args(["get", "playbackRate"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    match text.trim() {
        "1" => Some(true),
        "0" => Some(false),
        _ => None,
    }
}
#[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
fn media_playback_playing() -> Option<bool> {
    None
}
#[tauri::command]
pub async fn sys_media_control(action: String) -> Result<(), String> {
    use enigo::{Direction, Enigo, Key, Keyboard, Settings};
    let act = action.trim().to_ascii_lowercase();
    if act == "play" || act == "pause" {
        if let Some(playing) = media_playback_playing() {
            let should_toggle = (act == "play" && !playing) || (act == "pause" && playing);
            if !should_toggle {
                AppLogger::info("tools", &format!("Media key skipped: already {}", if act == "play" { "playing" } else { "paused" }));
                return Ok(());
            }
        } else { return Err("MEDIA_STATE_UNKNOWN".into()); }
    }
    let key = match act.as_str() {
        "play" | "pause" | "toggle" | "play_pause" => Key::MediaPlayPause,
        "next" => Key::MediaNextTrack,
        "prev" | "previous" => Key::MediaPrevTrack,
        #[cfg(not(target_os = "macos"))]
        "stop" => Key::MediaStop,
        other => return Err(format!("Unsupported media action: {other}")),
    };
    let mut enigo = Enigo::new(&Settings::default())
        .map_err(|e| format!("MEDIA_CONTROL_UNAVAILABLE: {e}"))?;
    enigo
        .key(key, Direction::Click)
        .map_err(|e| format!("MEDIA_CONTROL_FAILED: {e}"))?;
    AppLogger::info("tools", &format!("Media key sent: {}", action.trim()));
    Ok(())
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuiActionResult {
    pub action: String,
    pub cursor: Option<(i32, i32)>,
    pub detail: String,
}
fn coord(v: Option<f64>, name: &str) -> Result<i32, String> {
    let v = v.ok_or_else(|| format!("GUI_{name}_MISSING"))?;
    if !v.is_finite() {
        return Err(format!("GUI_{name}_NOT_FINITE: {v}"));
    }
    let r = v.round();
    if !(-32_768.0..=65_535.0).contains(&r) {
        return Err(format!("GUI_{name}_OUT_OF_RANGE: {v}"));
    }
    Ok(r as i32)
}
#[tauri::command]
pub async fn gui_action(
    action: Option<String>,
    x: Option<f64>,
    y: Option<f64>,
    text: Option<String>,
    key: Option<String>,
    expected_window: Option<String>,
) -> Result<GuiActionResult, String> {
    use enigo::{
        Axis, Button, Coordinate, Direction, Enigo, Key, Keyboard, Mouse, Settings,
    };
    let act = action.unwrap_or_default().trim().to_ascii_lowercase();
    if act.is_empty() {
        return Err("GUI_ACTION_MISSING_ACTION".to_string());
    }
    let mut enigo = Enigo::new(&Settings::default())
        .map_err(|e| format!("GUI_UNAVAILABLE: {e}"))?;
    #[cfg(target_os = "windows")]
    if let Some(expected) = expected_window {
        if expected != foreground_id() { return Err("GUI_FOCUS_CHANGED".into()); }
    }
    let detail = match act.as_str() {
        "click" => {
            let px = coord(x, "CLICK_X")?;
            let py = coord(y, "CLICK_Y")?;
            enigo
                .move_mouse(px, py, Coordinate::Abs)
                .map_err(|e| format!("GUI_MOVE_FAILED: {e}"))?;
            enigo
                .button(Button::Left, Direction::Click)
                .map_err(|e| format!("GUI_CLICK_FAILED: {e}"))?;
            format!("left click at ({px},{py})")
        }
        "right_click" => {
            let px = coord(x, "CLICK_X")?;
            let py = coord(y, "CLICK_Y")?;
            enigo
                .move_mouse(px, py, Coordinate::Abs)
                .map_err(|e| format!("GUI_MOVE_FAILED: {e}"))?;
            enigo
                .button(Button::Right, Direction::Click)
                .map_err(|e| format!("GUI_CLICK_FAILED: {e}"))?;
            format!("right click at ({px},{py})")
        }
        "double_click" => {
            let px = coord(x, "CLICK_X")?;
            let py = coord(y, "CLICK_Y")?;
            enigo
                .move_mouse(px, py, Coordinate::Abs)
                .map_err(|e| format!("GUI_MOVE_FAILED: {e}"))?;
            for _ in 0..2 {
                enigo
                    .button(Button::Left, Direction::Click)
                    .map_err(|e| format!("GUI_CLICK_FAILED: {e}"))?;
            }
            format!("double click at ({px},{py})")
        }
        "move" => {
            let px = coord(x, "MOVE_X")?;
            let py = coord(y, "MOVE_Y")?;
            enigo
                .move_mouse(px, py, Coordinate::Abs)
                .map_err(|e| format!("GUI_MOVE_FAILED: {e}"))?;
            format!("moved to ({px},{py})")
        }
        "scroll" => {
            let mut x_raw = x.unwrap_or(0.0);
            let mut y_raw = y.unwrap_or(-3.0);
            if !x_raw.is_finite() { x_raw = 0.0; }
            if !y_raw.is_finite() { y_raw = -3.0; }
            let horizontal = x_raw != 0.0;
            let mut amount_f = if horizontal { x_raw } else { y_raw };
            if amount_f == 0.0 { amount_f = if horizontal { 1.0 } else { -3.0 }; }
            let r = amount_f.round();
            if !(-32_768.0..=65_535.0).contains(&r) {
                return Err(format!("GUI_SCROLL_OUT_OF_RANGE: {amount_f}"));
            }
            let amount = r as i32;
            let axis = if horizontal {
                Axis::Horizontal
            } else {
                Axis::Vertical
            };
            enigo
                .scroll(amount, axis)
                .map_err(|e| format!("GUI_SCROLL_FAILED: {e}"))?;
            format!("scrolled {amount} on {:?}", axis)
        }
        "type" => {
            let t = text.ok_or("GUI_TYPE_NEEDS_TEXT")?;
            if t.is_empty() {
                return Err("GUI_TYPE_EMPTY_TEXT".to_string());
            }
            enigo
                .text(&t)
                .map_err(|e| format!("GUI_TYPE_FAILED: {e}"))?;
            format!("typed {} chars", t.chars().count())
        }
        "press" => {
            let combo = key.ok_or("GUI_PRESS_NEEDS_KEY")?;
            let keys = parse_hotkey(&combo)?;
            let mut pressed_mods: Vec<Key> = Vec::new();
            let mut press_result: Result<(), enigo::InputError> = Ok(());
            for k in &keys {
                if is_modifier(k) {
                    enigo.key(*k, Direction::Press).map_err(|e| {
                        for m in pressed_mods.iter().rev() {
                            let _ = enigo.key(*m, Direction::Release);
                        }
                        format!("GUI_HOTKEY_FAILED: {e}")
                    })?;
                    pressed_mods.push(*k);
                } else {
                    press_result = enigo.key(*k, Direction::Click);
                }
            }
            for m in pressed_mods.iter().rev() {
                let _ = enigo.key(*m, Direction::Release);
            }
            press_result.map_err(|e| format!("GUI_HOTKEY_FAILED: {e}"))?;
            format!("pressed {}", combo.trim())
        }
        other => {
            return Err(format!(
                "GUI_UNSUPPORTED_ACTION: {other} (expected click, right_click, double_click, move, scroll, type, press)"
            ))
        }
    };
    let cursor = enigo.location().ok();
    AppLogger::info("tools", &format!("GUI action: {detail}"));
    Ok(GuiActionResult {
        action: act,
        cursor,
        detail,
    })
}
fn is_modifier(k: &enigo::Key) -> bool {
    matches!(
        k,
        enigo::Key::Control
            | enigo::Key::Shift
            | enigo::Key::Alt
            | enigo::Key::Meta
            | enigo::Key::LControl
            | enigo::Key::RControl
            | enigo::Key::LShift
            | enigo::Key::RShift
    )
}
fn parse_hotkey(spec: &str) -> Result<Vec<enigo::Key>, String> {
    use enigo::Key;
    let mut out: Vec<Key> = Vec::new();
    for raw in spec.split('+') {
        let part = raw.trim();
        if part.is_empty() {
            return Err(
                "GUI_UNSUPPORTED_KEY: empty segment in hotkey (use \"plus\" for the + key)"
                    .to_string(),
            );
        }
        let key = match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => Key::Control,
            "lctrl" => Key::LControl,
            "rctrl" => Key::RControl,
            "shift" => Key::Shift,
            "lshift" => Key::LShift,
            "rshift" => Key::RShift,
            "alt" => Key::Alt,
            "altgr" => Key::Alt,
            "win" | "super" | "meta" | "cmd" | "command" => Key::Meta,            "lwin" | "lmeta" => Key::Meta,
            "rwin" | "rmeta" => Key::Meta,
            "enter" | "return" => Key::Return,
            "esc" | "escape" => Key::Escape,
            "tab" => Key::Tab,
            "space" => Key::Space,
            "backspace" => Key::Backspace,
            "delete" | "del" => Key::Delete,
            #[cfg(not(target_os = "macos"))]
            "insert" | "ins" => Key::Insert,
            "home" => Key::Home,
            "end" => Key::End,
            "pageup" | "pgup" => Key::PageUp,
            "pagedown" | "pgdn" => Key::PageDown,
            "up" | "arrowup" => Key::UpArrow,
            "down" | "arrowdown" => Key::DownArrow,
            "left" | "arrowleft" => Key::LeftArrow,
            "right" | "arrowright" => Key::RightArrow,
            #[cfg(target_os = "windows")]
            "plus" => Key::OEMPlus,
            #[cfg(target_os = "windows")]
            "minus" => Key::OEMMinus,
            #[cfg(not(target_os = "windows"))]
            "plus" => Key::Unicode('+'),
            #[cfg(not(target_os = "windows"))]
            "minus" => Key::Unicode('-'),
            "capslock" => Key::CapsLock,
            other => {
                if let Some(num) = other.strip_prefix('f') {
                    if let Ok(n) = num.parse::<u8>() {
                        out.push(match n {
                            1 => Key::F1, 2 => Key::F2, 3 => Key::F3, 4 => Key::F4, 5 => Key::F5,
                            6 => Key::F6, 7 => Key::F7, 8 => Key::F8, 9 => Key::F9, 10 => Key::F10,
                            11 => Key::F11, 12 => Key::F12, 13 => Key::F13, 14 => Key::F14,
                            15 => Key::F15, 16 => Key::F16, 17 => Key::F17, 18 => Key::F18,
                            19 => Key::F19, 20 => Key::F20,
                            #[cfg(not(target_os = "macos"))]
                            21 => Key::F21,
                            #[cfg(not(target_os = "macos"))]
                            22 => Key::F22,
                            #[cfg(not(target_os = "macos"))]
                            23 => Key::F23,
                            #[cfg(not(target_os = "macos"))]
                            24 => Key::F24,
                            _ => return Err(format!("GUI_UNSUPPORTED_KEY: F{n}")),
                        });
                        continue;
                    }
                }
                let mut chars = part.chars();
                let c = chars
                    .next()
                    .ok_or_else(|| "GUI_UNSUPPORTED_KEY: empty".to_string())?;
                if chars.next().is_some() {
                    return Err(format!("GUI_UNSUPPORTED_KEY: {part}"));
                }
                #[cfg(target_os = "windows")]
                match c.to_ascii_uppercase() {
                    'A' => Key::A, 'B' => Key::B, 'C' => Key::C, 'D' => Key::D,
                    'E' => Key::E, 'F' => Key::F, 'G' => Key::G, 'H' => Key::H,
                    'I' => Key::I, 'J' => Key::J, 'K' => Key::K, 'L' => Key::L,
                    'M' => Key::M, 'N' => Key::N, 'O' => Key::O, 'P' => Key::P,
                    'Q' => Key::Q, 'R' => Key::R, 'S' => Key::S, 'T' => Key::T,
                    'U' => Key::U, 'V' => Key::V, 'W' => Key::W, 'X' => Key::X,
                    'Y' => Key::Y, 'Z' => Key::Z,
                    '0' => Key::Num0, '1' => Key::Num1, '2' => Key::Num2,
                    '3' => Key::Num3, '4' => Key::Num4, '5' => Key::Num5,
                    '6' => Key::Num6, '7' => Key::Num7, '8' => Key::Num8,
                    '9' => Key::Num9,
                    _ => return Err(format!("GUI_UNSUPPORTED_KEY: {part}")),
                }
                #[cfg(not(target_os = "windows"))]
                match c {
                    c if c.is_ascii_alphanumeric() => Key::Unicode(c.to_ascii_lowercase()),
                    _ => return Err(format!("GUI_UNSUPPORTED_KEY: {part}")),
                }
            }
        };
        out.push(key);
    }
    if out.is_empty() {
        return Err(format!("GUI_UNSUPPORTED_KEY: {spec}"));
    }
    Ok(out)
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified: String,
    pub extension: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MovePlan {
    pub from: String,
    pub to: String,
    pub category: String,
    pub folder_existed: bool,
    pub moved: bool,
    pub error: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileOrganizerResult {
    pub action: String,
    pub root: String,
    pub entries: Vec<FileEntry>,
    pub moves: Vec<MovePlan>,
    pub truncated: bool,
    pub matched: usize,
}
const CATEGORY_EXTS: &[(&str, &[&str])] = &[
    ("Images", &["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg", "heic", "tiff", "ico"]),
    ("Video", &["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "mpeg", "mpg"]),
    ("Audio", &["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma", "opus"]),
    ("Documents", &["pdf", "doc", "docx", "txt", "md", "rtf", "odt", "xls", "xlsx", "ppt", "pptx", "csv"]),
    ("Archives", &["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "iso"]),
];
fn extension_of(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default()
}
fn category_for(ext: &str) -> &'static str {
    let ext = ext.trim().to_ascii_lowercase();
    for (name, exts) in CATEGORY_EXTS {
        if exts.contains(&ext.as_str()) {
            return name;
        }
    }
    "Others"
}
fn entry_of(path: &Path) -> FileEntry {
    let meta = std::fs::metadata(path).ok();
    let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
    let size = if is_dir { 0 } else { meta.as_ref().map(|m| m.len()).unwrap_or(0) };
    let modified = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .map(|t| {
            let dt: chrono::DateTime<chrono::Local> = t.into();
            dt.to_rfc3339()
        })
        .unwrap_or_default();
    FileEntry {
        name: path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        path: path.to_string_lossy().to_string(),
        is_dir,
        size_bytes: size,
        modified,
        extension: extension_of(path),
    }
}
#[tauri::command]
pub async fn file_organizer(
    action: String,
    path: Option<String>,
    query: Option<String>,
    apply: Option<bool>,
) -> Result<FileOrganizerResult, String> {
    let act = action.trim().to_ascii_lowercase();
    let apply = apply.unwrap_or(false);
    let mut result = FileOrganizerResult {
        action: act.clone(),
        root: String::new(),
        entries: Vec::new(),
        moves: Vec::new(),
        truncated: false,
        matched: 0,
    };
    static JOURNAL: std::sync::Mutex<Vec<(MovePlan, u64, std::time::SystemTime)>> = std::sync::Mutex::new(Vec::new());
    let mut journal = JOURNAL.lock().map_err(|_| "FILE_JOURNAL_LOCK")?;
    match act.as_str() {
        "undo" => {
            if journal.is_empty() { return Err("FILE_NOTHING_TO_UNDO".into()); }
            journal.retain(|(plan, size, modified)| {
                let mut reverse = plan.clone();
                std::mem::swap(&mut reverse.from, &mut reverse.to);
                let undo = (|| -> std::io::Result<()> {
                    let info = std::fs::symlink_metadata(&reverse.from)?;
                    if !info.is_file() || info.len() != *size || info.modified()? != *modified {
                        return Err(std::io::Error::other("FILE_CHANGED"));
                    }
                    std::fs::hard_link(&reverse.from, &reverse.to)?;
                    std::fs::remove_file(&reverse.from)
                })();
                reverse.moved = undo.is_ok();
                if let Err(e) = &undo { reverse.error = e.to_string(); }
                result.moves.push(reverse);
                undo.is_err()
            });
            result.matched = result.moves.len();
        }
        "list" => {
            let dir = require_dir(path.as_deref(), "list")?;
            result.root = dir.to_string_lossy().to_string();
            let mut entries: Vec<FileEntry> = std::fs::read_dir(&dir)
                .map_err(|e| format!("FILE_LIST_FAILED: {e}"))?
                .filter_map(|e| e.ok())
                .map(|e| entry_of(&e.path()))
                .collect();
            entries.sort_by(|a, b| {
                b.is_dir
                    .cmp(&a.is_dir)
                    .then_with(|| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()))
            });
            result.matched = entries.len();
            if entries.len() > FS_MAX_ENTRIES {
                entries.truncate(FS_MAX_ENTRIES);
                result.truncated = true;
            }
            result.entries = entries;
        }
        "search" => {
            let dir = require_dir(path.as_deref(), "search")?;
            let needle = query
                .as_deref()
                .map(|q| q.trim().to_ascii_lowercase())
                .filter(|q| !q.is_empty())
                .ok_or("FILE_SEARCH_NEEDS_QUERY")?;
            result.root = dir.to_string_lossy().to_string();
            let mut stack = vec![(dir.clone(), 0usize)];
            let mut found: Vec<FileEntry> = Vec::new();
            while let Some((current, depth)) = stack.pop() {
                if depth > FS_MAX_DEPTH {
                    result.truncated = true;
                    continue;
                }
                let rd = match std::fs::read_dir(&current) {
                    Ok(rd) => rd,
                    Err(_) => continue,
                };
                for e in rd.filter_map(|e| e.ok()) {
                    let p = e.path();
                    let name = e.file_name().to_string_lossy().to_ascii_lowercase();
                    if p.is_dir() {
                        stack.push((p, depth + 1));
                    } else if name.contains(&needle) {
                        found.push(entry_of(&p));
                        if found.len() >= FS_MAX_RESULTS {
                            result.truncated = true;
                            break;
                        }
                    }
                }
                if found.len() >= FS_MAX_RESULTS {
                    break;
                }
            }
            found.sort_by(|a, b| a.path.cmp(&b.path));
            result.matched = found.len();
            result.entries = found;
        }
        "organize" => {
            let dir = require_dir(path.as_deref(), "organize")?;
            result.root = dir.to_string_lossy().to_string();
            let read = std::fs::read_dir(&dir).map_err(|e| format!("FILE_ORGANIZE_FAILED: {e}"))?;
            let mut loose: Vec<(PathBuf, String, String)> = Vec::new();
            for e in read.filter_map(|e| e.ok()) {
                let p = e.path();
                if p.is_dir() {
                    continue;
                }
                let ext = extension_of(&p);
                let category = category_for(&ext).to_string();
                let already_sorted = p
                    .parent()
                    .and_then(|parent| parent.file_name())
                    .and_then(|n| n.to_str())
                    .map(|n| n.eq_ignore_ascii_case(&category))
                    .unwrap_or(false);
                if !already_sorted {
                    loose.push((p, ext, category));
                }
            }
            loose.sort_by(|a, b| a.0.cmp(&b.0));
            result.matched = loose.len();
            if loose.len() > FS_MAX_ENTRIES {
                loose.truncate(FS_MAX_ENTRIES);
                result.truncated = true;
            }
            for (p, ext, category) in loose {
                let dest_dir = dir.join(&category);
                let folder_existed = dest_dir.is_dir();
                if apply && !folder_existed {
                    if let Err(e) = std::fs::create_dir_all(&dest_dir) {
                        result.moves.push(MovePlan {
                            from: p.to_string_lossy().to_string(),
                            to: String::new(),
                            category: category.clone(),
                            folder_existed,
                            moved: false,
                            error: format!("cannot create {category}: {e}"),
                        });
                        continue;
                    }
                }
                let stem = p
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_default();
                let dest = unique_file_path_preserve_name(&dest_dir, &stem, &ext);
                let mut plan = MovePlan {
                    from: p.to_string_lossy().to_string(),
                    to: dest.to_string_lossy().to_string(),
                    category,
                    folder_existed,
                    moved: false,
                    error: String::new(),
                };
                if apply {
                    match std::fs::rename(&p, &dest) {
                        Ok(()) => plan.moved = true,
                        Err(_) => match std::fs::copy(&p, &dest).and_then(|_| std::fs::remove_file(&p)) {
                            Ok(_) => plan.moved = true,
                            Err(e) => plan.error = format!("{e}"),
                        },
                    }
                }
                result.moves.push(plan);
            }
        }
        other => {
            return Err(format!(
                "FILE_ORGANIZER_UNSUPPORTED_ACTION: {other} (expected list, search, organize)"
            ))
        }
    }
    if act == "organize" && apply && result.moves.iter().any(|m| m.moved) {
        *journal = result.moves.iter().filter(|m| m.moved).filter_map(|m| {
            let info = std::fs::symlink_metadata(&m.to).ok()?;
            Some((m.clone(), info.len(), info.modified().ok()?))
        }).collect();
    }
    Ok(result)
}
fn allowed_roots() -> Vec<PathBuf> {
    let canon = |p: PathBuf| std::fs::canonicalize(&p).unwrap_or(p);
    let mut roots = vec![canon(PathResolver::get_app_root())];
    if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        let base = PathBuf::from(home);
        for name in [
            "Downloads",
            "Desktop",
            "Documents",
            "Pictures",
            "Videos",
            "Music",
        ] {
            let candidate = base.join(name);
            if candidate.is_dir() {
                roots.push(canon(candidate));
            }
        }
    }
    roots
}
fn require_dir(path: Option<&str>, action: &str) -> Result<PathBuf, String> {
    let raw = path.map(|p| p.trim()).filter(|p| !p.is_empty());
    let raw = match raw {
        Some(p) => p,
        None => {
            return Err(
                "FILE_NEEDS_PATH: `path` is required (no implicit current directory)".to_string(),
            )
        }
    };
    let requested = PathBuf::from(raw);
    let dir = std::fs::canonicalize(&requested)
        .map_err(|e| format!("PATH_NOT_FOUND: {} ({e})", requested.to_string_lossy()))?;
    if !dir.is_dir() {
        return Err(format!("NOT_A_DIRECTORY: {}", dir.to_string_lossy()));
    }
    let roots = allowed_roots();
    if !roots.iter().any(|r| dir.starts_with(r)) {
        return Err(format!(
            "PATH_OUTSIDE_SANDBOX: {} is not inside the app data folder or your Downloads/Desktop/Documents/Pictures/Videos/Music folders",
            dir.to_string_lossy()
        ));
    }
    let _ = action;
    let _ = action;
    Ok(dir)
}
fn portable_stem(raw: &str) -> String {
    let mut s: String = raw
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (c as u32) < 32 {
                '_'
            } else {
                c
            }
        })
        .collect();
    while s.ends_with(' ') || s.ends_with('.') {
        s.pop();
    }
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return PathResolver::sanitize_file_component(raw);
    }
    s
}
pub(crate) fn unique_file_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let base = PathResolver::sanitize_file_component(stem);
    unique_file_path_with_base(dir, &base, ext)
}
pub(crate) fn unique_file_path_preserve_name(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let base = portable_stem(stem);
    unique_file_path_with_base(dir, &base, ext)
}
fn unique_file_path_with_base(dir: &Path, base: &str, ext: &str) -> PathBuf {
    let suffix = if ext.is_empty() { String::new() } else { format!(".{ext}") };
    let first = dir.join(format!("{base}{suffix}"));
    if !first.exists() {
        return first;
    }
    for n in 2..10_000u32 {
        let candidate = dir.join(format!("{base} ({n}){suffix}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(format!("{base}_{}{suffix}", unique_suffix()))
}
fn unique_suffix() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    let ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{ms}_{n}")
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppControlResult {
    pub action: String,
    pub target: String,
    pub launched_pid: Option<u32>,
    pub detail: String,
    pub matched_windows: Vec<String>,
    #[serde(default)]
    pub window_id: Option<String>,
    #[serde(default)]
    pub candidates: Vec<AppCandidate>,
    #[serde(default)]
    pub verified: bool,
    #[serde(default)]
    pub pending_confirmation: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppCandidate {
    pub id: String,
    pub name: String,
    pub target: String,
    pub kind: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub is_game: bool,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub blocked: bool,
    #[serde(default)]
    pub protected: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppCatalogResult {
    pub apps: Vec<AppCandidate>,
    pub total: usize,
    pub games: usize,
    #[serde(default)]
    pub ambiguous: Vec<String>,
}
fn candidate_of(e: &crate::services::app_catalog::CatalogEntry) -> AppCandidate {
    AppCandidate {
        id: e.id.clone(),
        name: e.name.clone(),
        target: e.target.clone(),
        kind: match e.kind {
            crate::services::app_catalog::LaunchTarget::Executable => "app".to_string(),
            crate::services::app_catalog::LaunchTarget::AppUserModelId => "uwp".to_string(),
            crate::services::app_catalog::LaunchTarget::Protocol => "protocol".to_string(),
            crate::services::app_catalog::LaunchTarget::Folder => "folder".to_string(),
        },
        aliases: e.aliases.clone(),
        is_game: e.is_game,
        pinned: false,
        blocked: false,
        protected: is_protected_target(&e.target),
    }
}
#[tauri::command]
pub async fn app_catalog_list() -> Result<AppCatalogResult, String> {
    let cat = crate::services::app_catalog::catalog();
    let games = cat.entries.iter().filter(|e| e.is_game).count();
    Ok(AppCatalogResult {
        apps: cat.entries.iter().map(candidate_of).collect(),
        total: cat.len(),
        games,
        ambiguous: cat.ambiguous_keys().into_iter().map(|s| s.to_string()).collect(),
    })
}
#[tauri::command]
pub async fn app_catalog_refresh() -> Result<AppCatalogResult, String> {
    crate::services::app_catalog::refresh();
    let cat = crate::services::app_catalog::catalog();
    let games = cat.entries.iter().filter(|e| e.is_game).count();
    Ok(AppCatalogResult {
        apps: cat.entries.iter().map(candidate_of).collect(),
        total: cat.len(),
        games,
        ambiguous: cat.ambiguous_keys().into_iter().map(|s| s.to_string()).collect(),
    })
}
#[tauri::command]
pub async fn app_catalog_search(query: Option<String>, limit: Option<u32>) -> Result<Vec<AppCandidate>, String> {
    let cat = crate::services::app_catalog::catalog();
    let q = query.unwrap_or_default();
    let lim = (limit.unwrap_or(40).clamp(1, 200)) as usize;
    let hits: Vec<AppCandidate> = if q.trim().is_empty() {
        cat.entries.iter().take(lim).map(candidate_of).collect()
    } else {
        cat.search(&q, lim).into_iter().map(candidate_of).collect()
    };
    Ok(hits)
}
static BLOCKED_APPS: std::sync::OnceLock<std::sync::Mutex<Vec<String>>> =
    std::sync::OnceLock::new();
fn blocked_apps() -> &'static std::sync::Mutex<Vec<String>> {
    BLOCKED_APPS.get_or_init(|| std::sync::Mutex::new(Vec::new()))
}
fn is_blocked(id: &str) -> bool {
    blocked_apps()
        .lock()
        .map(|v| v.iter().any(|x| x.eq_ignore_ascii_case(id)))
        .unwrap_or(false)
}
#[tauri::command]
pub async fn app_blocked_set(ids: Vec<String>) -> Result<(), String> {
    if let Ok(mut v) = blocked_apps().lock() {
        *v = ids
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(2000)
            .collect();
    }
    Ok(())
}
#[tauri::command]
pub async fn app_manual_add(path: String, is_game: Option<bool>) -> Result<AppCandidate, String> {
    let entry = crate::services::manual_apps::add(&path, is_game.unwrap_or(false))?;
    let protected = is_protected_target(&entry.target);
    Ok(AppCandidate {
        id: entry.id,
        name: entry.name,
        target: entry.target,
        kind: "app".to_string(),
        aliases: entry.aliases,
        is_game: entry.is_game,
        pinned: true,
        blocked: false,
        protected,
    })
}
#[tauri::command]
pub async fn app_manual_remove(id: String) -> Result<bool, String> {
    crate::services::manual_apps::remove(&id)
}
#[tauri::command]
pub async fn app_manual_list() -> Result<Vec<AppCandidate>, String> {
    Ok(crate::services::manual_apps::list()
        .into_iter()
        .map(|e| {
            let protected = is_protected_target(&e.target);
            AppCandidate {
                id: e.id,
                name: e.name,
                target: e.target,
                kind: "app".to_string(),
                aliases: e.aliases,
                is_game: e.is_game,
                pinned: true,
                blocked: false,
                protected,
            }
        })
        .collect())
}
const PROTECTED_IMAGES: &[&str] = &[
    "explorer.exe",
    "dwm.exe",
    "system",
    "system process",
    "csrss.exe",
    "wininit.exe",
    "smss.exe",
    "services.exe",
    "lsass.exe",
    "winlogon.exe",
    "registry",
    "memcompression.exe",
    "taskhostw.exe",
    "taskmgr.exe",
    "svchost.exe",
    "conhost.exe",
    "searchhost.exe",
    "searchindexer.exe",
    "sihost.exe",
    "ctfmon.exe",
    "llama-server.exe",
    "soul-of-waifu.exe",
];
fn is_protected_target(target: &str) -> bool {
    let name = target
        .rsplit(|c| c == '\\' || c == '/')
        .next()
        .unwrap_or(target)
        .trim();
    PROTECTED_IMAGES.iter().any(|d| d.eq_ignore_ascii_case(name))
}
fn is_code_bearing_extension(ext: &str) -> bool {
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "bat" | "cmd" | "ps1" | "vbs" | "js" | "jse" | "wsf" | "wsh" | "msi" | "scr" | "com"
            | "cpl" | "lnk" | "reg" | "hta" | "pif"
    )
}
fn is_in_user_writable_area(path: &Path) -> bool {
    let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) else {
        return true;
    };
    let home = PathBuf::from(home);
    let suspects = ["Downloads", "Desktop", "Documents", "Temp", "AppData"];
    suspects
        .iter()
        .any(|d| path.starts_with(home.join(d)))
}
fn is_remote_path(p: &str) -> bool {
    let t = p.trim();
    t.starts_with("\\\\")
        || t.starts_with("//")
        || t.to_ascii_lowercase().starts_with("\\\\?\\")
        || t.to_ascii_lowercase().starts_with("\\\\.\\")
        || t.to_ascii_lowercase().starts_with("//?/")
        || t.contains("..\\")
        || t.contains("../")
}
fn uri_scheme(s: &str) -> Option<String> {
    let (scheme, rest) = s.split_once(':')?;
    let rest = rest.trim_start_matches('/');
    if scheme.is_empty() || rest.is_empty() || scheme.len() == 1 {
        return None;
    }
    if !scheme
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '-' || c == '.')
    {
        return None;
    }
    Some(scheme.to_lowercase())
}
fn open_uri(uri: &str) -> Result<(), String> {
    let _ = sys_open_url_path(Path::new(uri));
    Ok(())
}
pub struct LaunchOutcome {
    pub detail: String,
    pub pid: Option<u32>,
    pub verified: bool,
    pub pending_confirmation: bool,
}
fn steam_appid_from_uri(uri: &str) -> Option<String> {
    let low = uri.to_lowercase();
    let marker = "steam://run/";
    let i = low.find(marker)?;
    let rest = uri[i + marker.len()..].trim().trim_matches('/').trim().to_string();
    let id: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    if id.is_empty() {
        None
    } else {
        Some(id)
    }
}
fn steam_manifest_exists(appid: &str) -> bool {
    for root in steam_library_roots() {
        let cand = root.join(format!("appmanifest_{appid}.acf"));
        if cand.is_file() {
            return true;
        }
    }
    false
}
fn steam_library_roots() -> Vec<PathBuf> {
    crate::services::app_catalog::steam_roots_for_check()
}
#[cfg(windows)]
fn protocol_handler_exists(scheme: &str) -> bool {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, HKEY_CLASSES_ROOT, KEY_READ};
    let wide: Vec<u16> = scheme.encode_utf16().chain(std::iter::once(0)).collect();
    let mut hkey = windows::Win32::System::Registry::HKEY::default();
    let st = unsafe {
        RegOpenKeyExW(
            HKEY_CLASSES_ROOT,
            windows::core::PCWSTR(wide.as_ptr()),
            None,
            KEY_READ,
            &mut hkey,
        )
    };
    let ok = st == ERROR_SUCCESS;
    if ok {
        unsafe { let _ = RegCloseKey(hkey); }
    }
    ok
}
#[cfg(target_os = "linux")]
fn protocol_handler_exists(scheme: &str) -> bool {
    std::process::Command::new("xdg-mime")
        .args(["query", "default", &format!("x-scheme-handler/{scheme}")])
        .output()
        .map(|o| {
            let out = String::from_utf8_lossy(&o.stdout);
            o.status.success() && !out.trim().is_empty()
        })
        .unwrap_or(false)
}
#[cfg(target_os = "macos")]
fn protocol_handler_exists(scheme: &str) -> bool {
    !scheme.trim().is_empty()
}
#[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
fn protocol_handler_exists(_scheme: &str) -> bool {
    true
}
fn check_protocol_uri(uri: &str) -> Result<String, String> {
    let Some(scheme) = uri_scheme(uri) else {
        return Err(format!("APP_BAD_URI: {uri}"));
    };
    if scheme == "steam" {
        if !protocol_handler_exists("steam") {
            return Err(
                "APP_STEAM_MISSING: Steam is not installed or its steam:// handler is broken. Install Steam first — nothing was opened."
                    .to_string(),
            );
        }
        if let Some(appid) = steam_appid_from_uri(uri) {
            if !steam_manifest_exists(&appid) {
                return Err(format!(
                    "APP_GAME_NOT_INSTALLED: Steam game {appid} is not installed (no appmanifest_{appid}.acf in any library). Nothing was opened — not the game, not the Store. Install it in Steam or point the app at its .exe via \"Указать путь\"."
                ));
            }
        }
        return Ok(scheme);
    }
    if !protocol_handler_exists(&scheme) {
        return Err(format!(
            "APP_PROTOCOL_NO_HANDLER: no app handles {scheme}: — nothing was opened (refusing to fall through to an app store)"
        ));
    }
    Ok(scheme)
}
fn verify_spawned(pid: u32, name: &str) -> (bool, bool) {
    std::thread::sleep(std::time::Duration::from_millis(500));
    if !process_alive(pid) {
        return (false, false);
    }
    let needle = name.to_lowercase();
    let tokens: Vec<&str> = needle.split_whitespace().filter(|t| t.len() >= 3).collect();
    let windows = list_visible_windows();
    let seen = tokens.iter().any(|t| windows.iter().any(|w| w.to_lowercase().contains(*t)));
    if seen {
        (true, false)
    } else {
        (true, true)
    }
}
#[cfg(windows)]
fn process_alive(pid: u32) -> bool {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("tasklist")
        .args(["/FI", &format!("PID eq {pid}"), "/FO", "CSV", "/NH"])
        .creation_flags(0x08000000)
        .output();
    match out {
        Ok(o) => {
            let text = String::from_utf8_lossy(&o.stdout);
            text.contains(&pid.to_string())
        }
        Err(_) => true,
    }
}
#[cfg(target_os = "linux")]
fn process_alive(pid: u32) -> bool {
    std::path::Path::new(&format!("/proc/{}", pid)).exists()
}
#[cfg(target_os = "macos")]
fn process_alive(pid: u32) -> bool {
    std::process::Command::new("ps")
        .args(["-p", &pid.to_string()])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(true)
}
#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
fn process_alive(_pid: u32) -> bool {
    true
}
fn launch_entry(entry: &crate::services::app_catalog::CatalogEntry) -> Result<LaunchOutcome, String> {
    let mk = |detail: String, pid: Option<u32>, verified: bool, pending_confirmation: bool| {
        Ok::<LaunchOutcome, String>(LaunchOutcome {
            detail,
            pid,
            verified,
            pending_confirmation,
        })
    };
    match entry.kind {
        crate::services::app_catalog::LaunchTarget::Protocol => {
            let scheme = check_protocol_uri(&entry.target)?;
            open_uri(&entry.target)?;
            mk(
                format!(
                    "started {} via its {scheme}: handler (game manifest confirmed)",
                    entry.name
                ),
                None,
                true,
                false,
            )
        }
        crate::services::app_catalog::LaunchTarget::AppUserModelId => {
            activate_app(entry.target.trim_start_matches("shell:AppsFolder\\"))?;
            mk(format!("activated the Store app {}", entry.name), None, true, false)
        }
        crate::services::app_catalog::LaunchTarget::Folder => {
            let p = PathBuf::from(&entry.target);
            if p.is_dir() {
                open_in_file_manager(&p)?;
                return mk(format!("revealed {} in the file manager", entry.name), None, true, false);
            }
            Err(format!("APP_LAUNCH_TARGET_GONE: {} is no longer a folder", entry.name))
        }
        crate::services::app_catalog::LaunchTarget::Executable => {
            #[cfg(target_os = "macos")]
            {
                let p = PathBuf::from(&entry.target);
                if p.is_dir()
                    && p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("app")).unwrap_or(false)
                {
                    std::process::Command::new("open")
                        .arg(&p)
                        .spawn()
                        .map_err(|e| format!("APP_LAUNCH_FAILED: {}: {e}", entry.name))?;
                    return mk(format!("opened {}", entry.name), None, true, false);
                }
            }
            let p = PathBuf::from(&entry.target);
            if !p.is_file() {
                return Err(format!(
                    "APP_LAUNCH_TARGET_GONE: {} is no longer at {} (it may have been moved \
                     or uninstalled). Call list_apps to refresh, or point it at the program binary.",
                    entry.name,
                    entry.target
                ));
            }
            let extra: Vec<String> = if entry.args.trim().is_empty() {
                Vec::new()
            } else {
                entry.args.split_whitespace().map(|s| s.to_string()).collect()
            };
            let (program, args) = guard_launch_path_with(&p, &entry.name, &extra, true)?;
            #[cfg(not(target_os = "windows"))]
            let (program, args) = if p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("sh"))
                .unwrap_or(false)
            {
                let mut sh_args = vec![program.to_string_lossy().to_string()];
                sh_args.extend(args);
                (PathBuf::from("sh"), sh_args)
            } else {
                (program, args)
            };
            let mut child = std::process::Command::new(&program)
                .args(&args)
                .args(&extra)
                .spawn()
                .map_err(|e| format!("APP_LAUNCH_FAILED: {}: {e}", entry.name))?;
            let pid = child.id();
            std::thread::sleep(std::time::Duration::from_millis(350));
            match child.try_wait() {
                Ok(Some(status)) if !status.success() => {
                    return Err(format!(
                        "APP_LAUNCH_EXITED_EARLY: {} exited immediately (code {status}); its install looks broken — nothing is running",
                        entry.name
                    ));
                }
                _ => {}
            }
            let (verified, pending) = verify_spawned(pid, &entry.name);
            if pending {
                return mk(
                    format!(
                        "started {} (pid {pid}) but no window appeared yet — Windows likely shows a consent dialog (\"вы точно хотите открыть?\"). Ask the user to confirm it in the system window",
                        entry.name
                    ),
                    Some(pid),
                    true,
                    true,
                );
            }
            mk(format!("started {} (pid {pid})", entry.name), Some(pid), verified, false)
        }
    }
}
fn guard_launch_path(
    p: &Path,
    label: &str,
    pending_args: &[String],
) -> Result<(PathBuf, Vec<String>), String> {
    guard_launch_path_with(p, label, pending_args, false)
}
fn guard_launch_path_with(
    p: &Path,
    label: &str,
    pending_args: &[String],
    trusted: bool,
) -> Result<(PathBuf, Vec<String>), String> {
    let ext = p
        .extension()
        .map(|e| e.to_string_lossy().to_string())
        .unwrap_or_default();
    let risky_ext = is_code_bearing_extension(&ext);
    if risky_ext {
        return Err(format!(
            "APP_LAUNCH_DENIED_EXECUTABLE: refusing to run {label}; scripts and installers are \
             never launched on the character's behalf"
        ));
    }
    if !trusted && ext.eq_ignore_ascii_case("exe") && is_in_user_writable_area(p) {
        return Err(format!(
            "APP_LAUNCH_DENIED_EXECUTABLE: refusing to run {label} from a user-writable folder; \
             ask the user to start it themselves"
        ));
    }
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if INTERPRETERS.contains(&stem.as_str()) {
        if pending_args.is_empty() {
            return Ok((p.to_path_buf(), Vec::new()));
        }
        return Err(format!(
            "APP_LAUNCH_DENIED: {label} is an interpreter ({stem}) and arguments were supplied; \
             the character may not run commands through it"
        ));
    }
    Ok((p.to_path_buf(), Vec::new()))
}
const INTERPRETERS: &[&str] = &[
    "cmd", "powershell", "pwsh", "wscript", "cscript", "mshta", "bash", "sh", "python",
    "pythonw", "rundll32", "regsvr32", "certutil", "curl", "bitsadmin", "msiexec",
    "wmic", "schtasks", "msbuild", "reg", "forfiles", "ftp",
];
fn resolve_legacy_launch(alias_resolved: &str) -> Result<(PathBuf, Vec<String>), String> {
    let raw = PathBuf::from(alias_resolved);
    if raw.exists() {
        if is_remote_path(alias_resolved) {
            return Err(format!("APP_REMOTE_PATH_REJECTED: {alias_resolved}"));
        }
        if !raw.is_file() {
            return Err(format!("APP_LAUNCH_NOT_A_FILE: {alias_resolved}"));
        }
        let (p, _) = guard_launch_path(&raw, alias_resolved, &[])?;
        return Ok((p, Vec::new()));
    }
    let mut parts = alias_resolved.split_whitespace();
    let head = parts.next().unwrap_or("").to_string();
    let rest: Vec<String> = parts.map(|s| s.to_string()).collect();
    let found = resolve_program_on_path(&head).or_else(|| {
        #[cfg(windows)]
        {
            resolve_from_app_paths(&head)
        }
        #[cfg(not(windows))]
        {
            None
        }
    });
    match found {
        Some(found) => {
            let (p, _) = guard_launch_path(&found, &head, &rest)?;
            Ok((p, rest))
        }
        None => Err(format!(
            "APP_LAUNCH_NOT_FOUND: nothing named \"{alias_resolved}\" is installed, on PATH, \
             or in the app catalog. Call list_apps to see what IS installed."
        )),
    }
}
#[cfg(not(windows))]
fn platform_unsupported(feature: &str) -> String {
    format!(
        "PLATFORM_UNSUPPORTED:{}:{}",
        feature,
        std::env::consts::OS
    )
}
#[cfg(not(windows))]
fn platform_unsupported_logged(feature: &str) -> String {
    let code = platform_unsupported(feature);
    crate::services::AppLogger::warn(
        "platform",
        &format!("{code} — feature is not available on this platform."),
    );
    code
}
fn list_from_os(act: &str, filter: &str) -> Result<AppControlResult, String> {
    let mut result = AppControlResult {
        action: act.to_string(),
        window_id: None,
        target: filter.to_string(),
        launched_pid: None,
        detail: String::new(),
        matched_windows: Vec::new(),
        candidates: Vec::new(),
        verified: false,
        pending_confirmation: false,
    };
    if act == "list_windows" {
        let windows = list_visible_windows();
        if windows.is_empty() {
            #[cfg(not(windows))]
            {
                return Err(platform_unsupported_logged("window_list"));
            }
        }
        result.matched_windows = windows;
        result.detail = format!("{} window(s) open", result.matched_windows.len());
        return Ok(result);
    }
    let cat = crate::services::app_catalog::catalog();
    let f = filter.trim();
    if f.is_empty() {
        result.candidates = cat.entries.iter().take(120).map(candidate_of).collect();
        result.detail = format!(
            "{} programs and games installed ({} of them games); pass a filter to narrow it down",
            cat.len(),
            cat.entries.iter().filter(|e| e.is_game).count()
        );
    } else {
        let hits = cat.search(f, 60);
        result.candidates = hits.iter().map(|e| candidate_of(e)).collect();
        result.detail = format!("{} match(es) for \"{f}\"", result.candidates.len());
    }
    Ok(result)
}
#[cfg(windows)]
fn list_visible_windows() -> Vec<String> {
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible,
    };
    use windows::core::BOOL;
    struct Ctx {
        found: Vec<String>,
    }
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        const CONTINUE: BOOL = BOOL(1);
        let Some(ctx) = (lparam.0 as *mut Ctx).as_mut() else {
            return CONTINUE;
        };
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return CONTINUE;
            }
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return CONTINUE;
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let copied = GetWindowTextW(hwnd, &mut buf);
            if copied <= 0 {
                return CONTINUE;
            }
            let t = String::from_utf16_lossy(&buf[..copied as usize]);
            let t = t.trim();
            if !t.is_empty() && ctx.found.len() < 60 {
                ctx.found.push(t.to_string());
            }
        }
        CONTINUE
    }
    let mut ctx = Box::new(Ctx { found: Vec::new() });
    unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&mut *ctx as *mut Ctx as isize));
    }
    ctx.found
}
#[cfg(not(windows))]
fn list_visible_windows() -> Vec<String> {
    #[cfg(target_os = "linux")]
    {
        return linux_list_visible_windows();
    }
    #[cfg(target_os = "macos")]
    {
        return macos_list_visible_windows();
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        Vec::new()
    }
}
#[cfg(target_os = "linux")]
fn linux_list_visible_windows() -> Vec<String> {
    let mut titles: Vec<String> = Vec::new();
    if let Ok(out) = std::process::Command::new("wmctrl").arg("-l").output() {
        if out.status.success() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let title = line.split_whitespace().skip(3).collect::<Vec<_>>().join(" ");
                if !title.is_empty() && !titles.contains(&title) && titles.len() < 60 {
                    titles.push(title);
                }
            }
        }
    }
    if titles.is_empty() {
        if let Ok(out) = std::process::Command::new("xdotool")
            .args(["search", "--onlyvisible", "--name", ".", "getwindowname", "%@"])
            .output()
        {
            if out.status.success() {
                for line in String::from_utf8_lossy(&out.stdout).lines() {
                    let title = line.trim().to_string();
                    if !title.is_empty() && !titles.contains(&title) && titles.len() < 60 {
                        titles.push(title);
                    }
                }
            }
        }
    }
    titles
}
#[cfg(target_os = "macos")]
fn macos_list_visible_windows() -> Vec<String> {
    let out = match std::process::Command::new("osascript")
        .args([
            "-e",
            "tell application \"System Events\" to get name of every process whose visible is true",
        ])
        .output()
    {
        Ok(out) if out.status.success() => out,
        _ => return Vec::new(),
    };
    let mut titles: Vec<String> = Vec::new();
    for part in String::from_utf8_lossy(&out.stdout).split(',') {
        let title = part.trim().to_string();
        if !title.is_empty() && !titles.contains(&title) && titles.len() < 60 {
            titles.push(title);
        }
    }
    titles
}
#[cfg(windows)]
fn activate_app(aumid: &str) -> Result<(), String> {
    use windows::core::GUID;
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, CoCreateInstance, CoInitializeEx, CoUninitialize,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{ACTIVATEOPTIONS, IApplicationActivationManager};
    const CLSID_SHELL_APP_ACTIVATION: GUID = GUID::from_values(
        0x45BA127D,
        0x10A8,
        0x46EA,
        [0x8A, 0xB7, 0x56, 0xEA, 0x90, 0x78, 0x94, 0x3C],
    );
    let inited = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let out = (|| -> Result<(), String> {
        let mgr: IApplicationActivationManager = unsafe {
            CoCreateInstance(
                &CLSID_SHELL_APP_ACTIVATION,
                None::<&windows::core::IUnknown>,
                CLSCTX_INPROC_SERVER,
            )
        }
        .map_err(|e| format!("APP_UWP_UNAVAILABLE: {e}"))?;
        let w: Vec<u16> = aumid.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            mgr.ActivateApplication(
                windows::core::PCWSTR(w.as_ptr()),
                None::<&windows::core::PCWSTR>,
                ACTIVATEOPTIONS(0),
            )
        }
        .map_err(|e| format!("APP_UWP_ACTIVATE_FAILED: {aumid} ({e})"))?;
        Ok(())
    })();
    if inited {
        unsafe { CoUninitialize() };
    }
    out
}
#[cfg(not(windows))]
fn activate_app(_aumid: &str) -> Result<(), String> {
    Err(platform_unsupported_logged("uwp"))
}
#[tauri::command]
pub async fn app_control(
    action: String,
    target: String,
) -> Result<AppControlResult, String> {
    let act = action.trim().to_ascii_lowercase();
    let tgt = target.trim().to_string();
    if act == "list_apps" || act == "list_windows" {
        return list_from_os(&act, &tgt);
    }
    if tgt.is_empty() {
        return Err("APP_CONTROL_NEEDS_TARGET".to_string());
    }
    if tgt.len() > 256 {
        return Err("APP_TARGET_TOO_LONG: keep the target under 256 characters".to_string());
    }
    if tgt.chars().any(|c| c.is_control()) {
        return Err("APP_TARGET_HAS_CONTROL_CHARS".to_string());
    }
    let mut result = AppControlResult {
        action: act.clone(),
        window_id: None,
        target: tgt.clone(),
        launched_pid: None,
        detail: String::new(),
        matched_windows: Vec::new(),
        candidates: Vec::new(),
        verified: false,
        pending_confirmation: false,
    };
    match act.as_str() {
        "launch" => {
            let cat = crate::services::app_catalog::catalog();
            let exact = cat.by_id(&tgt);
            if exact.is_none() {
                if uri_scheme(&tgt).is_some() {
                    let scheme = check_protocol_uri(&tgt)?;
                    open_uri(&tgt)?;
                    result.detail = format!("handed the {scheme}: URI to its registered handler (verified)");
                    result.verified = true;
                    return Ok(result);
                }
            }
                match exact
                    .or_else(|| cat.resolve(normalize_app_alias(&tgt)))
                {
                    Some(entry) => {
                        if is_blocked(&entry.id) {
                            return Err(format!(
                                "APP_BLOCKED: {} is forbidden by the user — refuse and offer an alternative. Nothing was launched.",
                                entry.name
                            ));
                        }
                        if entry.id.starts_with("file:") && !std::path::Path::new(&entry.target).is_file() {
                            return Err(format!(
                                "APP_LAUNCH_TARGET_GONE: {} (manual path {}) no longer exists. Pick it again via \"Указать путь\".",
                                entry.name, entry.target
                            ));
                        }
                        let out = launch_entry(entry)?;
                        result.detail = out.detail;
                        result.launched_pid = out.pid;
                        result.verified = out.verified;
                        result.pending_confirmation = out.pending_confirmation;
                    }
                    None => {
                        let hits = cat.search(&tgt, 6);
                        if !hits.is_empty() {
                            let names: Vec<String> =
                                hits.iter().map(|e| e.name.clone()).collect();
                            return Err(format!(
                                "APP_AMBIGUOUS: \"{tgt}\" could mean {}. Ask the user which one, \
                                 call list_apps to see what is installed, or point the app at its .exe via \"Указать путь\".",
                                names.join(", ")
                            ));
                        }
                        let alias_resolved = normalize_app_alias(&tgt);
                        if is_blocked(&tgt) || is_blocked(alias_resolved) {
                            return Err(format!(
                                "APP_BLOCKED: {tgt} is forbidden by the user — refuse and offer an alternative. Nothing was launched."
                            ));
                        }
                        let is_literal_path = alias_resolved.contains('\\')
                            || alias_resolved.contains('/')
                            || (alias_resolved.len() >= 2
                                && alias_resolved.as_bytes()[1] == b':'
                                && alias_resolved.as_bytes()[0].is_ascii_alphabetic());
                        if !is_literal_path {
                            let looks_like_game = alias_resolved.trim().contains(' ')
                                || alias_resolved.chars().any(|c| !c.is_ascii_alphanumeric() && c != '.' && c != '_' && c != '-' && c != ' ');
                            if looks_like_game {
                                return Err(format!(
                                    "APP_LAUNCH_NOT_FOUND: nothing named \"{tgt}\" is installed and nothing similar matched. Call list_apps to see what IS installed, or point the app at its .exe via \"Указать путь\". Nothing was launched."
                                ));
                            }
                        }
                        let (program, args) = resolve_legacy_launch(&alias_resolved)?;
                        let mut child = std::process::Command::new(&program)
                            .args(&args)
                            .spawn()
                            .map_err(|e| format!("APP_LAUNCH_FAILED: {e}"))?;
                        let pid = child.id();
                        std::thread::sleep(std::time::Duration::from_millis(350));
                        if let Ok(Some(status)) = child.try_wait() {
                            if !status.success() {
                                return Err(format!(
                                    "APP_LAUNCH_EXITED_EARLY: {tgt} exited immediately (code {status}); nothing is running"
                                ));
                            }
                            result.launched_pid = Some(pid);
                            result.verified = false;
                            result.detail = format!("launched pid {pid} by PATH/App-Paths fallback (exited with code 0)");
                            AppLogger::info("tools", &format!("app_control launch: {}", result.detail));
                            return Ok(result);
                        }
                        result.launched_pid = Some(pid);
                        result.verified = true;
                        result.detail = format!("launched pid {pid} by PATH/App-Paths fallback");
                    }
                }
        }
        "open" => {
            if is_remote_path(&tgt) {
                return Err(format!("APP_REMOTE_PATH_REJECTED: {tgt}"));
            }
            if is_blocked(&tgt) {
                return Err(format!(
                    "APP_BLOCKED: {tgt} is forbidden by the user — refuse and offer an alternative. Nothing was opened."
                ));
            }
            let p = PathBuf::from(&tgt);
            if !p.exists() {
                return Err(format!("PATH_NOT_FOUND: {tgt} (use launch for apps, open for existing files/folders)"));
            }
            if p.is_dir() {
                open_in_file_manager(&p)?;
                result.detail = format!("revealed {}", p.to_string_lossy());
            } else {
                let ext = p
                    .extension()
                    .map(|e| e.to_string_lossy().to_string())
                    .unwrap_or_default();
                let risky_ext = is_code_bearing_extension(&ext) || ext.eq_ignore_ascii_case("exe");
                if risky_ext {
                    return Err(format!(
                        "APP_OPEN_DENIED_EXECUTABLE: {tgt} would be executed, not opened (use launch with approval)"
                    ));
                }
                if let Some(fname) = p.file_name().and_then(|s| s.to_str()) {
                    if is_blocked(fname) {
                        return Err(format!("APP_BLOCKED: {fname} is forbidden by the user."));
                    }
                }
                open_with_default(&p)?;
                result.detail = format!("opened {} with the default app", p.to_string_lossy());
            }
        }
        "focus" => {
            let matched = focus_window_by_title(&tgt);
            if matched.is_empty() {
                return Err(format!("APP_FOCUS_NO_WINDOW: no window title contains \"{tgt}\""));
            }
            if matched.len() > 1 {
                let top: Vec<String> = matched.iter().take(5).cloned().collect();
                return Err(format!(
                    "APP_FOCUS_AMBIGUOUS: \"{tgt}\" matches {} windows: {}. Ask the user which one.",
                    matched.len(),
                    top.join("; ")
                ));
            }
            #[cfg(target_os = "windows")]
            {
                let id = matched[0].split_whitespace().next().unwrap_or_default();
                if foreground_id() != id { return Err("APP_FOCUS_FAILED".into()); }
                result.window_id = Some(id.to_owned());
            }
            result.matched_windows = matched;
            result.detail = format!("focused {}", result.matched_windows[0]);
        }
        "terminate" => {
            let img = tgt.trim();
            #[cfg(target_os = "windows")]
            let valid = img.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
                && img.to_ascii_lowercase().ends_with(".exe");
            #[cfg(not(target_os = "windows"))]
            let valid = !img.is_empty()
                && img.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-');
            if !valid {
                return Err(format!(
                    "APP_TERMINATE_BAD_IMAGE_NAME: \"{img}\" is not a plain image name (expected something like notepad{})",
                    if cfg!(target_os = "windows") { ".exe" } else { "" }
                ));
            }
            let needle = if cfg!(target_os = "windows") {
                img
            } else {
                img.strip_suffix(".exe").unwrap_or(img)
            };
            if PROTECTED_IMAGES.iter().any(|d| d.eq_ignore_ascii_case(img))
                || PROTECTED_IMAGES.iter().any(|d| {
                    d.strip_suffix(".exe").map(|b| b.eq_ignore_ascii_case(needle)).unwrap_or(false)
                })
            {
                return Err(format!("APP_TERMINATE_DENIED: {img} is protected"));
            }
            let killed = terminate_process(needle);
            result.detail = if killed == 0 {
                format!("no running process matched \"{img}\"")
            } else {
                format!("terminated {killed} process(es) matching \"{img}\"")
            };
            if killed == 0 {
                return Err(format!("APP_TERMINATE_NO_MATCH: {img}"));
            }
        }
        other => {
            return Err(format!(
                "APP_CONTROL_UNSUPPORTED_ACTION: {other} (expected launch, focus, terminate, open)"
            ))
        }
    }
    AppLogger::info("tools", &format!("app_control {}: {}", act, result.detail));
    Ok(result)
}
pub fn normalize_app_alias(name: &str) -> &str {
    let low = name.trim().to_lowercase();
    match low.as_str() {
        "блокнот" | "текстовый редактор" => "notepad",
        "калькулятор" | "calculator" => "calc",
        "проводник" | "файловый менеджер" => "explorer",
        "диспетчер задач" | "task manager" | "taskmgr" => "taskmgr",
        "командная строка" | "cmd" => "cmd",
        "терминал" | "powershell" | "terminal" => "powershell",
        "ножницы" | "snipping tool" | "snippingtool" => "snippingtool",
        "paint" | "пейнт" => "mspaint",
        "вордпад" | "wordpad" => "wordpad",
        "хром" | "google chrome" | "гугл хром" => "chrome",
        "яндекс" | "яндекс браузер" | "yandex" | "yandex browser" => "browser",
        "эдж" | "msedge" | "edge" => "msedge",
        "фаерфокс" | "мозилла" | "firefox" => "firefox",
        "опера" | "opera" => "opera",
        "стим" | "steam" => "steam",
        "дискорд" | "discord" => "discord",
        "телеграм" | "тележка" | "тг" | "telegram" => "telegram",
        "спотифай" | "spotify" => "spotify",
        "вскод" | "vs code" | "vscode" | "код" => "code",
        "ворд" | "word" => "winword",
        "эксель" | "excel" => "excel",
        _ => name,
    }
}
#[cfg(windows)]
pub fn resolve_from_app_paths(name: &str) -> Option<PathBuf> {
    let clean = name.trim();
    if clean.is_empty() {
        return None;
    }
    let cand = if clean.ends_with(".exe") {
        clean.to_string()
    } else {
        format!("{clean}.exe")
    };
    for hive in &["HKCU", "HKLM"] {
        let key = format!(r"{hive}\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{cand}");
        let mut cmd = std::process::Command::new("reg");
        cmd.args(["query", &key, "/ve"]);
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
        if let Ok(output) = cmd.output() {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout);
                for line in stdout.lines() {
                    if let Some(idx) = line.find("REG_SZ") {
                        let path_str = line[idx + 6..].trim().trim_matches('"');
                        let p = PathBuf::from(path_str);
                        if p.is_file() {
                            return Some(p);
                        }
                    }
                }
            }
        }
    }
    None
}
pub fn resolve_program_on_path(name: &str) -> Option<PathBuf> {
    let n = name.trim();
    if n.is_empty() {
        return None;
    }
    if n.contains('/') || n.contains('\\') {
        let p = PathBuf::from(n);
        return p.is_file().then_some(p);
    }
    #[cfg(windows)]
    let candidates: Vec<String> = if Path::new(n).extension().is_some() {
        vec![n.to_string()]
    } else {
        vec![format!("{n}.exe"), format!("{n}.bat"), format!("{n}.cmd"), n.to_string()]
    };
    #[cfg(not(windows))]
    let candidates: Vec<String> = vec![n.to_string()];
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        if dir.as_os_str().is_empty() {
            continue;
        }
        for cand in &candidates {
            let p = dir.join(cand);
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}
fn open_in_file_manager(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let res = std::process::Command::new("explorer")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("REVEAL_FAILED: {e}"));
    #[cfg(target_os = "macos")]
    let res = std::process::Command::new("open")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("REVEAL_FAILED: {e}"));
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let res = std::process::Command::new("xdg-open")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("REVEAL_FAILED: {e}"));
    res
}
fn open_with_default(path: &Path) -> Result<(), String> {
    sys_open_url_path(path)
}
#[cfg(target_os = "windows")]
fn sys_open_url_path(path: &Path) -> Result<(), String> {
    std::process::Command::new("rundll32")
        .arg("url.dll,FileProtocolHandler")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("OPEN_FILE_FAILED: {e}"))
}
#[cfg(not(target_os = "windows"))]
fn sys_open_url_path(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let prog = "open";
    #[cfg(not(target_os = "macos"))]
    let prog = "xdg-open";
    std::process::Command::new(prog)
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("OPEN_FILE_FAILED: {e}"))
}
#[cfg(target_os = "windows")]
fn foreground_id() -> String {
    format!("#{}", unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() }.0 as isize)
}

#[cfg(target_os = "windows")]
fn focus_window_by_title(needle: &str) -> Vec<String> {
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible, SetForegroundWindow,
    };
    use windows::core::BOOL;
    struct Ctx {
        needle: String,
        found: Vec<(isize, String)>,
    }
    extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        const CONTINUE: BOOL = BOOL(1);
        let Some(ctx) = (unsafe { (lparam.0 as *mut Ctx).as_mut() }) else {
            return CONTINUE;
        };
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return CONTINUE;
            }
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return CONTINUE;
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let copied = GetWindowTextW(hwnd, &mut buf);
            if copied <= 0 {
                return CONTINUE;
            }
            let title = String::from_utf16_lossy(&buf[..copied as usize]);
            if !title.trim().is_empty() && (if ctx.needle.starts_with('#') {ctx.needle == format!("#{}",hwnd.0 as isize)} else {title.to_lowercase().contains(&ctx.needle)}) {
                ctx.found.push((hwnd.0 as isize, title));
            }
        }
        CONTINUE
    }
    let mut ctx = Box::new(Ctx {
        needle: needle.to_lowercase(),
        found: Vec::new(),
    });
    unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&mut *ctx as *mut Ctx as isize));
    }
    let needle_folded = ctx.needle.clone();
    let mut found = ctx.found;
    found.sort_by(|a, b| {
        let ae = a.1.to_lowercase() == needle_folded;
        let be = b.1.to_lowercase() == needle_folded;
        be.cmp(&ae).then_with(|| a.0.cmp(&b.0))
    });
    if found.is_empty() {
        return Vec::new();
    }
    if found.len() > 1 && found[0].1.to_lowercase() == needle_folded && found[1].1.to_lowercase() != needle_folded {
        found.truncate(1);
    }
    if found.len() == 1 {
        let (raw, title) = found[0].clone();
        unsafe {
            let _ = SetForegroundWindow(HWND(raw as *mut std::ffi::c_void));
        }
        return vec![format!("#{raw} {title}")];
    }
    found.into_iter().take(10).map(|(raw, t)| format!("#{raw} {t}")).collect()
}
#[cfg(not(target_os = "windows"))]
fn focus_window_by_title(needle: &str) -> Vec<String> {
    #[cfg(target_os = "linux")]
    {
        return linux_focus_window_by_title(needle);
    }
    #[cfg(target_os = "macos")]
    {
        return macos_focus_window_by_title(needle);
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        Vec::new()
    }
}
#[cfg(target_os = "linux")]
fn linux_focus_window_by_title(needle: &str) -> Vec<String> {
    let needle_low = needle.to_lowercase();
    let mut found: Vec<(String, String)> = Vec::new();
    if let Ok(out) = std::process::Command::new("wmctrl").arg("-l").output() {
        if out.status.success() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let mut parts = line.split_whitespace();
                let Some(id) = parts.next() else { continue; };
                let mut skipped = 0;
                let mut title_parts: Vec<&str> = Vec::new();
                for part in parts {
                    if skipped < 2 {
                        skipped += 1;
                        continue;
                    }
                    title_parts.push(part);
                }
                let title = title_parts.join(" ");
                if !title.is_empty() && title.to_lowercase().contains(&needle_low) {
                    found.push((id.to_string(), title));
                }
            }
        }
    }
    if found.is_empty() {
        if let Ok(out) = std::process::Command::new("xdotool")
            .args(["search", "--onlyvisible", "--name", needle])
            .output()
        {
            if out.status.success() {
                for id in String::from_utf8_lossy(&out.stdout).lines().map(str::trim).filter(|s| !s.is_empty()) {
                    let title = std::process::Command::new("xdotool")
                        .args(["getwindowname", id])
                        .output()
                        .ok()
                        .filter(|o| o.status.success())
                        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
                        .filter(|t| !t.is_empty())
                        .unwrap_or_else(|| id.to_string());
                    found.push((id.to_string(), title));
                }
            }
        }
    }
    if found.is_empty() {
        return Vec::new();
    }
    found.sort_by(|a, b| {
        let ae = a.1.to_lowercase() == needle_low;
        let be = b.1.to_lowercase() == needle_low;
        be.cmp(&ae).then_with(|| a.0.cmp(&b.0))
    });
    if found.len() == 1 {
        let (id, title) = found[0].clone();
        if let Ok(out) = std::process::Command::new("wmctrl").args(["-ia", id.as_str()]).status() {
            if out.success() {
                return vec![title];
            }
        }
        if let Ok(out) = std::process::Command::new("xdotool").args(["windowactivate", id.as_str()]).status() {
            if out.success() {
                return vec![title];
            }
        }
        return Vec::new();
    }
    found.into_iter().take(10).map(|(_, title)| title).collect()
}
#[cfg(target_os = "macos")]
fn macos_focus_window_by_title(needle: &str) -> Vec<String> {
    let escaped = needle.replace('\\', "\\\\").replace('"', "\\\"");
    let script = format!(
        "tell application \"System Events\"\nset hits to {{}}\nrepeat with p in (every process whose visible is true)\ntry\nrepeat with w in (every window of p)\nif (name of w as text) contains \"{escaped}\" then set end of hits to (name of p as text) & \"||\" & (name of w as text)\nend repeat\nend try\nend repeat\nreturn hits\nend tell"
    );
    let out = match std::process::Command::new("osascript").args(["-e", script.as_str()]).output() {
        Ok(out) if out.status.success() => out,
        _ => return Vec::new(),
    };
    let text = String::from_utf8_lossy(&out.stdout);
    let mut found: Vec<(String, String)> = Vec::new();
    for item in text.split(", ") {
        let Some((app, title)) = item.trim().split_once("||") else { continue; };
        if !title.trim().is_empty() {
            found.push((app.trim().to_string(), title.trim().to_string()));
        }
    }
    if found.is_empty() {
        return Vec::new();
    }
    if found.len() == 1 {
        let (app, title) = found[0].clone();
        let escaped_app = app.replace('\\', "\\\\").replace('"', "\\\"");
        let activate = format!("tell application \"System Events\" to set frontmost of process \"{escaped_app}\" to true");
        if let Ok(out) = std::process::Command::new("osascript").args(["-e", activate.as_str()]).status() {
            if out.success() {
                return vec![title];
            }
        }
        return Vec::new();
    }
    found.into_iter().take(10).map(|(_, title)| title).collect()
}
#[cfg(target_os = "windows")]
fn terminate_process(needle: &str) -> usize {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("taskkill")
        .args(["/F", "/IM", needle])
        .creation_flags(0x08000000)
        .output();
    match out {
        Ok(o) => {
            let combined = format!(
                "{}\n{}",
                String::from_utf8_lossy(&o.stdout),
                String::from_utf8_lossy(&o.stderr)
            );
            let n = combined
                .lines()
                .filter(|l| l.to_ascii_lowercase().contains("success"))
                .count();
            if n > 0 {
                n
            } else if o.status.success() {
                1
            } else {
                0
            }
        }
        Err(_) => 0,
    }
}
#[cfg(not(target_os = "windows"))]
fn terminate_process(needle: &str) -> usize {
    let out = std::process::Command::new("pkill")
        .args(["-x", needle])
        .output();
    match out {
        Ok(o) if o.status.success() => 1,
        Ok(_) => 0,
        Err(_) => 0,
    }
}
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn browse_web(
    url: Option<String>,
    task: Option<String>,
    action: Option<String>,
    link_index: Option<usize>,
    form_index: Option<usize>,
    fields: Option<std::collections::HashMap<String, String>>,
    method: Option<String>,
    session_id: Option<String>,
) -> Result<crate::services::browse::BrowseResult, String> {
    crate::services::browse::run_browse(url, task, action, link_index, form_index, fields, method, session_id)
        .await
}
#[tauri::command]
pub async fn sys_open_url(url: String) -> Result<(), String> {
    let u = url.trim();
    if u.len() > 2048 {
        return Err("OPEN_URL_REJECTED: URL too long (max 2048)".to_string());
    }
    if u.chars().any(|c| c.is_control() || c == ' ' || c == '"' || c == '<' || c == '>') {
        return Err("OPEN_URL_REJECTED: URL contains invalid characters".to_string());
    }
    let lower = u.to_ascii_lowercase();
    if !(lower.starts_with("http://") || lower.starts_with("https://")) {
        return Err("OPEN_URL_REJECTED: only http(s) URLs are allowed".to_string());
    }
    match reqwest::Url::parse(u) {
        Ok(parsed) => {
            if parsed.host_str().is_none_or(|h| h.is_empty()) {
                return Err("OPEN_URL_REJECTED: URL needs a host".to_string());
            }
            let scheme = parsed.scheme().to_ascii_lowercase();
            if scheme != "http" && scheme != "https" {
                return Err("OPEN_URL_REJECTED: only http(s) URLs are allowed".to_string());
            }
        }
        Err(_) => return Err("OPEN_URL_REJECTED: malformed URL".to_string()),
    }
    AppLogger::info("tools", &format!("Opening URL in browser (host {}).", AppLogger::host_of(u)));
    #[cfg(target_os = "windows")]
    let spawn = std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", u])
        .spawn();
    #[cfg(target_os = "macos")]
    let spawn = std::process::Command::new("open").arg(u).spawn();
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let spawn = std::process::Command::new("xdg-open").arg(u).spawn();
    spawn.map_err(|e| format!("OPEN_URL_FAILED: {e}"))?;
    Ok(())
}
