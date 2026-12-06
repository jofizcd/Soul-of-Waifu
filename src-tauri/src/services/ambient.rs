use std::fs::File;
use std::io::BufReader;
use std::path::PathBuf;
use std::sync::mpsc::{self, Sender};
use std::sync::{Mutex, OnceLock, RwLock};
use std::time::Duration;
use cpal::traits::{DeviceTrait, HostTrait};
use rodio::{Decoder, DeviceSinkBuilder, MixerDeviceSink, Player};
use crate::models::{AmbientTrackInfo, AmbientStatus};
use crate::services::app_logger::AppLogger;
use crate::services::path_resolver::PathResolver;
struct AmbientState {
    is_playing: bool,
    current_track: Option<String>,
    volume: f32,
}
fn get_state() -> &'static RwLock<AmbientState> {
    static STATE: OnceLock<RwLock<AmbientState>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(AmbientState {
            is_playing: false,
            current_track: None,
            volume: 0.75,
        })
    })
}
enum AmbientCmd {
    Play { path: PathBuf, volume: f32 },
    SetVolume(f32),
    SetOutput { endpoint: Option<String> },
    Stop,
}
fn player_sender() -> &'static Mutex<Option<Sender<AmbientCmd>>> {
    static SENDER: OnceLock<Mutex<Option<Sender<AmbientCmd>>>> = OnceLock::new();
    SENDER.get_or_init(|| Mutex::new(None))
}
pub struct AmbientService;
impl AmbientService {
    pub fn clamp_volume(raw: f32) -> f32 {
        raw.clamp(0.0, 1.0)
    }
    pub fn list_tracks() -> Vec<AmbientTrackInfo> {
        let dir = PathResolver::resolve("assets/ambient");
        let mut tracks = Vec::new();
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
                    if matches!(ext.as_str(), "wav" | "mp3" | "ogg" | "flac") {
                        let file_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                        let title = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
                        let id = title.to_lowercase().replace(' ', "_");
                        tracks.push(AmbientTrackInfo {
                            id,
                            title,
                            file_name,
                            path: path.to_string_lossy().replace('\\', "/"),
                            size_bytes,
                        });
                    }
                }
            }
        }
        tracks.sort_by(|a, b| a.title.cmp(&b.title));
        tracks
    }
    pub fn resolve_track_file(name: &str) -> Option<PathBuf> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return None;
        }
        let direct = PathBuf::from(trimmed);
        let cand = if direct.is_absolute() {
            direct
        } else {
            PathResolver::resolve(trimmed)
        };
        if cand.is_file() {
            return Some(cand);
        }
        if !trimmed.contains('/') && !trimmed.contains('\\') {
            let in_dir = PathResolver::resolve("assets/ambient").join(trimmed);
            if in_dir.is_file() {
                return Some(in_dir);
            }
        }
        let want = trimmed.to_lowercase();
        for t in Self::list_tracks() {
            if t.title.to_lowercase() == want
                || t.file_name.to_lowercase() == want
                || t.id == want.replace(' ', "_")
            {
                let p = PathBuf::from(&t.path);
                if p.is_file() {
                    return Some(p);
                }
            }
        }
        None
    }
    pub fn parse_output_endpoint(stored: &str) -> Option<String> {
        let s = stored.trim();
        if s.is_empty() || s.eq_ignore_ascii_case("default") {
            return None;
        }
        let s = s.strip_prefix("native:").unwrap_or(s);
        let (kind, id) = match s.split_once(':') {
            Some((k, rest)) => (k, rest),
            None => return None,
        };
        if !kind.eq_ignore_ascii_case("output") || id.trim().is_empty() {
            return None;
        }
        Some(id.to_string())
    }
    fn open_sink(endpoint: Option<&str>) -> Result<MixerDeviceSink, String> {
        if let Some(wanted) = endpoint.map(str::trim).filter(|s| !s.is_empty()) {
            let host = cpal::default_host();
            if let Ok(devices) = host.output_devices() {
                for dev in devices {
                    let dev_id = dev.id().ok().map(|id| id.to_string()).unwrap_or_default();
                    if dev_id == wanted {
                        return DeviceSinkBuilder::from_device(dev)
                            .map_err(|e| format!("cannot use output {}: {}", wanted, e))
                            .and_then(|b| {
                                b.open_stream()
                                    .map_err(|e| format!("cannot open output {}: {}", wanted, e))
                            });
                    }
                }
            }
            AppLogger::warn(
                "ambient",
                &format!("output device not found ({}), falling back to default", wanted),
            );
        }
        DeviceSinkBuilder::open_default_sink().map_err(|e| e.to_string())
    }
    fn ensure_player() -> Result<Sender<AmbientCmd>, String> {
        let mut guard = player_sender().lock().map_err(|e| e.to_string())?;
        if let Some(tx) = guard.as_ref() {
            return Ok(tx.clone());
        }
        let (tx, rx) = mpsc::channel::<AmbientCmd>();
        std::thread::Builder::new()
            .name("sow-ambient".to_string())
            .spawn(move || Self::player_loop(rx))
            .map_err(|e| format!("Cannot start audio thread: {}", e))?;
        *guard = Some(tx.clone());
        Ok(tx)
    }
    fn player_loop(rx: mpsc::Receiver<AmbientCmd>) {
        let mut endpoint: Option<String> = None;
        let mut output: Option<(MixerDeviceSink, Player)> = None;
        let mut current: Option<(PathBuf, f32)> = None;
        let ensure_output = |endpoint: &Option<String>,
                             output: &mut Option<(MixerDeviceSink, Player)>|
         -> bool {
            let sink = match Self::open_sink(endpoint.as_deref()) {
                Ok(s) => s,
                Err(e) => {
                    AppLogger::warn("ambient", &format!("no audio output device: {}", e));
                    return false;
                }
            };
            let player = Player::connect_new(sink.mixer());
            *output = Some((sink, player));
            true
        };
        loop {
            while let Ok(cmd) = rx.try_recv() {
                match cmd {
                    AmbientCmd::Play { path, volume } => {
                        if output.is_none() && !ensure_output(&endpoint, &mut output) {
                            current = None;
                            continue;
                        }
                        let volume = volume.clamp(0.0, 1.0);
                        if let Some((_, player)) = output.as_mut() {
                            player.clear();
                            player.set_volume(volume);
                            match Self::decode_file(&path) {
                                Some(src) => {
                                    player.append(src);
                                    player.play();
                                    current = Some((path, volume));
                                }
                                None => {
                                    AppLogger::warn("ambient", &format!("cannot decode, skipping: {}", path.display()));
                                    current = None;
                                }
                            }
                        }
                    }
                    AmbientCmd::SetVolume(v) => {
                        let v = v.clamp(0.0, 1.0);
                        if let Some((_, player)) = output.as_mut() {
                            player.set_volume(v);
                        }
                        if let Some(entry) = current.as_mut() {
                            entry.1 = v;
                        }
                    }
                    AmbientCmd::SetOutput { endpoint: next } => {
                        if next == endpoint {
                            continue;
                        }
                        endpoint = next;
                        if output.is_some() {
                            output = None;
                            if ensure_output(&endpoint, &mut output) {
                                if let Some((path, volume)) = current.clone() {
                                    if let Some((_, player)) = output.as_mut() {
                                        player.set_volume(volume);
                                        if let Some(src) = Self::decode_file(&path) {
                                            player.append(src);
                                            player.play();
                                        }
                                    }
                                }
                            } else if current.is_some() {
                                current = None;
                            }
                        }
                    }
                    AmbientCmd::Stop => {
                        if let Some((_, player)) = output.as_mut() {
                            player.pause();
                            player.clear();
                        }
                        current = None;
                    }
                }
            }
            if let Some((path, _)) = current.as_ref() {
                if let Some((_, player)) = output.as_mut() {
                    if player.len() < 2 {
                        match Self::decode_file(path) {
                            Some(src) => player.append(src),
                            None => {
                                AppLogger::warn("ambient", &format!("lost file, stopping: {}", path.display()));
                                player.pause();
                                player.clear();
                                current = None;
                            }
                        }
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(200));
        }
    }
    fn decode_file(path: &PathBuf) -> Option<Decoder<std::io::BufReader<File>>> {
        let file = File::open(path).ok()?;
        Decoder::new(BufReader::new(file)).ok()
    }
    pub fn play(track_name: &str, volume: Option<f32>) -> Result<(), String> {
        let path = Self::resolve_track_file(track_name)
            .ok_or_else(|| format!("Ambient track not found: \"{}\". Drop .mp3/.wav files into assets/ambient.", track_name))?;
        let vol = volume.map(Self::clamp_volume).unwrap_or_else(|| {
            get_state().read().map(|s| s.volume).unwrap_or(0.75)
        });
        let tx = Self::ensure_player()?;
        tx.send(AmbientCmd::Play { path, volume: vol })
            .map_err(|e| format!("Audio thread gone: {}", e))?;
        let mut state = get_state().write().map_err(|e| e.to_string())?;
        state.is_playing = true;
        state.current_track = Some(track_name.to_string());
        state.volume = vol;
        Ok(())
    }
    pub fn stop() -> Result<(), String> {
        if let Ok(guard) = player_sender().lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(AmbientCmd::Stop);
            }
        }
        let mut state = get_state().write().map_err(|e| e.to_string())?;
        state.is_playing = false;
        Ok(())
    }
    pub fn set_output(stored: &str) -> Result<(), String> {
        let endpoint = Self::parse_output_endpoint(stored);
        let tx = Self::ensure_player()?;
        tx.send(AmbientCmd::SetOutput { endpoint: endpoint.clone() })
            .map_err(|e| format!("Audio thread gone: {}", e))?;
        AppLogger::info(
            "ambient",
            &format!(
                "output routed to {}.",
                endpoint.as_deref().unwrap_or("OS default")
            ),
        );
        Ok(())
    }
    pub fn set_volume(volume: f32) -> Result<(), String> {        let vol = Self::clamp_volume(volume);
        if let Ok(guard) = player_sender().lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(AmbientCmd::SetVolume(vol));
            }
        }
        let mut state = get_state().write().map_err(|e| e.to_string())?;
        state.volume = vol;
        Ok(())
    }
    pub fn get_status() -> Result<AmbientStatus, String> {
        let state = get_state().read().map_err(|e| e.to_string())?;
        Ok(AmbientStatus {
            is_playing: state.is_playing,
            current_track: state.current_track.clone(),
            volume: state.volume,
        })
    }
}
