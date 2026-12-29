use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use serde::{Deserialize, Serialize};
use sherpa_onnx::{
    OfflineRecognizer, OfflineRecognizerConfig, SileroVadModelConfig, VadModelConfig,
    VoiceActivityDetector,
};
use crate::services::path_resolver::PathResolver;
pub const STT_SAMPLE_RATE: u32 = 16_000;
pub struct SttPackFile {
    pub name: &'static str,
    pub required: bool,
}
pub struct SttPackDef {
    pub id: &'static str,
    pub kind: &'static str,
    pub label: &'static str,
    pub lang: &'static str,
    pub size_approx_mb: u32,
    pub license: &'static str,
    pub attribution: &'static str,
    pub source: SttPackSource,
    pub files: &'static [SttPackFile],
}
pub enum SttPackSource {
    SherpaTarball { url: &'static str },
    DirectFiles { files: &'static [(&'static str, &'static str)] },
}
const ZIPFORMER_RU: SttPackDef = SttPackDef {
    id: "zipformer-ru",
    kind: "zipformer_bpe",
    label: "Zipformer RU (Russian, fast)",
    lang: "ru",
    size_approx_mb: 57,
    license: "Apache-2.0",
    attribution: "vosk-model-ru (Alpha Cephei) / k2-fsa sherpa-onnx export",
    source: SttPackSource::SherpaTarball {
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-zipformer-ru-int8-2025-04-20.tar.bz2",
    },
    files: &[
        SttPackFile { name: "encoder.int8.onnx", required: true },
        SttPackFile { name: "decoder.onnx", required: true },
        SttPackFile { name: "joiner.int8.onnx", required: true },
        SttPackFile { name: "bpe.model", required: true },
        SttPackFile { name: "tokens.txt", required: true },
    ],
};
const WHISPER_BASE: SttPackDef = SttPackDef {
    id: "whisper-base",
    kind: "whisper",
    label: "Whisper Base (multilingual)",
    lang: "multi",
    size_approx_mb: 198,
    license: "MIT",
    attribution: "Whisper by OpenAI, ONNX export by k2-fsa sherpa-onnx",
    source: SttPackSource::SherpaTarball {
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.tar.bz2",
    },
    files: &[
        SttPackFile { name: "base-encoder.int8.onnx", required: true },
        SttPackFile { name: "base-decoder.int8.onnx", required: true },
        SttPackFile { name: "base-tokens.txt", required: true },
    ],
};
pub const SILERO_VAD_DIR: &str = "silero-vad";
pub const SILERO_VAD_FILE: &str = "silero_vad.onnx";
pub const SILERO_VAD_URL: &str =
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx";
pub const SILERO_VAD_LICENSE: &str = "MIT";
pub const STT_PACKS: &[SttPackDef] = &[ZIPFORMER_RU, WHISPER_BASE];
pub fn stt_pack_def(pack_id: &str) -> Option<&'static SttPackDef> {
    STT_PACKS.iter().find(|p| p.id == pack_id)
}
pub fn stt_pack_dir(pack_id: &str) -> PathBuf {
    PathResolver::resolve_write(&format!("app/models/stt/{}", pack_id))
}
pub fn vad_path() -> PathBuf {
    PathResolver::resolve_write(&format!("app/models/stt/{}/{}", SILERO_VAD_DIR, SILERO_VAD_FILE))
}
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SttPackStatus {
    pub id: String,
    pub kind: String,
    pub label: String,
    pub lang: String,
    pub license: String,
    pub size_approx_mb: u32,
    pub ready: bool,
    pub have_files: usize,
    pub total_files: usize,
    pub size_bytes: u64,
}
fn dir_size(dir: &PathBuf) -> u64 {
    let mut total = 0u64;
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    total += meta.len();
                }
            }
        }
    }
    total
}
pub fn stt_pack_status(pack: &SttPackDef) -> SttPackStatus {
    let dir = stt_pack_dir(pack.id);
    let mut have = 0usize;
    for f in pack.files {
        if dir.join(f.name).is_file() {
            have += 1;
        }
    }
    SttPackStatus {
        id: pack.id.to_string(),
        kind: pack.kind.to_string(),
        label: pack.label.to_string(),
        lang: pack.lang.to_string(),
        license: pack.license.to_string(),
        size_approx_mb: pack.size_approx_mb,
        ready: have == pack.files.len(),
        have_files: have,
        total_files: pack.files.len(),
        size_bytes: dir_size(&dir),
    }
}
pub fn stt_list_packs() -> Vec<SttPackStatus> {
    STT_PACKS.iter().map(stt_pack_status).collect()
}
pub fn default_pack_id() -> Option<&'static str> {
    if let Some(p) = STT_PACKS.iter().find(|p| p.id == "zipformer-ru") {
        if stt_pack_status(p).ready {
            return Some(p.id);
        }
    }
    STT_PACKS
        .iter()
        .find(|p| stt_pack_status(p).ready)
        .map(|p| p.id)
}
fn engines() -> &'static Mutex<HashMap<String, Arc<OfflineRecognizer>>> {
    static ENGINES: OnceLock<Mutex<HashMap<String, Arc<OfflineRecognizer>>>> = OnceLock::new();
    ENGINES.get_or_init(|| Mutex::new(HashMap::new()))
}
const VAD_WINDOW: usize = 512;
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum VadMode {
    Silero,
    Browser,
}
fn feed_vad(vad: &VoiceActivityDetector, pcm: &[f32]) {
    let mut frames = pcm.chunks_exact(VAD_WINDOW);
    for frame in &mut frames {
        vad.accept_waveform(frame);
    }
    let tail = frames.remainder();
    if !tail.is_empty() {
        let mut frame = [0.0; VAD_WINDOW];
        frame[..tail.len()].copy_from_slice(tail);
        vad.accept_waveform(&frame);
    }
}
fn silero_has_speech(pcm: &[f32]) -> Option<bool> {
    static VAD: Mutex<Option<VoiceActivityDetector>> = Mutex::new(None);
    let mut slot = VAD.lock().ok()?;
    if slot.is_none() {
        *slot = Some(build_vad().ok()?);
    }
    let vad = slot.as_ref()?;
    vad.clear();
    vad.reset();
    feed_vad(vad, pcm);
    vad.flush();
    let speech = !vad.is_empty();
    vad.clear();
    Some(speech)
}
fn path_str(p: &std::path::Path) -> String {
    p.to_string_lossy().into_owned()
}
fn build_engine(pack_id: &str) -> Result<OfflineRecognizer, String> {
    if !crate::services::native_runtime::sherpa_runtime_available() {
        return Err(
            "STT_NATIVE_MISSING: the sherpa-onnx runtime libraries were not found next to the app \
             (app/utils/sherpa-onnx-<os>-<arch>-shared). Repair or reinstall the app."
                .to_string(),
        );
    }
    let pack = stt_pack_def(pack_id).ok_or_else(|| format!("STT_PACK_UNKNOWN: {pack_id}"))?;
    let dir = stt_pack_dir(pack_id);
    let status = stt_pack_status(pack);
    if !status.ready {
        return Err(format!(
            "STT_WEIGHTS_MISSING: pack \"{}\" is missing {} of {} files ({}).",
            pack_id,
            status.total_files - status.have_files,
            status.total_files,
            dir.display()
        ));
    }
    let mut cfg = OfflineRecognizerConfig::default();
    cfg.feat_config.sample_rate = STT_SAMPLE_RATE as i32;
    cfg.feat_config.feature_dim = 80;
    let (provider, threads) = crate::services::voice::device::select("stt");
    cfg.model_config.provider = Some(provider.clone());
    cfg.model_config.num_threads = threads;
    match pack.kind {
        "zipformer_bpe" => {
            cfg.model_config.transducer.encoder = Some(path_str(&dir.join("encoder.int8.onnx")));
            cfg.model_config.transducer.decoder = Some(path_str(&dir.join("decoder.onnx")));
            cfg.model_config.transducer.joiner = Some(path_str(&dir.join("joiner.int8.onnx")));
            cfg.model_config.bpe_vocab = Some(path_str(&dir.join("bpe.model")));
            cfg.model_config.tokens = Some(path_str(&dir.join("tokens.txt")));
        }
        "whisper" => {
            cfg.model_config.whisper.encoder = Some(path_str(&dir.join("base-encoder.int8.onnx")));
            cfg.model_config.whisper.decoder = Some(path_str(&dir.join("base-decoder.int8.onnx")));
            cfg.model_config.tokens = Some(path_str(&dir.join("base-tokens.txt")));
            cfg.model_config.whisper.language = None;
            cfg.model_config.whisper.task = Some("transcribe".to_string());
        }
        other => return Err(format!("STT_KIND_UNKNOWN: {other}")),
    }
    OfflineRecognizer::create(&cfg).or_else(|| {
        if provider == "cpu" {return None;}
        crate::services::AppLogger::warn("stt", "Provider failed to initialise, retrying on CPU");
        cfg.model_config.provider = Some("cpu".into());
        OfflineRecognizer::create(&cfg)
    }).ok_or_else(|| {
        format!("STT_ENGINE_INIT_FAILED: sherpa-onnx could not create a recognizer for \"{pack_id}\".")
    })
}
pub(crate) fn clear_cache() {
    if let Ok(mut map) = engines().lock() { map.clear(); }
}
pub(crate) fn get_engine(pack_id: &str) -> Result<Arc<OfflineRecognizer>, String> {
    let mut map = engines().lock().map_err(|_| "STT_LOCK_POISONED".to_string())?;
    if let Some(engine) = map.get(pack_id) {
        return Ok(Arc::clone(engine));
    }
    let engine = build_engine(pack_id)?;
    let arc = Arc::new(engine);
    map.insert(pack_id.to_string(), Arc::clone(&arc));
    Ok(arc)
}
pub fn stt_drop_engine(pack_id: &str) {
    if let Ok(mut map) = engines().lock() {
        map.remove(pack_id);
    }
}
fn resample_to_16k(input: &[f32], from_rate: u32) -> Vec<f32> {
    if from_rate == 0 || from_rate == STT_SAMPLE_RATE {
        return input.to_vec();
    }
    crate::services::tts_engine::resample_linear(input, from_rate as i32, STT_SAMPLE_RATE as i32)
}
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SttOutcome {
    pub text: String,
    pub engine: String,
    pub duration_ms: u64,
    pub audio_ms: u64,
    pub vad: VadMode,
    pub has_speech: bool,
}
pub fn resolve_pack_id(requested: Option<&str>) -> Result<&'static str, String> {
    if let Some(id) = requested.map(str::trim).filter(|s| !s.is_empty()) {
        let pack = stt_pack_def(id)
            .ok_or_else(|| format!("STT_PACK_UNKNOWN: \"{id}\" is not a known recognition model."))?;
        if stt_pack_status(pack).ready {
            return Ok(pack.id);
        }
        if let Some(fallback) = default_pack_id() {
            return Ok(fallback);
        }
        return Err(format!(
            "STT_WEIGHTS_MISSING: recognition model \"{}\" is not installed.",
            pack.id
        ));
    }
    default_pack_id().ok_or_else(|| {
        "STT_NO_ENGINE: no local speech-to-text model is installed. Download one in Settings → Speech recognition.".to_string()
    })
}
fn decode_speech(engine: &OfflineRecognizer, mut pcm: &[f32], whisper: bool) -> String {
    let rate = STT_SAMPLE_RATE as usize;
    let tail = vec![0.0f32; rate / 2];
    let mut parts = Vec::new();
    while !pcm.is_empty() {
        let split = if whisper && pcm.len() > rate * 12 {
            let center = (pcm.len() - rate * 3).min(rate * 11);
            let radius = rate / 2;
            let frame = rate / 20;
            let start = center - radius;
            pcm[start..center + radius]
                .chunks_exact(frame)
                .enumerate()
                .map(|(i, samples)| (i, samples.iter().map(|x| x * x).sum::<f32>()))
                .min_by(|a, b| a.1.total_cmp(&b.1))
                .map_or(center, |(i, _)| start + i * frame + frame / 2)
        } else {
            pcm.len()
        };
        let (chunk, rest) = pcm.split_at(split);
        pcm = rest;
        let stream = engine.create_stream();
        stream.accept_waveform(STT_SAMPLE_RATE as i32, chunk);
        stream.accept_waveform(STT_SAMPLE_RATE as i32, &tail);
        engine.decode(&stream);
        if let Some(result) = stream.get_result() {
            let text = result.text.trim();
            if !text.is_empty() {
                parts.push(text.to_owned());
            }
        }
    }
    parts.join(" ")
}

pub fn transcribe(
    samples: &[f32],
    from_rate: u32,
    requested_pack: Option<&str>,
) -> Result<SttOutcome, String> {
    if samples.is_empty() {
        return Err("STT_EMPTY_AUDIO: no samples to recognise.".to_string());
    }
    let pack_id = resolve_pack_id(requested_pack)?;
    let pack = stt_pack_def(pack_id).expect("resolve_pack_id only returns known ids");
    let engine = get_engine(pack_id)?;
    let resampled = resample_to_16k(samples, from_rate);
    let started = std::time::Instant::now();
    let max_amp = resampled.iter().fold(0.0f32, |acc, &x| acc.max(x.abs()));
    if max_amp < 0.003 {
        return Ok(SttOutcome {
            text: String::new(),
            engine: pack.id.to_string(),
            duration_ms: started.elapsed().as_millis() as u64,
            audio_ms: 0,
            vad: VadMode::Browser,
            has_speech: false,
        });
    }
    let pcm = resampled;
    let vad_mode = match silero_has_speech(&pcm) {
        Some(speech) => {
            if !speech {
                return Ok(SttOutcome {
                    text: String::new(),
                    engine: pack.id.to_string(),
                    duration_ms: started.elapsed().as_millis() as u64,
                    audio_ms: ((pcm.len() as u64) * 1000) / STT_SAMPLE_RATE as u64,
                    vad: VadMode::Silero,
                    has_speech: false,
                });
            }
            VadMode::Silero
        }
        None => VadMode::Browser,
    };
    let text = decode_speech(&engine, &pcm, pack.kind == "whisper");
    Ok(SttOutcome {
        text,
        engine: pack.id.to_string(),
        duration_ms: started.elapsed().as_millis() as u64,
        audio_ms: ((pcm.len() as u64) * 1000) / STT_SAMPLE_RATE as u64,
        vad: vad_mode,
        has_speech: true,
    })
}
pub fn build_vad() -> Result<VoiceActivityDetector, String> {
    create_detector(false)
}

#[tauri::command]
pub async fn voice_confirm_speech(request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("VAD_PCM_REQUIRED".into());
    };
    if data.len() < 8 || data.len() % 4 != 0 || data.len() > 384004 {
        return Err("VAD_PCM_LENGTH".into());
    }
    let rate = u32::from_le_bytes(data[..4].try_into().unwrap());
    if !(8000..=192000).contains(&rate) || data.len() / 4 - 1 > rate as usize / 2 {
        return Err("VAD_PCM_RATE".into());
    }
    let pcm: Vec<f32> = data[4..].chunks_exact(4)
        .map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    if !pcm.iter().all(|v| v.is_finite()) { return Err("VAD_PCM_INVALID".into()); }
    tokio::task::spawn_blocking(move || {
        static PROBE: Mutex<Option<VoiceActivityDetector>> = Mutex::new(None);
        let mut detector = PROBE.lock().map_err(|e| e.to_string())?;
        if !vad_path().is_file() {
            *detector = None;
            return Err("STT_VAD_MISSING".to_string());
        }
        if detector.is_none() { *detector = Some(create_detector(true)?); }
        let vad = detector.as_ref().unwrap();
        let mut samples = resample_to_16k(&pcm, rate);
        let peak = samples.iter().fold(0.0f32, |a, v| a.max(v.abs()));
        let gain = (0.6 / peak.max(0.001)).clamp(1.0, 12.0);
        for sample in &mut samples { *sample *= gain; }
        vad.clear();
        vad.reset();
        feed_vad(vad, &samples);
        let detected = vad.detected() || !vad.is_empty();
        vad.clear();
        vad.reset();
        Ok(detected)
    }).await.map_err(|e| e.to_string())?
}

fn create_detector(probe: bool) -> Result<VoiceActivityDetector, String> {
    let path = vad_path();
    if !path.is_file() {
        return Err(format!(
            "STT_VAD_MISSING: {} is not installed.",
            path.display()
        ));
    }
    let mut cfg = VadModelConfig {
        sample_rate: STT_SAMPLE_RATE as i32,
        num_threads: 2,
        silero_vad: SileroVadModelConfig {
            model: Some(path.to_string_lossy().into_owned()),
            window_size: VAD_WINDOW as i32,
            threshold: 0.4,
            min_speech_duration: 0.12,
            min_silence_duration: 0.35,
            ..Default::default()
        },
        ..Default::default()
    };
    if probe {
        cfg.silero_vad.threshold = 0.55;
        cfg.silero_vad.min_speech_duration = 0.064;
        cfg.silero_vad.min_silence_duration = 0.08;
    }
    VoiceActivityDetector::create(&cfg, 30.0).ok_or_else(|| {
        "STT_VAD_INIT_FAILED: sherpa-onnx could not create the Silero VAD.".to_string()
    })
}
