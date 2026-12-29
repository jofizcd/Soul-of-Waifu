use crate::models::{AudioDeviceInfo, RvcModelInfo, SttTranscribeResult, TtsSpeakResult, VadStatus};
use crate::services::stt_engine;
use crate::services::tts_download::{EspeakStatus, TtsDownloadService, TtsPackStatus};
use crate::services::tts_engine::{self, LocalSynthOpts};
use crate::services::tts_stt::TtsSttService;
use crate::services::AppLogger;
fn opt_str(v: &serde_json::Value, key: &str) -> String {
    v.get(key).and_then(|x| x.as_str()).unwrap_or("").trim().to_string()
}
fn opt_i32(v: &serde_json::Value, key: &str, default: i32) -> i32 {
    v.get(key).and_then(|x| x.as_i64()).unwrap_or(default as i64) as i32
}
fn opt_f32(v: &serde_json::Value, key: &str, default: f32) -> f32 {
    v.get(key).and_then(|x| x.as_f64()).unwrap_or(default as f64) as f32
}
#[tauri::command]
pub async fn tts_speak(
    text: String,
    character_name: String,
    message_id: Option<String>,
    engine: Option<String>,
    voice: Option<String>,
    extra: Option<serde_json::Value>,
) -> Result<TtsSpeakResult, String> {
    let engine = TtsSttService::normalize_engine(
        &engine.unwrap_or_else(|| "Edge-TTS".to_string()),
    );
    let voice = voice.unwrap_or_default();
    let extra = extra.unwrap_or(serde_json::Value::Null);
    let clean = text.trim();
    if clean.is_empty() {
        return Err("TTS_EMPTY_TEXT".to_string());
    }
    if engine == "Nothing" {
        return Err("TTS_DISABLED: voice engine is set to Nothing.".to_string());
    }
    if !TtsSttService::is_canonical_engine(&engine) {
        return Err(format!("TTS_ENGINE_UNKNOWN: \"{}\".", engine));
    }
    AppLogger::info(
        "tts",
        &format!(
            "Synthesis started (engine {}, voice {}, {} chars).",
            engine,
            if voice.trim().is_empty() { "(default)" } else { voice.trim() },
            clean.chars().count()
        ),
    );
    let cancel_token = crate::services::tts_cancel::begin();
    let synth_res = synthesize(&engine, &voice, clean, &extra, cancel_token).await;
    if crate::services::tts_cancel::is_cancelled(cancel_token) {
        return Err("TTS_CANCELLED".to_string());
    }
    let (samples, rate) = match synth_res {
        Ok(v) => v,
        Err(e) => {
            AppLogger::error("tts", &format!("Synthesis failed (engine {}) ({}).", engine, e));
            return Err(e);
        }
    };
    let mid = message_id.unwrap_or_else(|| "preview".to_string());
    let out = TtsSttService::resolve_message_audio_path(&character_name, &mid);
    if let Some(parent) = out.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("TTS_MKDIR: {}", e))?;
    }
    let target_path = out.clone();
    let sample_rate = if rate > 0 { rate as u32 } else { 22050 };
    tokio::task::spawn_blocking(move || {
        write_wav_pcm16(&target_path, &samples, sample_rate)
    })
    .await
    .map_err(|e| format!("TTS_WRITE_TASK: {}", e))?
    .map_err(|e| format!("TTS_WRITE_FAILED: {}", e))?;
    if mid.starts_with("preview_") {
        if let Some(parent) = out.parent() {
            prune_preview_files(parent);
        }
    }
    let abs = out.to_string_lossy().replace('\\', "/");
    AppLogger::info(
        "tts",
        &format!("Synthesis done (engine {}): {}.wav ({} Hz).", engine, mid, rate),
    );
    Ok(TtsSpeakResult {
        success: true,
        message: format!("Synthesized with {}", engine),
        audio_path: Some(abs),
    })
}
fn chunk_part_path(character_name: &str, message_id: &str, chunk_index: u32) -> std::path::PathBuf {
    let base = TtsSttService::resolve_message_audio_path(character_name, message_id);
    let stem = base
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("preview");
    let name = format!("{}_s{:03}.wav", stem, chunk_index.min(9999));
    base.with_file_name(name)
}
fn read_wav_pcm16_mono(path: &std::path::Path) -> Result<(Vec<f32>, i32), String> {
    let bytes = std::fs::read(path).map_err(|e| format!("TTS_READ: {}", e))?;
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("TTS_WAV_HEADER".to_string());
    }
    let mut pos = 12usize;
    let mut rate = 0i32;
    let mut bits = 0u16;
    let mut channels = 0u16;
    let mut format = 0u16;
    let mut data: &[u8] = &[];
    while pos + 8 <= bytes.len() {
        let id = &bytes[pos..pos + 4];
        let size = u32::from_le_bytes(
            bytes[pos + 4..pos + 8]
                .try_into()
                .map_err(|_| "TTS_WAV_HEADER".to_string())?,
        ) as usize;
        let body = pos + 8;
        if id == b"fmt " {
            if body + 16 > bytes.len() {
                return Err("TTS_WAV_HEADER".to_string());
            }
            format = u16::from_le_bytes([bytes[body], bytes[body + 1]]);
            channels = u16::from_le_bytes([bytes[body + 2], bytes[body + 3]]);
            rate = i32::from_le_bytes(
                bytes[body + 4..body + 8]
                    .try_into()
                    .map_err(|_| "TTS_WAV_HEADER".to_string())?,
            );
            bits = u16::from_le_bytes([bytes[body + 12], bytes[body + 13]]);
        } else if id == b"data" {
            if body + size > bytes.len() {
                return Err("TTS_WAV_TRUNCATED".to_string());
            }
            data = &bytes[body..body + size];
            break;
        }
        pos = body + size;
    }
    if format != 1 || channels != 1 || bits != 16 || rate <= 0 || data.len() < 2 {
        return Err("TTS_WAV_FORMAT".to_string());
    }
    let mut samples = Vec::with_capacity(data.len() / 2);
    for pair in data.chunks_exact(2) {
        samples.push(i16::from_le_bytes([pair[0], pair[1]]) as f32 / 32768.0);
    }
    Ok((samples, rate))
}
#[tauri::command]
pub async fn tts_speak_chunk(
    text: String,
    character_name: String,
    message_id: Option<String>,
    chunk_index: Option<u32>,
    engine: Option<String>,
    voice: Option<String>,
    extra: Option<serde_json::Value>,
) -> Result<TtsSpeakResult, String> {
    let engine = TtsSttService::normalize_engine(&engine.unwrap_or_else(|| "Edge-TTS".to_string()));
    let voice = voice.unwrap_or_default();
    let extra = extra.unwrap_or(serde_json::Value::Null);
    let clean = text.trim();
    if clean.is_empty() {
        return Err("TTS_EMPTY_TEXT".to_string());
    }
    if engine == "Nothing" {
        return Err("TTS_DISABLED: voice engine is set to Nothing.".to_string());
    }
    if !TtsSttService::is_canonical_engine(&engine) {
        return Err(format!("TTS_ENGINE_UNKNOWN: \"{}\".", engine));
    }
    let mid = message_id.unwrap_or_else(|| "preview".to_string());
    let idx = chunk_index.unwrap_or(0).min(9999);
    let output=extra.get("pcm_session").and_then(|v|v.as_str())
        .map(crate::services::voice::playback::current).transpose()?;
    let before=output.as_ref().map(|s|s.streamed()).unwrap_or_default();
    let cancel_token = crate::services::tts_cancel::begin();
    let prepared=extra["prepared_id"].as_str().and_then(|id|{
        let mut slot=PREPARED.lock().ok()?;
        if slot.as_ref().is_some_and(|s|s.id==id && s.engine==engine && s.text==clean && s.voice==voice){
            slot.take().map(|s|(s.samples,s.rate))
        }else{None}
    });
    let result=if let Some(audio)=prepared {Ok(audio)} else {synthesize(&engine, &voice, clean, &extra, cancel_token).await};
    let (samples, rate) = match result {
        Ok(v) => v,
        Err(e) => {
            AppLogger::error("tts", &format!("Synthesis failed (engine {}) ({}).", engine, e));
            return Err(e);
        }
    };
    if crate::services::tts_cancel::is_cancelled(cancel_token) {
        return Err("TTS_CANCELLED".to_string());
    }
    if samples.is_empty() {
        return Err("TTS_EMPTY: synthesis produced no audio.".to_string());
    }
    if let Some(session)=output {
        if session.streamed()==before {
            let sound=samples.clone();
            tokio::task::spawn_blocking(move ||session.push(&sound,rate)).await.map_err(|e|e.to_string())??;
        }
        if extra["ephemeral"]==true {
            return Ok(TtsSpeakResult{success:true,message:"PCM".into(),audio_path:None});
        }
    }
    let target_path = chunk_part_path(&character_name, &mid, idx);
    if let Some(parent) = target_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("TTS_MKDIR: {}", e))?;
    }
    let sample_rate = if rate > 0 { rate as u32 } else { 22050 };
    let abs = target_path.to_string_lossy().replace('\\', "/");
    tokio::task::spawn_blocking(move || write_wav_pcm16(&target_path, &samples, sample_rate))
        .await
        .map_err(|e| format!("TTS_WRITE_TASK: {}", e))?
        .map_err(|e| format!("TTS_WRITE_FAILED: {}", e))?;
    Ok(TtsSpeakResult {
        success: true,
        message: format!("Synthesized with {} (chunk {})", engine, idx),
        audio_path: Some(abs),
    })
}
#[tauri::command]
pub async fn tts_concat_chunks(
    character_name: String,
    message_id: String,
    count: u32,
    pause_ms: Option<u64>,
) -> Result<TtsSpeakResult, String> {
    let mid = message_id.trim().to_string();
    if mid.is_empty() {
        return Err("TTS_NO_CHUNKS".to_string());
    }
    let total = (count as usize).min(1000);
    if total == 0 {
        return Err("TTS_NO_CHUNKS".to_string());
    }
    let mut decoded: Vec<(Vec<f32>, i32)> = Vec::new();
    let mut top_rate = 0i32;
    let mut found_paths: Vec<std::path::PathBuf> = Vec::new();
    for i in 0..total {
        let p = chunk_part_path(&character_name, &mid, i as u32);
        if !p.is_file() {
            continue;
        }
        if let Ok((samples, rate)) = read_wav_pcm16_mono(&p) {
            if samples.is_empty() || rate <= 0 {
                continue;
            }
            top_rate = top_rate.max(rate);
            decoded.push((samples, rate));
            found_paths.push(p);
        }
    }
    if decoded.is_empty() || top_rate <= 0 {
        return Err("TTS_NO_CHUNKS: no synthesized chunks found.".to_string());
    }
    let mut norm: Vec<(Vec<f32>, i32)> = Vec::with_capacity(decoded.len());
    for (samples, rate) in decoded.iter() {
        if *rate == top_rate {
            norm.push((samples.clone(), top_rate));
        } else {
            norm.push((tts_engine::resample_linear(samples, *rate, top_rate), top_rate));
        }
    }
    let pause = pause_ms.unwrap_or(120).min(2000);
    let (samples, rate) =
        tts_engine::concat_samples(norm, pause).ok_or_else(|| "TTS_EMPTY: concat produced no audio.".to_string())?;
    let target = TtsSttService::resolve_message_audio_path(&character_name, &mid);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("TTS_MKDIR: {}", e))?;
    }
    let sample_rate = if rate > 0 { rate as u32 } else { 22050 };
    let target_clone = target.clone();
    tokio::task::spawn_blocking(move || write_wav_pcm16(&target_clone, &samples, sample_rate))
        .await
        .map_err(|e| format!("TTS_WRITE_TASK: {}", e))?
        .map_err(|e| format!("TTS_WRITE_FAILED: {}", e))?;
    let done_count = found_paths.len();
    for p in found_paths {
        let _ = std::fs::remove_file(&p);
    }
    let abs = target.to_string_lossy().replace('\\', "/");
    Ok(TtsSpeakResult {
        success: true,
        message: format!("Concatenated {} chunk(s)", done_count),
        audio_path: Some(abs),
    })
}
pub fn write_wav_pcm16(path: &std::path::Path, samples: &[f32], sample_rate: u32) -> std::io::Result<()> {
    use std::io::Write;
    let mut file = std::fs::File::create(path)?;
    let buf=pcm_wav(samples,sample_rate);
    file.write_all(&buf)?;
    file.flush()?;
    let _ = file.sync_data();
    Ok(())
}
fn prune_preview_files(dir: &std::path::Path) {
    const KEEP: usize = 3;
    let entries = std::fs::read_dir(dir)
        .map(|rd| rd.flatten().collect::<Vec<_>>())
        .unwrap_or_default();
    let mut previews: Vec<(std::time::SystemTime, std::path::PathBuf)> = entries
        .into_iter()
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with("preview_") && n.ends_with(".wav"))
                .unwrap_or(false)
        })
        .map(|p| {
            let mtime = std::fs::metadata(&p)
                .and_then(|m| m.modified())
                .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            (mtime, p)
        })
        .collect();
    if previews.len() <= KEEP {
        return;
    }
    previews.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, p) in previews.into_iter().skip(KEEP) {
        let _ = std::fs::remove_file(&p);
    }
}


async fn synthesize(
    engine: &str,
    voice: &str,
    text: &str,
    extra: &serde_json::Value,
    cancel_token: u64,
) -> Result<(Vec<f32>, i32), String> {
    let chunk = tts_engine::chunk_opts_from_extra(extra);
    let chunk_ref = &chunk;
    let started = std::time::Instant::now();
    let output=if extra["rvc_enabled"]==true {None} else {extra.get("pcm_session").and_then(|v|v.as_str()).map(str::to_string)};
    let source = match engine {
        "Fish Audio" => {
            let key = opt_str(extra, "api_key");
            if key.trim().is_empty() { return Err("Fish Audio: API key required".into()); }
            let model = opt_str(extra, "model");
            let speed = extra["speed"].as_f64().unwrap_or(1.).clamp(0.5, 2.);
            let mut body = serde_json::json!({"text":text,"format":"wav","prosody":{"speed":speed}});
            if !voice.trim().is_empty() { body["reference_id"] = voice.trim().into(); }
            static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
            if CLIENT.get().is_none() {
                let client = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none())
                    .timeout(std::time::Duration::from_secs(90)).build().map_err(|e|e.to_string())?;
                let _ = CLIENT.set(client);
            }
            if extra["companion_live"]==true && extra["rvc_enabled"]!=true {
                if let Some(id)=extra["pcm_session"].as_str(){
                    let output=crate::services::voice::playback::current(id)?;
                    let before=output.streamed();
                    let live=tokio::time::timeout(std::time::Duration::from_secs(60),fish_live(&key,&model,body.clone(),id,cancel_token)).await;
                    if let Ok(Ok(audio))=live{return Ok(audio)}
                    if output.streamed()!=before || crate::services::tts_cancel::is_cancelled(cancel_token){return Err("Fish stream interrupted".into())}
                    AppLogger::warn("tts","Fish live unavailable, retrying via HTTP");
                }
            }
            let response = CLIENT.get().unwrap().post("https://api.fish.audio/v1/tts")
                .bearer_auth(key.trim()).header("model",if model.is_empty() {"s3-pro"} else {model.as_str()})
                .json(&body).send().await.map_err(|e|format!("Fish Audio: {e}"))?;
            if !response.status().is_success(){return Err(format!("Fish Audio: HTTP {}",response.status()))}
            let bytes=response.bytes().await.map_err(|e|e.to_string())?;
            crate::services::tts_cloud::decode_audio_bytes(&bytes)?
        }
        "Pocket TTS" => {
            let opts = LocalSynthOpts { sid:0,speed:1.,lang:"en".into(),output, reference:Some(voice.to_owned()) };
            let text=text.to_owned();
            tokio::task::spawn_blocking(move ||tts_engine::synthesize_local("pocket-en",&text,&opts,&chunk,cancel_token))
                .await.map_err(|e|e.to_string())??
        }
        "Supertonic" => {
            let lang = opt_str(extra, "lang");
            let lang = if lang.is_empty() { "ru".to_string() } else { lang };
            let opts = LocalSynthOpts {
                output, reference:None,
                sid: opt_i32(extra, "sid", 0),
                speed: opt_f32(extra, "speed", 1.0),
                lang,
            };
            let text = text.to_string();
            let chunk = *chunk_ref;
            tokio::task::spawn_blocking(move || {
                tts_engine::synthesize_local("supertonic-3", &text, &opts, &chunk, cancel_token)
            })
            .await
            .map_err(|e| format!("TTS_TASK: {}", e))??
        }
        "Kokoro" => {
            let (pack, sid) = match voice {
                "ru_sveta" => ("kokoro-ru", 0),
                "ru_masha" => ("kokoro-ru", 1),
                "ru_dima" => ("kokoro-ru", 2),
                _ => ("kokoro-en", tts_engine::kokoro_voice_sid(voice)
                    .ok_or_else(|| format!("TTS_VOICE_UNKNOWN: Kokoro {voice}"))?),
            };
            let text = text.to_string();
            let chunk = *chunk_ref;
            tokio::task::spawn_blocking(move || {
                tts_engine::synthesize_local(
                    pack,
                    &text,
                    &LocalSynthOpts { output, reference:None,sid, speed: 1.0, lang: "en".to_string() },
                    &chunk,
                    cancel_token,
                )
            })
            .await
            .map_err(|e| format!("TTS_TASK: {}", e))??
        }
        "Piper" => {
            let v = voice.trim().to_lowercase();
            let v = if v.is_empty() { "irina".to_string() } else { v };
            let (pack_id, lang) = tts_engine::piper_pack_for_voice(&v).ok_or_else(|| {
                format!(
                    "TTS_VOICE_UNKNOWN: Piper voice \"{}\". Russian: denis, dmitri, irina, ruslan. English: amy, bryce, hfc_female, kristin, lessac, ryan, glados.",
                    voice
                )
            })?;

            let pack_id_clone = pack_id.to_string();
            let lang_string = lang.to_string();
            let text = text.to_string();
            let chunk = *chunk_ref;
            let inner = tokio::task::spawn_blocking(move || {
                tts_engine::synthesize_local(
                    &pack_id_clone,
                    &text,
                    &LocalSynthOpts { output, reference:None,sid: 0, speed: 1.0, lang: lang_string },
                    &chunk,
                    cancel_token,
                )
            })
            .await
            .map_err(|e| format!("TTS_TASK: {}", e))?;
            inner.map_err(|e| {
                if e.contains("TTS_WEIGHTS_MISSING") || e.contains("TTS_PACK_UNKNOWN") {
                    format!("{}. Download the \"{}\" pack in the Models tab.", e, pack_id)
                } else {
                    e
                }
            })?
        }
        "Edge-TTS" => {
            let v = if voice.trim().is_empty() { "ru-RU-SvetlanaNeural" } else { voice.trim() };
            crate::services::tts_cloud::synth_edge(text, &v, chunk_ref, cancel_token).await?
        }
        "Custom" => {
            let base_url = opt_str(extra, "base_url");
            let api_key = opt_str(extra, "api_key");
            let model = opt_str(extra, "model");
            let cv = if voice.trim().is_empty() { opt_str(extra, "voice") } else { voice.trim().to_string() };
            crate::services::tts_cloud::synth_custom(text, &base_url, &api_key, &model, &cv, extra, chunk_ref, cancel_token).await?
        }
        "AllTalk-Server" => {
            let base = opt_str(extra, "server_url");
            let base = if base.is_empty() { "http://127.0.0.1:7851".to_string() } else { base };
            let v = if voice.trim().is_empty() { opt_str(extra, "voice") } else { voice.trim().to_string() };
            let lang = opt_str(extra, "text_language");
            let lang = if lang.is_empty() { opt_str(extra, "language") } else { lang };
            let lang = if lang.is_empty() { opt_str(extra, "lang") } else { lang };
            let lang = if lang.is_empty() { "ru".to_string() } else { lang };
            synth_alltalk(text, &base, &v, &lang, chunk_ref, cancel_token).await?
        }
        other => return Err(format!("TTS_ENGINE_UNSUPPORTED: \"{}\".", other)),
    };
    AppLogger::info("tts", &format!("{} synthesis {} ms, audio {} ms", engine,
        started.elapsed().as_millis(), source.0.len() * 1000 / source.1.max(1) as usize));
    if extra.get("rvc_enabled").and_then(|v| v.as_bool()) == Some(true)
        && !crate::services::tts_cancel::is_cancelled(cancel_token) {
        let start = std::time::Instant::now();
        let id=opt_str(extra,"rvc_file");
        let params=TtsSttService::clamp_rvc_params(opt_i32(extra,"rvc_f0up_key",0),opt_f32(extra,"rvc_index_rate",0.75),opt_f32(extra,"rvc_protect",0.33));
        let (result,source_audio)=tokio::task::spawn_blocking(move ||{
            let result=crate::services::voice::conversion::convert(&id,&source.0,source.1,&params).map_err(|e|e.to_string());
            (result,source)
        }).await.map_err(|e|e.to_string())?;
        match result {
            Ok(audio) => {
                AppLogger::info("tts", &format!("RVC {} ms", start.elapsed().as_millis()));
                return Ok(audio);
            }
            Err(err) if extra["rvc_strict"]==true =>return Err(format!("RVC_FAILED: {err}")),
            Err(err) => {
                AppLogger::warn("tts", &format!("RVC bypassed, using original audio: {err}"));
                return Ok(source_audio);
            }
        }
    }
    Ok(source)
}
async fn synth_alltalk(text: &str, base: &str, voice: &str, lang: &str, chunk: &tts_engine::ChunkOpts, cancel_token: u64) -> Result<(Vec<f32>, i32), String> {
    let base = base.trim().trim_end_matches('/').to_string();
    if !(base.starts_with("http://") || base.starts_with("https://")) {
        return Err("ALLTALK_URL: server URL must start with http(s)://.".to_string());
    }
    static ALLTALK: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    let client = if let Some(client) = ALLTALK.get() { client.clone() } else {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(180))
            .connect_timeout(std::time::Duration::from_secs(10))
            .user_agent("Soul-of-Waifu/3.1")
            .build()
            .map_err(|e| format!("TTS_HTTP_INIT: {}", e))?;
        ALLTALK.get_or_init(||client).clone()
    };
    let voice = if voice.trim().is_empty() {
        "female_01.wav".to_string()
    } else {
        voice.trim().to_string()
    };
    let voice = if !voice.contains('.') {
        format!("{}.wav", voice)
    } else {
        voice
    };
    let lang = if lang.trim().is_empty() { "ru" } else { lang.trim() };
    let chunks = tts_engine::plan_chunks(text, chunk)?;
    let mut parts: Vec<(Vec<f32>, i32)> = Vec::new();
    for (i, part) in chunks.iter().enumerate() {
        if crate::services::tts_cancel::is_cancelled(cancel_token) {
            return Err("TTS_CANCELLED".to_string());
        }
        match synth_alltalk_single(part, &client, &base, &voice, lang).await {
            Ok(v) => parts.push(v),
            Err(e) => return Err(format!("{} (chunk {}/{})", e, i + 1, chunks.len())),
        }
        if i + 1 < chunks.len() {
            tokio::time::sleep(std::time::Duration::from_millis(150)).await;
        }
    }
    tts_engine::concat_samples(parts, chunk.pause_ms)
        .ok_or_else(|| "ALLTALK_EMPTY: no audio received.".to_string())
}
async fn synth_alltalk_single(
    text: &str,
    client: &reqwest::Client,
    base: &str,
    voice: &str,
    lang: &str,
) -> Result<(Vec<f32>, i32), String> {
    let resp = client
        .post(format!("{}/api/tts-generate", base))
        .form(&[
            ("text_input", text),
            ("text_filtering", "standard"),
            ("character_voice_gen", voice),
            ("narrator_enabled", "false"),
            ("narrator_voice_gen", "male_01.wav"),
            ("text_not_inside", "character"),
            ("language", lang),
            ("output_file_name", "soulofwaifu"),
            ("output_file_timestamp", "true"),
            ("autoplay", "false"),
            ("autoplay_volume", "0.8"),
            ("streaming", "false"),
        ])
        .send()
        .await
        .map_err(|e| format!("ALLTALK_CONNECT: {}. Is the AllTalk server running?", e))?;
    if !resp.status().is_success() {
        let code = resp.status().as_u16();
        let body_err = resp.text().await.unwrap_or_default();
        return Err(format!("ALLTALK_HTTP_{}: {}", code, body_err.chars().take(200).collect::<String>()));
    }
    let body: serde_json::Value = resp.json().await.map_err(|e| format!("ALLTALK_PARSE: {}", e))?;
    if let Some(status) = body.get("status").and_then(|v| v.as_str()) {
        if status.contains("fail") || status.contains("error") {
            let msg = body.get("message")
                .or_else(|| body.get("detail"))
                .and_then(|v| v.as_str())
                .unwrap_or(status);
            return Err(format!("ALLTALK_GENERATION_ERROR: {}", msg));
        }
    }
    let raw_url = body
        .get("output_file_url")
        .or_else(|| body.get("output_cache_url"))
        .or_else(|| body.get("output_file_path"))
        .and_then(|v| v.as_str());
    let file_url = match raw_url {
        Some(u) => {
            let u_clean = u.trim();
            if u_clean.starts_with("http://") || u_clean.starts_with("https://") {
                u_clean.to_string()
            } else {
                let path_clean = u_clean.replace('\\', "/");
                let path_clean = if path_clean.starts_with('/') { path_clean } else { format!("/{}", path_clean) };
                format!("{}{}", base, path_clean)
            }
        }
        None => {
            return Err(format!(
                "ALLTALK_RESPONSE: no audio URL in reply ({}).",
                body.to_string().chars().take(160).collect::<String>()
            ));
        }
    };
    let audio = client
        .get(&file_url)
        .send()
        .await
        .map_err(|e| format!("ALLTALK_FETCH: {}", e))?
        .bytes()
        .await
        .map_err(|e| format!("ALLTALK_READ: {}", e))?;
    crate::services::tts_cloud::decode_audio_bytes(&audio)
}
#[tauri::command]
pub fn tts_stop() -> Result<(), String> {
    crate::services::tts_cancel::cancel();
    Ok(())
}
#[tauri::command]
pub fn tts_delete_character_audio(character_name: String) -> Result<(), String> {
    let dir = TtsSttService::resolve_character_audio_dir(&character_name);
    if !dir.is_dir() {
        return Ok(());
    }
    std::fs::remove_dir_all(&dir).map_err(|e| format!("TTS_CACHE_DELETE: {}", e))
}
#[tauri::command]
pub fn tts_delete_message_audio(character_name: String, message_id: String) -> Result<(), String> {
    let base = TtsSttService::resolve_message_audio_path(&character_name, &message_id);
    if base.is_file() {
        let _ = std::fs::remove_file(&base);
    }
    let stem = base
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("preview");
    if let Some(parent) = base.parent() {
        if let Ok(entries) = std::fs::read_dir(parent) {
            for entry in entries.flatten() {
                let name = entry.file_name();
                let name = name.to_string_lossy();
                if name.starts_with(stem) && name.ends_with(".wav") {
                    let _ = std::fs::remove_file(entry.path());
                }
            }
        }
    }
    Ok(())
}
#[tauri::command]
pub fn tts_replay_message(
    character_name: String,
    message_id: String,
) -> Result<String, String> {
    let p = TtsSttService::resolve_message_audio_path(&character_name, &message_id);
    if !p.is_file() {
        return Err(format!("No cached audio found for message {}", message_id));
    }
    Ok(p.to_string_lossy().replace('\\', "/"))
}
#[tauri::command]
pub fn tts_list_rvc_models() -> Result<Vec<RvcModelInfo>, String> {
    Ok(TtsSttService::list_rvc_models())
}
#[tauri::command]
pub async fn tts_list_local_models() -> Result<Vec<TtsPackStatus>, String> {
    tokio::task::spawn_blocking(TtsDownloadService::list_packs).await.map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn tts_download_pack(app: tauri::AppHandle, pack_id: String) -> Result<String, String> {
    AppLogger::info("tts", &format!("Pack download started ({}).", pack_id));
    let res = TtsDownloadService::download_pack(&pack_id, Some(app)).await;
    AppLogger::op_end("tts", &res, |_| format!("Pack download done ({}).", pack_id));
    res
}
#[tauri::command]
pub fn tts_cancel_pack_download() -> Result<(), String> {
    TtsDownloadService::cancel_download()
}
#[tauri::command]
pub fn tts_delete_pack(pack_id: String) -> Result<(), String> {
    let res = TtsDownloadService::delete_pack(&pack_id);
    AppLogger::op_end("tts", &res, |_| format!("Pack deleted ({}).", pack_id));
    res
}
#[tauri::command]
pub fn tts_espeak_status() -> Result<EspeakStatus, String> {
    Ok(TtsDownloadService::espeak_status())
}
#[tauri::command]
pub async fn tts_download_espeak_data(app: tauri::AppHandle) -> Result<String, String> {
    AppLogger::info("tts", "espeak-ng-data download started.");
    let res = TtsDownloadService::download_espeak_data(Some(app)).await;
    AppLogger::op_end("tts", &res, |_| "espeak-ng-data download done.".to_string());
    res
}
fn decode_pcm_f32(payload: &str) -> Result<Vec<f32>, String> {
    use base64::Engine;
    let raw = base64::engine::general_purpose::STANDARD
        .decode(payload.trim())
        .map_err(|e| format!("STT_PAYLOAD: audio is not valid base64 ({e})."))?;
    if raw.is_empty() {
        return Err("STT_EMPTY_AUDIO: the audio payload decoded to zero bytes.".to_string());
    }
    if raw.len() % 4 != 0 {
        return Err(format!(
            "STT_PAYLOAD: float32 audio must be a multiple of 4 bytes, got {}.",
            raw.len()
        ));
    }
    Ok(raw
        .chunks_exact(4)
        .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
        .collect())
}
#[tauri::command]
pub fn stt_start_listening(
    _device_index: Option<i32>,
    _model_size: Option<String>,
) -> Result<(), String> {
    Err("STT_NO_BACKEND_SESSION: the microphone is captured in the WebView and the \
         audio is sent to `stt_transcribe_pcm` per utterance; there is no backend \
         listening session to start."
        .to_string())
}
#[tauri::command]
pub fn stt_stop_listening() -> Result<(), String> {
    Ok(())
}
#[tauri::command]
pub fn stt_get_audio_devices() -> Result<Vec<AudioDeviceInfo>, String> {
    Ok(Vec::new())
}
fn binary_audio(raw:&[u8])->Result<(Vec<f32>,u32,Option<String>),String>{
    if raw.len()<12 || raw.len()%4!=0 || raw.len()>32*1024*1024{return Err("STT_BINARY_SIZE".into())}
    let rate=u32::from_le_bytes(raw[..4].try_into().unwrap());
    if !(8000..=192000).contains(&rate){return Err("STT_BINARY_RATE".into())}
    let pack=match raw[4]{0=>None,1=>Some("zipformer-ru".into()),2=>Some("whisper-base".into()),_=>return Err("STT_BINARY_PACK".into())};
    let samples:Vec<_>=raw[8..].chunks_exact(4).map(|p|f32::from_le_bytes(p.try_into().unwrap())).collect();
    if samples.iter().any(|x|!x.is_finite()){return Err("STT_INVALID_SAMPLE".into())}
    Ok((samples,rate,pack))
}
#[tauri::command]
pub async fn stt_binary(request:tauri::ipc::Request<'_>)->Result<SttTranscribeResult,String>{
    let tauri::ipc::InvokeBody::Raw(raw)=request.body() else{return Err("STT_BINARY_REQUIRED".into())};
    let (samples,rate,pack)=binary_audio(raw)?;
    recognize(samples,rate,pack).await
}
#[tauri::command]
pub async fn stt_transcribe_pcm(
    samples_base64: String,
    sample_rate: u32,
    pack_id: Option<String>,
) -> Result<SttTranscribeResult, String> {
    let samples = decode_pcm_f32(&samples_base64)?;
    if sample_rate == 0 {
        return Err("STT_SAMPLE_RATE: sample rate must be greater than zero.".to_string());
    }
    recognize(samples,sample_rate,pack_id).await
}
async fn recognize(samples:Vec<f32>,sample_rate:u32,pack_id:Option<String>)->Result<SttTranscribeResult,String>{
    let samples_for_task = samples;
    let rate = sample_rate;
    let pack = pack_id.clone();
    let outcome = tokio::task::spawn_blocking(move || {
        crate::services::stt_engine::transcribe(&samples_for_task, rate, pack.as_deref())
    })
    .await
    .map_err(|e| format!("STT_TASK: {e}"))?;
    let outcome = outcome?;
    AppLogger::info("stt", &format!("{} recognition {} ms, audio {} ms", outcome.engine, outcome.duration_ms, outcome.audio_ms));
    let raw = outcome.text.trim();
    let cleaned = if raw.is_empty() || TtsSttService::is_hallucination(raw) {
        String::new()
    } else {
        raw.to_string()
    };
    Ok(SttTranscribeResult {
        success: true,
        text: cleaned,
        engine: outcome.engine,
        duration_ms: outcome.duration_ms,
        audio_ms: outcome.audio_ms,
        vad: match outcome.vad {
            stt_engine::VadMode::Silero => "silero".to_string(),
            stt_engine::VadMode::Browser => "browser".to_string(),
        },
        has_speech: outcome.has_speech,
    })
}
#[tauri::command]
pub fn stt_list_models() -> Result<Vec<stt_engine::SttPackStatus>, String> {
    Ok(crate::services::stt_download::SttDownloadService::list_packs())
}
#[tauri::command]
pub async fn stt_download_pack(app: tauri::AppHandle, pack_id: String) -> Result<String, String> {
    AppLogger::info("stt", &format!("STT pack download started: {}.", pack_id));
    let res = crate::services::stt_download::SttDownloadService::download_pack(&pack_id, Some(app)).await;
    AppLogger::op_end("stt", &res, |_| "STT pack download done.".to_string());
    res
}
#[tauri::command]
pub fn stt_cancel_download() -> Result<(), String> {
    crate::services::stt_download::SttDownloadService::cancel_download()
}
#[tauri::command]
pub fn stt_delete_pack(pack_id: String) -> Result<(), String> {
    crate::services::stt_download::SttDownloadService::delete_pack(&pack_id)
}
#[tauri::command]
pub async fn stt_download_vad(app: tauri::AppHandle) -> Result<String, String> {
    crate::services::stt_download::SttDownloadService::download_vad(Some(app)).await
}
#[tauri::command]
pub fn stt_vad_status() -> VadStatus {
    VadStatus {
        installed: crate::services::stt_download::SttDownloadService::vad_installed(),
        path: stt_engine::vad_path().to_string_lossy().into_owned(),
        license: stt_engine::SILERO_VAD_LICENSE.to_string(),
    }
}

#[tauri::command]
pub async fn fish_voices(key: String, query: String, mine: bool, page: u32) -> Result<serde_json::Value, String> {
    if key.trim().is_empty() || page == 0 { return Err("Fish Audio: API key / page".into()); }
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(15))
        .build().map_err(|e| e.to_string())?;
    let mut request = client.get("https://api.fish.audio/model")
        .bearer_auth(key.trim())
        .query(&[("page_number", page), ("page_size", 20)])
        .query(&[("self", mine)]);
    if !query.trim().is_empty() { request = request.query(&[("title", query.trim())]); }
    let response = request.send().await.map_err(|e| e.without_url().to_string())?;
    if !response.status().is_success() { return Err(format!("Fish Audio: HTTP {}",response.status())); }
    let data: serde_json::Value = response.json().await.map_err(|e| e.without_url().to_string())?;
    let items = data["items"].as_array().ok_or("Fish Audio: invalid response")?;
    let voices: Vec<_> = items.iter().filter_map(|item| {
        let id = item["_id"].as_str().filter(|id| !id.is_empty())?;
        Some(serde_json::json!({"id": id, "title": item["title"].as_str().unwrap_or(id),
            "author": item["author"]["nickname"].as_str().unwrap_or("")}))
    }).collect();
    let more = data["has_more"].as_bool().unwrap_or_else(|| data["total"].as_u64().unwrap_or(0) > u64::from(page)*20);
    Ok(serde_json::json!({"voices": voices, "more": more}))
}

fn pcm_wav(samples: &[f32], sample_rate: u32) -> Vec<u8> {
    let num_samples = samples.len() as u32;
    let num_channels = 1u16;
    let bits_per_sample = 16u16;
    let byte_rate = sample_rate * u32::from(num_channels) * u32::from(bits_per_sample / 8);
    let block_align = num_channels * (bits_per_sample / 8);
    let subchunk2_size = num_samples * u32::from(num_channels) * u32::from(bits_per_sample / 8);
    let chunk_size = 36 + subchunk2_size;
    let mut buf = Vec::with_capacity(44 + (samples.len() * 2));
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&chunk_size.to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&16u32.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&num_channels.to_le_bytes());
    buf.extend_from_slice(&sample_rate.to_le_bytes());
    buf.extend_from_slice(&byte_rate.to_le_bytes());
    buf.extend_from_slice(&block_align.to_le_bytes());
    buf.extend_from_slice(&bits_per_sample.to_le_bytes());
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&subchunk2_size.to_le_bytes());
    for &sample in samples {
        let clamped = sample.clamp(-1.0, 1.0);
        let s = (clamped * 32767.0).round() as i16;
        buf.extend_from_slice(&s.to_le_bytes());
    }
    buf
}

#[tauri::command]
pub async fn companion_cloud_stt(
    samples_base64: String,
    sample_rate: u32,
    key: String,
) -> Result<SttTranscribeResult, String> {
    if key.trim().is_empty() {
        return Err("OpenAI API key required".into());
    }
    if !(8000..=192000).contains(&sample_rate) || samples_base64.len() > 24_000_000 {
        return Err("Invalid recording".into());
    }
    let start = std::time::Instant::now();
    let samples = decode_pcm_f32(&samples_base64)?;
    let audio_ms = samples.len() as u64 * 1000 / sample_rate as u64;
    let file = reqwest::multipart::Part::bytes(pcm_wav(&samples, sample_rate))
        .file_name("speech.wav")
        .mime_str("audio/wav")
        .map_err(|e| e.to_string())?;
    let form = reqwest::multipart::Form::new()
        .text("model", "gpt-4o-mini-transcribe")
        .part("file", file);
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    if CLIENT.get().is_none() {
        let _ = CLIENT.set(
            reqwest::Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .timeout(std::time::Duration::from_secs(40))
                .build()
                .map_err(|e| e.to_string())?,
        );
    }
    let response = CLIENT
        .get()
        .unwrap()
        .post("https://api.openai.com/v1/audio/transcriptions")
        .bearer_auth(key.trim())
        .multipart(form)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("OpenAI STT: HTTP {}", response.status()));
    }
    let value = response
        .json::<serde_json::Value>()
        .await
        .map_err(|e| e.to_string())?;
    let text = value["text"]
        .as_str()
        .ok_or("Malformed transcription")?
        .trim()
        .to_owned();
    Ok(SttTranscribeResult {
        has_speech: !text.is_empty() && !TtsSttService::is_hallucination(&text),
        text,
        success: true,
        engine: "openai".into(),
        duration_ms: start.elapsed().as_millis() as u64,
        audio_ms,
        vad: "browser".into(),
    })
}

struct PreparedSpeech {
    id: String,
    text: String,
    engine: String,
    voice: String,
    samples: Vec<f32>,
    rate: i32,
}
static PREPARED: std::sync::Mutex<Option<PreparedSpeech>> = std::sync::Mutex::new(None);

#[tauri::command]
pub async fn companion_prepare(
    id: String,
    engine: String,
    voice: String,
    text: String,
    extra: serde_json::Value,
) -> Result<(), String> {
    if !matches!(
        engine.as_str(),
        "Piper" | "Supertonic" | "Kokoro" | "Pocket TTS"
    ) || text.len() > 1500
        || extra.get("pcm_session").is_some()
    {
        return Err("Unsupported preview".into());
    }
    let token = crate::services::tts_cancel::begin();
    let (samples, rate) = synthesize(&engine, &voice, &text, &extra, token).await?;
    if crate::services::tts_cancel::is_cancelled(token) || samples.is_empty() {
        return Err("Cancelled".into());
    }
    *PREPARED.lock().map_err(|e| e.to_string())? = Some(PreparedSpeech {
        id: id.clone(),
        text,
        engine,
        voice,
        samples,
        rate,
    });
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(45)).await;
        companion_discard(id);
    });
    Ok(())
}

#[tauri::command]
pub fn companion_discard(id: String) {
    if let Ok(mut slot) = PREPARED.lock() {
        if slot.as_ref().is_some_and(|s| s.id == id) {
            *slot = None
        }
    }
}

async fn fish_live(
    key: &str,
    model: &str,
    mut body: serde_json::Value,
    id: &str,
    token: u64,
) -> Result<(Vec<f32>, i32), String> {
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::tungstenite::{client::IntoClientRequest, Message};
    #[derive(serde::Deserialize)]
    struct Packet {
        event: String,
        #[serde(default)]
        audio: serde_bytes::ByteBuf,
        reason: Option<String>,
    }
    let output = crate::services::voice::playback::current(id)?;
    let mut request = "wss://api.fish.audio/v1/tts/live"
        .into_client_request()
        .map_err(|e| e.to_string())?;
    request.headers_mut().insert(
        "authorization",
        format!("Bearer {}", key.trim())
            .parse()
            .map_err(|_| "Invalid Fish key")?,
    );
    request.headers_mut().insert(
        "model",
        if model.is_empty() { "s3-pro" } else { model }
            .parse()
            .map_err(|_| "Invalid Fish model")?,
    );
    let (mut socket, _) = tokio_tungstenite::connect_async(request)
        .await
        .map_err(|e| e.to_string())?;
    let text = body["text"].take();
    body["text"] = "".into();
    body["format"] = "pcm".into();
    body["sample_rate"] = 44100.into();
    body["latency"] = "balanced".into();
    for msg in [
        serde_json::json!({"event":"start","request":body}),
        serde_json::json!({"event":"text","text":text}),
        serde_json::json!({"event":"stop"}),
    ] {
        let bytes = rmp_serde::to_vec_named(&msg).map_err(|e| e.to_string())?;
        socket
            .send(Message::Binary(bytes.into()))
            .await
            .map_err(|e| e.to_string())?;
    }
    let mut samples = Vec::new();
    let mut bytes = Vec::new();
    loop {
        if crate::services::tts_cancel::is_cancelled(token) {
            return Err("TTS_CANCELLED".into());
        }
        let incoming = tokio::select! {
            msg=socket.next()=>msg,
            _=tokio::time::sleep(std::time::Duration::from_millis(100))=>continue,
        };
        let Some(Ok(msg)) = incoming else {
            return Err("Fish stream ended".into());
        };
        if !msg.is_binary() {
            continue;
        }
        let packet: Packet = rmp_serde::from_slice(&msg.into_data()).map_err(|e| e.to_string())?;
        match packet.event.as_str() {
            "audio" => {
                bytes.extend_from_slice(&packet.audio);
                let block: Vec<_> = bytes
                    .chunks_exact(2)
                    .map(|p| i16::from_le_bytes([p[0], p[1]]) as f32 / 32768.)
                    .collect();
                if block.is_empty() {
                    continue;
                }
                bytes.drain(..block.len() * 2);
                samples.extend_from_slice(&block);
                let out = output.clone();
                if !tokio::task::spawn_blocking(move || out.publish(&block, 44100))
                    .await
                    .map_err(|e| e.to_string())?
                {
                    return Err("PCM stopped".into());
                }
            }
            "finish" if packet.reason.as_deref() == Some("stop") && !samples.is_empty() => {
                return Ok((samples, 44100))
            }
            "error" | "finish" => return Err("Fish synthesis failed".into()),
            _ => {}
        }
    }
}

#[tauri::command]
pub async fn companion_warm(pack: String, voice: Option<String>) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        if stt_engine::stt_pack_def(&pack).is_some() {
            let id = stt_engine::resolve_pack_id(Some(&pack))?;
            return stt_engine::get_engine(id).map(drop);
        }
        if !tts_engine::pack_ready(&pack) {
            return Err("TTS_WEIGHTS_MISSING".into());
        }
        if pack == "kokoro-ru" {
            return tts_engine::kokoro_ru::warm(voice.as_deref().unwrap_or_default());
        }
        tts_engine::get_engine(&pack).map(drop)
    })
    .await
    .map_err(|e| e.to_string())?
}
