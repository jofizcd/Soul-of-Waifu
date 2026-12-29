use super::{pack_dir, ChunkOpts};
use ort::{session::Session, value::Tensor};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Mutex, OnceLock},
};

fn dir() -> PathBuf {
    pack_dir("kokoro-ru")
}
pub fn valid(file: &Path, name: &str) -> bool {
    let expected = match name {
        "onnx/model.onnx" => "2B784920660089011888FE88F2F48339C01334AD627C91CC0F88D947BC64FCF3",
        "onnx/model_dima.onnx" => "326BC6D2764263C11A8F5CBCFDCF0A072E441BD0D2DCB4875FA3C25724B201C6",
        "kokoro-config.json" => "5ABB01E2403B072BF03D04FDE160443E209D7A0DAD49A423BE15196B9B43C17F",
        "voices/sveta.bin" => "10DF737D434A84A04E9DE193FF5E9BE8A4BBE4944706A236BB64DAB317620508",
        "voices/masha.bin" => "627C261C34391D16F3B7B21A3AAD73E289D97623A4EB5F125A8B7E7FE214B97A",
        "voices/dima.bin" => "E774E8859604164AA27C393FA4393C3A4FF2162D37911A39574551EDBC801DCB",
        "onnx/model_quantized.onnx" => {
            "03AB70FBD197EA249CCA965CDDA0CF76575C2CEE45A30F673E67F42C830C69DE"
        }
        "onnx/model_dima_quantized.onnx" => {
            "E5BC91F0B15FA85886A82A4FB87E2345FC3DE3E6025820A059DDE215EB154071"
        }
        "espeak-ng.msi" => "7F673C709EA5DD579D3B5EBB98688CC575328A6AB7438D2BC405B88CEDAEAFB9",
        "espeak-ng.exe" => "3080EC3822C1B266EF557C710BC79A97D20A7AB133A34BAC308B81AB0AFC733E",
        "libespeak-ng.dll" => "E737572DF0A35A32B7BD444537C661C1C916B13B0B91351030C7F1D531307BEB",
        _ => return false,
    };
    let Ok(mut f) = std::fs::File::open(file) else {
        return false;
    };
    let Ok(meta) = f.metadata() else { return false };
    let Ok(time) = meta.modified() else {
        return false;
    };
    static VERIFIED: OnceLock<Mutex<HashMap<PathBuf, (&'static str, u64, std::time::SystemTime)>>> =
        OnceLock::new();
    let mut cache = VERIFIED
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let key = (expected, meta.len(), time);
    if cache.get(file) == Some(&key) {
        return true;
    }
    let mut sha = Sha256::new();
    let mut buf = vec![0u8; 65536];
    loop {
        match f.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => sha.update(&buf[..n]),
            Err(_) => return false,
        }
    }
    if format!("{:X}", sha.finalize()) != expected {
        return false;
    }
    cache.insert(file.to_owned(), key);
    true
}
#[cfg(windows)]
pub fn executable() -> Option<PathBuf> {
    let root = dir().join("portable/eSpeak NG");
    let exe = root.join("espeak-ng.exe");
    (valid(&exe, "espeak-ng.exe")
        && valid(&root.join("libespeak-ng.dll"), "libespeak-ng.dll")
        && ["ru_dict", "phontab", "phondata", "phonindex", "lang/zle/ru"]
            .iter()
            .all(|f| root.join("espeak-ng-data").join(f).is_file()))
    .then_some(exe)
}
#[cfg(not(windows))]
pub fn executable() -> Option<PathBuf> {
    [
        "/usr/bin/espeak-ng",
        "/usr/local/bin/espeak-ng",
        "/opt/homebrew/bin/espeak-ng",
        "/run/current-system/sw/bin/espeak-ng",
    ]
    .iter()
    .map(PathBuf::from)
    .find(|p| p.is_file())
}
#[cfg(windows)]
pub fn extract() -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let root = PathBuf::from(dir().to_string_lossy().replace('/', "\\"));
    let installer = root.join("espeak-ng.msi");
    if !valid(&installer, "espeak-ng.msi") {
        return Err("TTS_INVALID: espeak-ng.msi".into());
    }
    let result = Command::new(
        PathBuf::from(std::env::var_os("SystemRoot").ok_or("SystemRoot missing")?)
            .join("System32/msiexec.exe"),
    )
    .creation_flags(0x08000000)
    .arg("/a")
    .arg(installer)
    .arg("/qn")
    .arg("/norestart")
    .raw_arg(format!("TARGETDIR=\"{}\"", root.join("portable").display()))
    .status()
    .map_err(|e| e.to_string())?;
    if !result.success() || executable().is_none() {
        return Err(format!("TTS_ESPEAK_EXTRACT: {result}"));
    }
    Ok(())
}
fn normalize(word: &str) -> String {
    let mut chars: Vec<char> = word
        .replace("tʃʲ", "ʧ")
        .replace("tʃ", "ʧ")
        .replace("ts", "ʦ")
        .replace("dʒ", "ʤ")
        .replace("dz", "ʣ")
        .replace("u\"", "u")
        .replace('ɭ', "l")
        .replace('ɵ', "o")
        .replace(['ʑ', 'ʐ'], "ʒ")
        .replace("ɕː", "ɕ")
        .replace('ɕ', "ɕː")
        .chars()
        .collect();
    let mut primary = false;
    chars.retain(|c| {
        primary |= *c == 'ˈ';
        !primary || *c != 'ˌ'
    });
    let mut accent = false;
    let mut vowels = vec![];
    for (i, c) in chars.iter().enumerate() {
        if "ˈˌ".contains(*c) {
            accent = true
        }
        if "aeiouyɑɐʌəɪɨɛʊ".contains(*c) {
            vowels.push((i, accent));
            accent = false
        }
    }
    for (n, &(i, stress)) in vowels.iter().enumerate() {
        if !stress && "aɑoʌə".contains(chars[i]) {
            chars[i] = if i > 0 && "ʲj".contains(chars[i - 1]) {
                'ɪ'
            } else if i == 0 || vowels.get(n + 1).is_some_and(|x| x.1) {
                'ɐ'
            } else {
                'ə'
            };
        }
    }
    chars.into_iter().collect()
}
fn ipa(text: &str) -> Result<String, String> {
    let exe = executable().ok_or("TTS_ESPEAK_MISSING: espeak-ng")?;
    let mut cmd = Command::new(&exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000)
            .current_dir(exe.parent().ok_or("TTS_ESPEAK_MISSING")?)
            .env("ESPEAK_DATA_PATH", "./espeak-ng-data");
    }
    let mut lines = String::new();
    let mut marks = vec![];
    for part in text.split_inclusive(['.', ',', '?', '!', ':', ';', '…', '—', '\n']) {
        let body = part.trim_matches(|c: char| !c.is_alphanumeric());
        let mark = part.chars().last().filter(|c| ".,?!:;…—".contains(*c));
        if !body.is_empty() {
            lines.push_str(body);
            lines.push('\n');
            marks.push(mark)
        }
    }
    if marks.is_empty() {
        return Ok(String::new());
    }
    let mut child = cmd
        .args(["-q", "-b", "1", "-v", "ru", "--ipa"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let mut stdin = child.stdin.take().ok_or("TTS_ESPEAK_STDIN")?;
    let writer = std::thread::spawn(move || stdin.write_all(lines.as_bytes()));
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    writer
        .join()
        .map_err(|_| "TTS_ESPEAK_STDIN")?
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("TTS_ESPEAK_FAILED".into());
    }
    let mut result = String::new();
    for (i, line) in String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter(|v| !v.trim().is_empty())
        .enumerate()
    {
        if i > 0 {
            result.push(' ')
        }
        result.push_str(
            &line
                .replace("(en)", "")
                .replace("(ru)", "")
                .split_whitespace()
                .map(normalize)
                .collect::<Vec<_>>()
                .join(" "),
        );
        if let Some(Some(mark)) = marks.get(i) {
            result.push(*mark)
        }
    }
    Ok(result)
}
struct Loaded {
    active: String,
    name: &'static str,
    requested: String,
    threads: i32,
    session: Session,
    phonemes: std::collections::VecDeque<(String,String)>,
}

static MODEL: Mutex<Option<Loaded>> = Mutex::new(None);

pub fn loaded_provider() -> Option<String> {
    MODEL.try_lock().ok()?.as_ref().map(|m| m.active.clone())
}
pub fn clear() {
    if let Ok(mut model) = MODEL.lock() {
        *model = None
    }
}
pub fn synthesize(
    text: &str,
    sid: i32,
    chunk: &ChunkOpts,
    token: u64,
) -> Result<(Vec<f32>, i32), String> {
    let (voice, model) = match sid {
        0 => ("sveta", "onnx/model_quantized.onnx"),
        1 => ("masha", "onnx/model_quantized.onnx"),
        2 => ("dima", "onnx/model_dima_quantized.onnx"),
        _ => return Err("TTS_VOICE_UNKNOWN".into()),
    };
    if !super::pack_ready("kokoro-ru") {
        return Err("TTS_WEIGHTS_MISSING: kokoro-ru".into());
    }
    if crate::services::tts_cancel::is_cancelled(token) {
        return Err("TTS_CANCELLED".into());
    }
    let dir = dir();
    let config: serde_json::Value = serde_json::from_slice(
        &std::fs::read(dir.join("kokoro-config.json")).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    let vocab: HashMap<char, i64> =
        serde_json::from_value(config["vocab"].clone()).map_err(|e| e.to_string())?;
    let styles =
        std::fs::read(dir.join(format!("voices/{voice}.bin"))).map_err(|e| e.to_string())?;
    let mut parts = vec![];
    let chunks = super::plan_chunks(text, chunk)?;
    let mut lock=load_model(model)?;
    let loaded = lock.as_mut().ok_or("TTS_MODEL")?;
    let session = &mut loaded.session;
    for chunk_text in chunks {
        if crate::services::tts_cancel::is_cancelled(token) {
            return Err("TTS_CANCELLED".into());
        }
        let phonemes = if let Some((_, value)) = loaded.phonemes.iter().find(|(key,_)|key == &chunk_text) {
            value.clone()
        } else {
            let value = ipa(&chunk_text)?;
            if chunk_text.len() <= 128 {
                if loaded.phonemes.len() >= 32 { loaded.phonemes.pop_front(); }
                loaded.phonemes.push_back((chunk_text,value.clone()));
            }
            value
        };
        let mut rest = phonemes.trim();
        while !rest.is_empty() {
            if parts.len() >= chunk.max_chunks {
                return Err("TTS_TOO_LONG: kokoro-ru".into());
            }
            if crate::services::tts_cancel::is_cancelled(token) {
                return Err("TTS_CANCELLED".into());
            }
            let split = rest
                .char_indices()
                .nth(510)
                .map(|(i, _)| rest[..i].rfind(' ').unwrap_or(i))
                .unwrap_or(rest.len());
            let line = &rest[..split];
            rest = rest[split..].trim_start();
            let mut ids = vec![0i64];
            ids.extend(line.chars().filter_map(|c| vocab.get(&c).copied()));
            if ids.len() == 1 {
                continue;
            }
            let offset = (ids.len() - 2) * 1024;
            let style = styles
                .get(offset..offset + 1024)
                .ok_or("TTS_STYLE")?
                .chunks_exact(4)
                .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
                .collect::<Vec<_>>();
            ids.push(0);
            let input =
                Tensor::from_array(([1usize, ids.len()], ids)).map_err(|e| e.to_string())?;
            let style = Tensor::from_array(([1usize, 256], style)).map_err(|e| e.to_string())?;
            let speed = Tensor::from_array(([1usize], vec![1f32])).map_err(|e| e.to_string())?;
            let out = session
                .run(ort::inputs!["input_ids"=>input,"style"=>style,"speed"=>speed])
                .map_err(|e| e.to_string())?;
            let (_, samples) = out[0]
                .try_extract_tensor::<f32>()
                .map_err(|e| e.to_string())?;
            if samples.is_empty() || samples.iter().any(|x| !x.is_finite()) {
                return Err("TTS_SYNTH_FAILED: kokoro-ru".into());
            }
            parts.push((samples.to_vec(), 24000));
        }
    }
    super::concat_samples(parts, chunk.pause_ms).ok_or("TTS_EMPTY_TEXT".into())
}

fn open_session(path: &Path, provider: &str, threads: i32) -> Result<Session, String> {
    let mut builder = Session::builder()
        .map_err(|e| e.to_string())?
        .with_intra_threads(threads as usize)
        .map_err(|e| e.to_string())?;
    let ep = match provider {
        "cuda" => Some(ort::ep::CUDA::default()
            .with_conv_algorithm_search(ort::ep::cuda::ConvAlgorithmSearch::Heuristic)
            .with_conv_max_workspace(false)
            .build()),
        "directml" => {
            builder = builder.with_memory_pattern(false).map_err(|e| e.to_string())?;
            Some(ort::ep::DirectML::default().build())
        }
        "coreml" => Some(ort::ep::CoreML::default().build()),
        _ => None,
    };
    if let Some(ep) = ep {
        builder = builder.with_execution_providers([ep.error_on_failure()]).map_err(|e| e.to_string())?;
    }
    builder.commit_from_file(path).map_err(|e| e.to_string())
}

fn load_model(model: &'static str) -> Result<std::sync::MutexGuard<'static, Option<Loaded>>, String> {
    crate::services::voice::device::runtime()?;
    let (requested, threads) = crate::services::voice::device::select("tts");
    let full = if model.contains("dima") { "onnx/model_dima.onnx" } else { "onnx/model.onnx" };
    let full_path = pack_dir("kokoro-ru-fp32").join(full);
    let (model, path) = if valid(&full_path, full) {
        (full, full_path)
    } else {
        (model, dir().join(model))
    };
    let mut lock = MODEL.lock().map_err(|_| "TTS_LOCK_POISONED")?;
    if !lock.as_ref().is_some_and(|m| m.name == model && m.requested == requested && m.threads == threads) {
        *lock = None;

        let (session, active) = match open_session(&path, &requested, threads) {
            Ok(session) => (session, requested.as_str()),
            Err(error) if requested != "cpu" => {
                crate::services::AppLogger::warn("tts", &format!("Kokoro RU {requested} failed, using CPU: {error}"));
                (open_session(&path, "cpu", threads)?, "cpu")
            }
            Err(error) => return Err(error),
        };
        crate::services::AppLogger::info("tts", &format!("Kokoro RU provider={active}, model={model}, threads={threads}"));
        *lock = Some(Loaded { name: model, active: active.to_owned(), requested, threads, session, phonemes: Default::default() });
    }
    Ok(lock)
}

pub(crate) fn warm(voice: &str) -> Result<(), String> {
    let model = if voice == "ru_dima" {
        "onnx/model_dima_quantized.onnx"
    } else {
        "onnx/model_quantized.onnx"
    };
    drop(load_model(model)?);
    Ok(())
}
