use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use crate::services::path_resolver::PathResolver;
pub struct TtsPackFile {
    pub name: &'static str,
    pub required: bool,
}
pub struct TtsPackDef {
    pub id: &'static str,
    pub kind: &'static str,
    pub label: &'static str,
    pub lang: &'static str,
    pub size_approx_mb: u64,
    pub license: &'static str,
    pub source: TtsPackSource,
    pub files: &'static [TtsPackFile],
}
pub enum TtsPackSource {
    SherpaTarball { url: &'static str },
    HfFiles { repo: &'static str },
}
#[path = "kokoro_ru.rs"]
pub mod kokoro_ru;
pub const TTS_PACKS: &[TtsPackDef] = &[
    TtsPackDef {
        id:"pocket-en", kind:"pocket", label:"Pocket TTS · Voice cloning (EN)", lang:"en",
        size_approx_mb: 99, license:"Kyutai Pocket TTS · CC BY 4.0 · ONNX by KevinAHM",
        source:TtsPackSource::SherpaTarball{ url:"https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2" },
        files:&[
            TtsPackFile {name:"lm_flow.int8.onnx",required:true},
            TtsPackFile {name:"lm_main.int8.onnx",required:true},
            TtsPackFile {name:"encoder.onnx",required:true},
            TtsPackFile {name:"decoder.int8.onnx",required:true},
            TtsPackFile {name:"text_conditioner.onnx",required:true},
            TtsPackFile {name:"vocab.json",required:true},
            TtsPackFile {name:"token_scores.json",required:true},
            TtsPackFile {name:"LICENSE",required:true},
            TtsPackFile {name:"README.md",required:true},
        ],
    },
    TtsPackDef {
        id: "supertonic-3",
        kind: "supertonic",
        label: "Supertonic-3 (multilingual, RU)",
        lang: "ru",
        size_approx_mb: 400,
        license: "OpenRAIL-M (weights) + MIT (code)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "duration_predictor.int8.onnx", required: true },
            TtsPackFile { name: "text_encoder.int8.onnx", required: true },
            TtsPackFile { name: "vector_estimator.int8.onnx", required: true },
            TtsPackFile { name: "vocoder.int8.onnx", required: true },
            TtsPackFile { name: "tts.json", required: true },
            TtsPackFile { name: "unicode_indexer.bin", required: true },
            TtsPackFile { name: "voice.bin", required: true },
        ],
    },
    TtsPackDef {
        id: "kokoro-ru",
        kind: "kokoro-ru",
        label: "Kokoro RU v2 · Sveta, Masha, Dima (Q8)",
        lang: "ru",
        size_approx_mb: if cfg!(windows) { 291 } else { 278 },
        license: "OpenRAIL · zaakirio/kokoro-ru · eSpeak NG (GPL-3.0)",
        source: TtsPackSource::HfFiles { repo: "zaakirio/kokoro-ru" },
        files: &[
            TtsPackFile { name: "kokoro-config.json", required: true },
            TtsPackFile { name: "voices/sveta.bin", required: true },
            TtsPackFile { name: "voices/masha.bin", required: true },
            TtsPackFile { name: "voices/dima.bin", required: true },
            TtsPackFile { name: "onnx/model_quantized.onnx", required: true },
            TtsPackFile { name: "onnx/model_dima_quantized.onnx", required: true },
        ],
    },
    TtsPackDef {
        id: "kokoro-ru-fp32",
        kind: "component",
        label: "Kokoro RU · FP32",
        lang: "ru",
        size_approx_mb: 652,
        license: "OpenRAIL · zaakirio/kokoro-ru",
        source: TtsPackSource::HfFiles { repo: "zaakirio/kokoro-ru" },
        files: &[
            TtsPackFile { name: "onnx/model.onnx", required: true },
            TtsPackFile { name: "onnx/model_dima.onnx", required: true },
        ],
    },
    TtsPackDef {
        id: "kokoro-en",
        kind: "kokoro",
        label: "Kokoro multi-lang v1.0 (EN+ZH, 53 voices)",
        lang: "en",
        size_approx_mb: 350,
        license: "Apache-2.0",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "model.onnx", required: true },
            TtsPackFile { name: "voices.bin", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
            TtsPackFile { name: "lexicon-us-en.txt", required: false },
            TtsPackFile { name: "lexicon-gb-en.txt", required: false },
            TtsPackFile { name: "lexicon-zh.txt", required: false },
            TtsPackFile { name: "lexicon.txt", required: false },
        ],
    },
    TtsPackDef {
        id: "piper-ru-irina",
        kind: "piper",
        label: "Piper RU — Irina (female)",
        lang: "ru",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ru_RU-irina-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "ru_RU-irina-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-ru-denis",
        kind: "piper",
        label: "Piper RU — Denis (male)",
        lang: "ru",
        size_approx_mb: 65,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ru_RU-denis-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "ru_RU-denis-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-ru-dmitri",
        kind: "piper",
        label: "Piper RU — Dmitri (male)",
        lang: "ru",
        size_approx_mb: 65,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ru_RU-dmitri-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "ru_RU-dmitri-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-ru-ruslan",
        kind: "piper",
        label: "Piper RU — Ruslan (male)",
        lang: "ru",
        size_approx_mb: 65,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ru_RU-ruslan-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "ru_RU-ruslan-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-lessac",
        kind: "piper",
        label: "Piper EN — Lessac (male, US narrator)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-lessac-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-lessac-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-amy",
        kind: "piper",
        label: "Piper EN — Amy (female, US)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-amy-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-amy-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-ryan",
        kind: "piper",
        label: "Piper EN — Ryan (male, US)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-ryan-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-ryan-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-kristin",
        kind: "piper",
        label: "Piper EN — Kristin (female, US)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-kristin-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-kristin-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-bryce",
        kind: "piper",
        label: "Piper EN — Bryce (male, US)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-bryce-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-bryce-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-hfc_female",
        kind: "piper",
        label: "Piper EN — HFC Female (female, US)",
        lang: "en",
        size_approx_mb: 63,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-hfc_female-medium.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-hfc_female-medium.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
    TtsPackDef {
        id: "piper-en-glados",
        kind: "piper",
        label: "Piper EN — GLaDOS (robot, fun)",
        lang: "en",
        size_approx_mb: 67,
        license: "see voice MODEL_CARD (verify before commercial use)",
        source: TtsPackSource::SherpaTarball {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-glados.tar.bz2",
        },
        files: &[
            TtsPackFile { name: "en_US-glados.onnx", required: true },
            TtsPackFile { name: "tokens.txt", required: true },
        ],
    },
];
pub fn kokoro_voice_sid(voice: &str) -> Option<i32> {
    match voice.trim() {
        "af_alloy" => Some(0),
        "af_aoede" => Some(1),
        "af_bella" => Some(2),
        "af_heart" => Some(3),
        "af_jessica" => Some(4),
        "af_kore" => Some(5),
        "af_nicole" => Some(6),
        "af_nova" => Some(7),
        "af_river" => Some(8),
        "af_sarah" => Some(9),
        "af_sky" => Some(10),
        "am_adam" => Some(11),
        "am_echo" => Some(12),
        "am_eric" => Some(13),
        "am_fenrir" => Some(14),
        "am_liam" => Some(15),
        "am_michael" => Some(16),
        "am_onyx" => Some(17),
        "am_puck" => Some(18),
        "am_santa" => Some(19),
        "bf_alice" => Some(20),
        "bf_emma" => Some(21),
        "bf_isabella" => Some(22),
        "bf_lily" => Some(23),
        "bm_daniel" => Some(24),
        "bm_fable" => Some(25),
        "bm_george" => Some(26),
        "bm_lewis" => Some(27),
        "ef_dora" => Some(28),
        "em_alex" => Some(29),
        "ff_siwis" => Some(30),
        "hf_alpha" => Some(31),
        "hf_beta" => Some(32),
        "hm_omega" => Some(33),
        "hm_psi" => Some(34),
        "if_sara" => Some(35),
        "im_nicola" => Some(36),
        "jf_alpha" => Some(37),
        "jf_gongitsune" => Some(38),
        "jf_nezumi" => Some(39),
        "jf_tebukuro" => Some(40),
        "jm_kumo" => Some(41),
        "pf_dora" => Some(42),
        "pm_alex" => Some(43),
        "pm_santa" => Some(44),
        "zf_xiaobei" => Some(45),
        "zf_xiaoni" => Some(46),
        "zf_xiaoxiao" => Some(47),
        "zf_xiaoyi" => Some(48),
        "zm_yunjian" => Some(49),
        "zm_yunxi" => Some(50),
        "zm_yunxia" => Some(51),
        "zm_yunyang" => Some(52),
        "af" => Some(3),
        _ => None,
    }
}
pub const KOKORO_UI_VOICES: &[&str] = &[
    "af_heart", "af_bella", "af_nicole", "af_aoede", "af_kore", "af_sarah",
    "af_nova", "am_fenrir", "am_michael", "am_puck", "bf_emma", "bf_isabella",
    "bm_fable", "bm_george", "jf_alpha", "jf_gongitsune", "jm_kumo",
    "zf_xiaobei", "zf_xiaoni", "zm_yunjian", "zm_yunxi",
];
pub fn kokoro_pack_stale() -> bool {
    let dir = pack_dir("kokoro-en");
    let p = dir.join("voices.bin");
    match std::fs::metadata(&p) {
        Ok(m) => {
            m.is_file() && m.len() > 0 && m.len() < 15_000_000
        }
        Err(_) => false,
    }
}
pub fn find_pack(pack_id: &str) -> Option<&'static TtsPackDef> {
    TTS_PACKS.iter().find(|p| p.id == pack_id)
}
pub fn piper_pack_for_voice(voice: &str) -> Option<(&'static str, &'static str)> {
    match voice {
        "irina" => Some(("piper-ru-irina", "ru")),
        "denis" => Some(("piper-ru-denis", "ru")),
        "dmitri" => Some(("piper-ru-dmitri", "ru")),
        "ruslan" => Some(("piper-ru-ruslan", "ru")),
        "lessac" => Some(("piper-en-lessac", "en")),
        "amy" => Some(("piper-en-amy", "en")),
        "ryan" => Some(("piper-en-ryan", "en")),
        "kristin" => Some(("piper-en-kristin", "en")),
        "bryce" => Some(("piper-en-bryce", "en")),
        "hfc_female" => Some(("piper-en-hfc_female", "en")),
        "glados" => Some(("piper-en-glados", "en")),
        _ => None,
    }
}
pub const PIPER_VOICES: &[&str] = &[
    "irina", "denis", "dmitri", "ruslan",
    "lessac", "amy", "ryan", "kristin", "bryce", "hfc_female", "glados",
];
pub fn pack_dir(pack_id: &str) -> PathBuf {
    PathResolver::resolve_write(&format!("app/models/tts/{}", pack_id))
}
pub fn pack_status(pack_id: &str) -> Option<(usize, usize, u64)> {
    let def = find_pack(pack_id)?;
    let dir = pack_dir(pack_id);
    let mut have = 0usize;
    let mut bytes = 0u64;
    for f in def.files.iter().filter(|f| f.required) {
        let p = dir.join(f.name);
        if let Ok(m) = std::fs::metadata(&p) {
            if m.is_file() && m.len() > 0 && (!matches!(pack_id,"kokoro-ru"|"kokoro-ru-fp32") || kokoro_ru::valid(&p, f.name)) {
                have += 1;
                bytes += m.len();
            }
        }
    }
    let total = def.files.iter().filter(|f| f.required).count();
    Some((have, total, bytes))
}
pub fn pack_ready(pack_id: &str) -> bool {
    if pack_id == "kokoro-en" && kokoro_pack_stale() { return false; }
    if pack_id == "kokoro-ru" && kokoro_ru::executable().is_none() { return false; }
    matches!(pack_status(pack_id), Some((have, total, _)) if total > 0 && have >= total)
}
pub const TTS_CHUNK_LIMIT: usize = 450;
pub const TTS_MAX_CHUNKS: usize = 20;
pub const TTS_CHUNK_PAUSE_MS: u64 = 150;
#[derive(Clone, Copy)]
pub struct ChunkOpts {
    pub limit: usize,
    pub pause_ms: u64,
    pub max_chunks: usize,
}
pub fn chunk_opts_from_extra(extra: &serde_json::Value) -> ChunkOpts {
    let num = |key: &str| extra.get(key).and_then(|v| v.as_u64());
    let flt = |key: &str| extra.get(key).and_then(|v| v.as_f64());
    let limit = num("chunk_limit")
        .or_else(|| flt("chunk_limit").map(|v| v as u64))
        .unwrap_or(TTS_CHUNK_LIMIT as u64)
        .clamp(100, 2000) as usize;
    let pause_ms = num("chunk_pause_ms")
        .or_else(|| flt("chunk_pause_ms").map(|v| v as u64))
        .unwrap_or(TTS_CHUNK_PAUSE_MS)
        .min(2000);
    let max_chunks = num("max_chunks")
        .or_else(|| flt("max_chunks").map(|v| v as u64))
        .unwrap_or(TTS_MAX_CHUNKS as u64)
        .clamp(1, 60) as usize;
    ChunkOpts { limit, pause_ms, max_chunks }
}
pub fn plan_chunks(text: &str, chunk: &ChunkOpts) -> Result<Vec<String>, String> {
    let chunks = split_tts_chunks(text, chunk.limit);
    if chunks.is_empty() {
        return Err("TTS_EMPTY_TEXT".to_string());
    }
    if chunks.len() > chunk.max_chunks {
        return Err(format!(
            "TTS_TOO_LONG: {} chunks of ~{} chars exceed the limit of {} chunks. Shorten the message or raise the chunk limit.",
            chunks.len(),
            chunk.limit,
            chunk.max_chunks
        ));
    }
    Ok(chunks)
}
pub fn concat_samples(chunks: Vec<(Vec<f32>, i32)>, pause_ms: u64) -> Option<(Vec<f32>, i32)> {
    let mut out: Vec<f32> = Vec::new();
    let mut rate: i32 = 0;
    let mut any = false;
    for (samples, r) in chunks {
        if samples.is_empty() {
            continue;
        }
        any = true;
        if rate == 0 {
            rate = r;
            out.extend_from_slice(&samples);
        } else if r == rate {
            out.extend_from_slice(&samples);
        } else {
            out.extend(resample_linear(&samples, r, rate));
        }
        let pause = (rate as usize * pause_ms as usize / 1000).min(7200);
        out.extend(std::iter::repeat(0.0).take(pause));
    }
    if !any || rate == 0 {
        return None;
    }
    Some((out, rate))
}
pub fn split_tts_chunks(text: &str, limit: usize) -> Vec<String> {
    let mut chunks: Vec<String> = Vec::new();
    let mut current = String::new();
    let mut sentence = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        sentence.push(c);
        let boundary = matches!(c, '.' | '!' | '?' | '…' | '\n')
            || (c == ';' || c == ':');
        if boundary {
            while let Some(&n) = chars.peek() {
                if matches!(n, '"' | '\'' | '»' | '”' | ')' | ']' | '—' | '–' | ' ') {
                    sentence.push(n);
                    chars.next();
                } else {
                    break;
                }
            }
            let s = sentence.trim().to_string();
            if !s.is_empty() {
                if current.chars().count() + 1 + s.chars().count() > limit && !current.is_empty() {
                    chunks.push(current.trim().to_string());
                    current = String::new();
                }
                if !current.is_empty() {
                    current.push(' ');
                }
                current.push_str(&s);
            }
            sentence = String::new();
        }
    }
    let tail = sentence.trim();
    if !tail.is_empty() {
        if current.chars().count() + 1 + tail.chars().count() > limit && !current.is_empty() {
            chunks.push(current.trim().to_string());
            current = String::new();
        }
        if !current.is_empty() {
            current.push(' ');
        }
        current.push_str(tail);
    }
    let mut out = Vec::new();
    for ch in chunks {
        out.extend(hard_split(&ch, limit));
    }
    if !current.trim().is_empty() {
        out.extend(hard_split(current.trim(), limit));
    }
    out.into_iter().filter(|s| !s.is_empty()).collect()
}
fn hard_split(s: &str, limit: usize) -> Vec<String> {
    let chars: Vec<char> = s.chars().collect();
    if chars.len() <= limit {
        return vec![s.to_string()];
    }
    chars
        .chunks(limit)
        .map(|c| c.iter().collect::<String>().trim().to_string())
        .filter(|c| !c.is_empty())
        .collect()
}
fn engines(
) -> &'static Mutex<HashMap<String, std::sync::Arc<Mutex<sherpa_onnx::OfflineTts>>>> {
    static ENGINES: OnceLock<Mutex<HashMap<String, std::sync::Arc<Mutex<sherpa_onnx::OfflineTts>>>>> =
        OnceLock::new();
    ENGINES.get_or_init(|| Mutex::new(HashMap::new()))
}
fn s(p: &Path) -> String {
    p.to_string_lossy().replace('\\', "/")
}
pub fn locate_espeak_data() -> Option<PathBuf> {
    let mut candidates = vec![
        PathResolver::resolve("app/models/tts/espeak-ng-data"),
    ];
    #[cfg(target_os = "windows")]
    {
        candidates.push(PathBuf::from(r"C:\Program Files\eSpeak NG\espeak-ng-data"));
        candidates.push(PathBuf::from(r"C:\Program Files (x86)\eSpeak NG\espeak-ng-data"));
    }
    #[cfg(target_os = "linux")]
    {
        candidates.push(PathBuf::from("/usr/share/espeak-ng-data"));
        candidates.push(PathBuf::from("/usr/share/espeak-ng"));
    }
    #[cfg(target_os = "macos")]
    {
        candidates.push(PathBuf::from("/opt/homebrew/share/espeak-ng-data"));
        candidates.push(PathBuf::from("/usr/local/share/espeak-ng-data"));
    }
    candidates.into_iter().find(|p| p.join("en_dict").is_file() || p.join("ru_dict").is_file() || p.is_dir() && p.join("phontab").is_file())
}
fn build_engine(pack_id: &str) -> Result<sherpa_onnx::OfflineTts, String> {
    if !crate::services::native_runtime::sherpa_runtime_available() {
        return Err(
            "TTS_NATIVE_MISSING: the sherpa-onnx runtime libraries were not found next to the app \
             (app/utils/sherpa-onnx-<os>-<arch>-shared). Repair or reinstall the app."
                .to_string(),
        );
    }
    let def = find_pack(pack_id)
        .ok_or_else(|| format!("TTS_PACK_UNKNOWN: no local pack \"{}\".", pack_id))?;
    if !pack_ready(pack_id) {
        return Err(format!(
            "TTS_WEIGHTS_MISSING: pack \"{}\" is not downloaded (Models tab).",
            pack_id
        ));
    }
    let dir = pack_dir(pack_id);
    let f = |name: &str| s(&dir.join(name));
    let mut cfg = sherpa_onnx::OfflineTtsConfig::default();
    let (provider, threads) = crate::services::voice::device::select("tts");
    cfg.model.provider = Some(provider.clone());
    cfg.model.num_threads = threads;
    match def.kind {
        "pocket" => {
            cfg.model.pocket = sherpa_onnx::OfflineTtsPocketModelConfig {
                lm_flow:Some(f("lm_flow.int8.onnx")),lm_main:Some(f("lm_main.int8.onnx")),
                encoder:Some(f("encoder.onnx")),decoder:Some(f("decoder.int8.onnx")),
                text_conditioner:Some(f("text_conditioner.onnx")),vocab_json:Some(f("vocab.json")),
                token_scores_json:Some(f("token_scores.json")),..Default::default()
            };
        }
        "supertonic" => {
            cfg.model.supertonic = sherpa_onnx::OfflineTtsSupertonicModelConfig {
                duration_predictor: Some(f("duration_predictor.int8.onnx")),
                text_encoder: Some(f("text_encoder.int8.onnx")),
                vector_estimator: Some(f("vector_estimator.int8.onnx")),
                vocoder: Some(f("vocoder.int8.onnx")),
                tts_json: Some(f("tts.json")),
                unicode_indexer: Some(f("unicode_indexer.bin")),
                voice_style: Some(f("voice.bin")),
            };
        }
        "kokoro" => {
            if kokoro_pack_stale() {
                return Err("TTS_PACK_STALE: kokoro-en holds the legacy English-only bundle (voices.bin ~5 MB). Delete it in the Models tab and re-download (~350 MB, 53 voices).".to_string());
            }
            let mut lexicons: Vec<String> = Vec::new();
            for name in ["lexicon-us-en.txt", "lexicon-gb-en.txt", "lexicon-zh.txt", "lexicon.txt"] {
                let p = dir.join(name);
                if p.is_file() {
                    lexicons.push(s(&p));
                }
            }
            let data_dir = locate_espeak_data().map(|p| s(&p));
            if data_dir.is_none() {
                return Err("TTS_ESPEAK_MISSING: Kokoro requires espeak-ng-data. Download it from Voice → Piper.".to_string());
            }
            cfg.model.kokoro = sherpa_onnx::OfflineTtsKokoroModelConfig {
                model: Some(f("model.onnx")),
                voices: Some(f("voices.bin")),
                tokens: Some(f("tokens.txt")),
                data_dir,
                lexicon: if lexicons.is_empty() { None } else { Some(lexicons.join(",")) },
                length_scale: 1.0,
                ..Default::default()
            };
        }
        "piper" => {
            let onnx = std::fs::read_dir(&dir)
                .map_err(|e| format!("TTS_PACK_UNREADABLE: {} ({})", pack_id, e))?
                .flatten()
                .map(|e| e.path())
                .find(|p| p.extension().and_then(|x| x.to_str()).map(|x| x.eq_ignore_ascii_case("onnx")).unwrap_or(false))
                .ok_or_else(|| format!("TTS_PACK_BROKEN: no .onnx in pack \"{}\".", pack_id))?;
            let espeak = locate_espeak_data().ok_or_else(|| {
                "TTS_ESPEAK_MISSING: Piper needs espeak-ng phonemization data (GPL, not bundled). Press 'Download espeak-ng-data' in the Voice dialog (Piper tab), or install eSpeak NG / drop espeak-ng-data into app/models/tts/ manually.".to_string()
            })?;
            cfg.model.vits = sherpa_onnx::OfflineTtsVitsModelConfig {
                model: Some(s(&onnx)),
                tokens: Some(f("tokens.txt")),
                data_dir: Some(s(&espeak)),
                ..Default::default()
            };
        }
        other => return Err(format!("TTS_KIND_UNKNOWN: local kind \"{}\".", other)),
    }
    sherpa_onnx::OfflineTts::create(&cfg).or_else(|| {
        if provider == "cpu" {return None;}
        crate::services::AppLogger::warn("tts", "Provider failed to initialise, retrying on CPU");
        cfg.model.provider = Some("cpu".into());
        sherpa_onnx::OfflineTts::create(&cfg)
    })
        .ok_or_else(|| format!("TTS_ENGINE_INIT_FAILED: sherpa refused pack \"{}\".", pack_id))
}
pub(crate) fn clear_cache() {
    if let Ok(mut map) = engines().lock() { map.clear(); }
}
pub(crate) fn get_engine(pack_id: &str) -> Result<std::sync::Arc<Mutex<sherpa_onnx::OfflineTts>>, String> {
    let mut map = engines().lock().map_err(|e| format!("TTS_LOCK_POISONED: {}", e))?;
    if let Some(handle) = map.get(pack_id) {
        return Ok(handle.clone());
    }
    let eng = build_engine(pack_id)?;
    crate::services::AppLogger::info("tts", &format!("Local TTS engine ready ({}).", pack_id));
    let handle = std::sync::Arc::new(Mutex::new(eng));
    map.insert(pack_id.to_string(), handle.clone());
    Ok(handle)
}
pub fn drop_engine(pack_id: &str) {
    if matches!(pack_id,"kokoro-ru"|"kokoro-ru-fp32") { kokoro_ru::clear(); }
    if let Ok(mut map) = engines().lock() {
        map.remove(pack_id);
    }
}
pub struct LocalSynthOpts {
    pub sid: i32,
    pub speed: f32,
    pub lang: String,
    pub reference: Option<String>,
    pub output: Option<String>,
}
pub fn synthesize_local(
    pack_id: &str,
    text: &str,
    opts: &LocalSynthOpts,
    chunk: &ChunkOpts,
    cancel_token: u64,
) -> Result<(Vec<f32>, i32), String> {
    if pack_id == "kokoro-ru" {
        return kokoro_ru::synthesize(text, opts.sid, chunk, cancel_token);
    }
    let handle = get_engine(pack_id)?;
    let eng = handle.lock().map_err(|e| format!("TTS_LOCK_POISONED: {}", e))?;
    crate::services::tts_cancel::set_thread_token(cancel_token);
    let def = find_pack(pack_id).ok_or("TTS_PACK_UNKNOWN")?;
    let mut parts: Vec<(Vec<f32>, i32)> = Vec::new();
    for chunk_text in plan_chunks(text, chunk)? {
        if crate::services::tts_cancel::is_cancelled(cancel_token) {
            return Err("TTS_CANCELLED".to_string());
        }
        let mut gen = sherpa_onnx::GenerationConfig::default();
        gen.speed = opts.speed.clamp(0.5, 2.0);
        if def.kind=="pocket" {
            let path=crate::services::voice::profile_path(opts.reference.as_deref().unwrap_or(""))?;
            let reference=sherpa_onnx::Wave::read(&s(&path)).ok_or("VOICE_REFERENCE_MISSING")?;
            gen.reference_audio=Some(reference.samples().to_vec());
            gen.reference_sample_rate=reference.sample_rate();
        }
        match def.kind {
            "supertonic" => {
                gen.sid = opts.sid.clamp(0, 9);
                let mut extra = HashMap::new();
                let lang = if opts.lang.trim().is_empty() { "ru" } else { opts.lang.trim() };
                extra.insert("lang".to_string(), serde_json::Value::String(lang.to_string()));
                gen.extra = Some(extra);
                gen.num_steps = 8;
            }
            "kokoro" => {
                gen.sid = opts.sid;
            }
            _ => {
                gen.sid = 0;
            }
        }
        let started = std::time::Instant::now();
        let mut count=0usize;
        let output = opts.output.as_deref().map(crate::services::voice::playback::current).transpose()?;
        let rate=eng.sample_rate();
        let audio = eng
            .generate_with_config(
                &chunk_text,
                &gen,
                Some(move |samples: &[f32], _progress: f32| {
                    count+=1;
                    if count==1 {
                        crate::services::AppLogger::info("tts",&format!("First callback {} ms, {} samples",started.elapsed().as_millis(),samples.len()));
                    }
                    !crate::services::tts_cancel::is_cancelled(cancel_token)
                        && output.as_ref().map_or(true,|s|s.publish(samples,rate))
                }),
            )
            .ok_or_else(|| format!("TTS_SYNTH_FAILED: sherpa returned no audio for pack \"{}\".", pack_id))?;
        let r = audio.sample_rate();
        let samples = audio.samples();
        if samples.is_empty() {
            continue;
        }
        parts.push((samples.to_vec(), r));
    }
    concat_samples(parts, chunk.pause_ms)
        .ok_or_else(|| "TTS_EMPTY: synthesis produced no audio.".to_string())
}
pub fn resample_linear(input: &[f32], from_rate: i32, to_rate: i32) -> Vec<f32> {
    if from_rate <= 0 || to_rate <= 0 || from_rate == to_rate || input.is_empty() {
        return input.to_vec();
    }
    let ratio = from_rate as f64 / to_rate as f64;
    let out_len = ((input.len() as f64 / ratio).round() as usize).max(1);
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let pos = i as f64 * ratio;
        let i0 = pos.floor() as usize;
        let frac = (pos - i0 as f64) as f32;
        let a = *input.get(i0).unwrap_or(&0.0);
        let b = *input.get(i0 + 1).unwrap_or(&a);
        out.push(a + (b - a) * frac);
    }
    out
}
