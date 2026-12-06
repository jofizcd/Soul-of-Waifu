use cpal::traits::{DeviceTrait, HostTrait};
use serde::Serialize;
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct NativeAudioDevice {
    pub key: String,
    pub name: String,
    pub kind: String,
    pub is_default: bool,
}
fn push_device(
    out: &mut Vec<NativeAudioDevice>,
    kind: &str,
    id: Option<String>,
    name: &str,
    default_name: Option<&str>,
) {
    let name = name.trim();
    if name.is_empty() {
        return;
    }
    let stable = id.unwrap_or_else(|| name.to_string());
    out.push(NativeAudioDevice {
        key: format!("{kind}:{stable}"),
        name: name.to_string(),
        kind: kind.to_string(),
        is_default: default_name == Some(name),
    });
}
fn pick_display_name<'a>(bare: &'a str, extended: &'a [String]) -> &'a str {
    extended
        .first()
        .map(String::as_str)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(bare)
}
fn collect<I>(kind: &str, devices: I, default_name: Option<&str>) -> Vec<NativeAudioDevice>
where
    I: Iterator<Item = cpal::Device>,
{
    let mut out = Vec::new();
    for device in devices {
        let desc = match device.description() {
            Ok(d) => d,
            Err(_) => continue,
        };
        let name = pick_display_name(desc.name(), desc.extended());
        let id = device.id().ok().map(|id| id.to_string());
        push_device(&mut out, kind, id, name, default_name);
    }
    out
}
#[tauri::command]
pub fn list_audio_devices() -> Vec<NativeAudioDevice> {
    let host = cpal::default_host();
    let default_name = |d: cpal::Device| {
        d.description()
            .ok()
            .map(|desc| pick_display_name(desc.name(), desc.extended()).to_string())
    };
    let default_in = host.default_input_device().and_then(default_name);
    let default_out = host.default_output_device().and_then(default_name);
    let mut devices = Vec::new();
    if let Ok(inputs) = host.input_devices() {
        devices.extend(collect("input", inputs, default_in.as_deref()));
    }
    if let Ok(outputs) = host.output_devices() {
        devices.extend(collect("output", outputs, default_out.as_deref()));
    }
    devices
}
