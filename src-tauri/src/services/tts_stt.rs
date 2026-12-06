use std::path::PathBuf;
use crate::models::{RvcModelInfo, RvcParams, TtsSpeakResult};
use crate::services::path_resolver::PathResolver;
pub const CANONICAL_TTS_ENGINES: &[&str] = &[
    "Edge-TTS",
    "Supertonic",
    "Kokoro",
    "Piper",
    "Custom",
    "AllTalk-Server",
    "Nothing",
];
pub const CANONICAL_STT_HALLUCINATIONS: &[&str] = &[
    "субтитры создавал", "редактор субтитров", "спасибо за просмотр",
    "подписывайтесь на канал", "продолжение следует", "субтитры",
    "а. семенов", "перевод", "озвучка", "Thank you.",
    "ВЕСЕЛАЯ МУЗЫКА", "СПОКОЙНАЯ МУЗЫКА", "ГРУСТНАЯ МЕЛОДИЯ",
    "ЛИРИЧЕСКАЯ МУЗЫКА", "ДИНАМИЧНАЯ МУЗЫКА", "ТАИНСТВЕННАЯ МУЗЫКА",
    "ТОРЖЕСТВЕННАЯ МУЗЫКА", "ИНТРИГУЮЩАЯ МУЗЫКА", "НАПРЯЖЕННАЯ МУЗЫКА",
    "ПЕЧАЛЬНАЯ МУЗЫКА", "ТРЕВОЖНАЯ МУЗЫКА", "МУЗЫКАЛЬНАЯ ЗАСТАВКА",
    "ПЕРЕСТРЕЛКА", "ГУДОК ПОЕЗДА", "РЁВ МОТОРА", "ШУМ ДВИГАТЕЛЯ",
    "СИГНАЛ АВТОМОБИЛЯ", "ЛАЙ СОБАК", "ПЕС ЛАЕТ", "КАШЕЛЬ", "ВЫСТРЕЛЫ",
    "ШУМ ДОЖДЯ", "ПЕСНЯ", "ПО ГРОМКОГОВОРИЧЕСКОМУ ЯЗЫКЕ", "ПО ГРОМКОГОВОРИТЕЛЮ",
    "ВЗРЫВ", "ШУМ МОТОРА", "ПЛЕСК ВОДЫ", "ГУДОК АВТОМОБИЛЯ", "ЛАЙ СОБАКИ",
    "ПО ТВ.", "АПЛОДИСМЕНТЫ", "ГОРОДСКОЙ ШУМ", "ПОЛИЦИЯ", "ГОРОДСКОЙ ГУДОК",
    "СИГНАЛ МАШИНЫ", "СМЕХ", "СТУК В ДВЕРЬ", "АААААААААААААААААА",
    "ПОЛИЦЕЙСКАЯ СИРЕНА", "ЗВОНОК В ДВЕРЬ", "Спасибо за субтитры!",
    "Субтитры добавил DimaTorzok", "Субтитры подогнал «Симон»!",
    "Редактор субтитров М.Лосева Корректор А.Егорова",
    "Редактор субтитров А.Синецкая Корректор А.Егорова",
    "Редактор субтитров Т.Горелова Корректор А.Егорова",
    "Редактор субтитров Е.Жукова Корректор А.Егорова",
    "Редактор субтитров А.Семкин Корректор А.Егорова",
    "Редактор субтитров А.Захарова Корректор А.Егорова",
    "Смотрите продолжение во второй части видео.",
    "Смотрите продолжение в следующей части.",
    "Смотрите продолжение в следующей части видео.",
    "Смотрите продолжение в 4 части видео.",
    "Смотрите продолжение в следующей серии...",
    "Смотрите продолжение во второй части.", "Продолжение следует...",
    "ПОДПИШИСЬ НА КАНАЛ", "ПОДПИШИСЬ!", "ПОДПИШИСЬ",
    "🦜", "💥", "😎", "🤨", "🤔", "Поехали!", "Поехали.", "Девушки отдыхают..."
];
pub struct TtsSttService;
impl TtsSttService {
    pub fn is_canonical_engine(engine: &str) -> bool {
        let t = engine.trim();
        if t.eq_ignore_ascii_case("Edge TTS") {
            return true;
        }
        CANONICAL_TTS_ENGINES.iter().any(|e| e.eq_ignore_ascii_case(t))
    }
    pub fn normalize_engine(engine: &str) -> String {
        let t = engine.trim();
        if t.eq_ignore_ascii_case("Edge TTS") {
            return "Edge-TTS".to_string();
        }
        if t.eq_ignore_ascii_case("None") {
            return "Nothing".to_string();
        }
        if t.eq_ignore_ascii_case("ElevenLabs") {
            return "Edge-TTS".to_string();
        }
        if let Some(canonical) = CANONICAL_TTS_ENGINES.iter().find(|e| e.eq_ignore_ascii_case(t)) {
            return canonical.to_string();
        }
        t.to_string()
    }
    pub fn clamp_rvc_params(f0up_key: i32, index_rate: f32, protect: f32) -> RvcParams {
        RvcParams {
            f0up_key: f0up_key.clamp(-12, 12),
            index_rate: index_rate.clamp(0.0, 1.0),
            protect: protect.clamp(0.0, 0.5),
        }
    }
    pub fn is_hallucination(text: &str) -> bool {
        let clean = text.trim();
        if clean.len() <= 2 {
            return true;
        }
        let lower = clean.to_lowercase();
        CANONICAL_STT_HALLUCINATIONS.iter().any(|h| lower.contains(&h.to_lowercase()))
    }
    pub fn list_rvc_models() -> Vec<RvcModelInfo> {
        let dir = PathResolver::resolve("assets/rvc_models");
        let mut models = Vec::new();
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    let folder_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                    let mut pth_file = None;
                    let mut index_file = None;
                    if let Ok(sub_entries) = std::fs::read_dir(&path) {
                        for sub_entry in sub_entries.flatten() {
                            let sp = sub_entry.path();
                            if let Some(ext) = sp.extension().and_then(|s| s.to_str()) {
                                if ext.eq_ignore_ascii_case("pth") {
                                    pth_file = Some(sp.to_string_lossy().replace('\\', "/"));
                                } else if ext.eq_ignore_ascii_case("index") {
                                    index_file = Some(sp.to_string_lossy().replace('\\', "/"));
                                }
                            }
                        }
                    }
                    if let Some(pth) = pth_file {
                        models.push(RvcModelInfo {
                            id: folder_name.to_lowercase().replace(' ', "_"),
                            name: folder_name,
                            pth_path: pth,
                            index_path: index_file,
                        });
                    }
                } else if path.is_file() {
                    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
                    if ext.eq_ignore_ascii_case("pth") {
                        let stem = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
                        let pth = path.to_string_lossy().replace('\\', "/");
                        models.push(RvcModelInfo {
                            id: stem.to_lowercase().replace(' ', "_"),
                            name: stem,
                            pth_path: pth,
                            index_path: None,
                        });
                    }
                }
            }
        }
        models.sort_by(|a, b| a.name.cmp(&b.name));
        models
    }
    pub fn resolve_character_audio_dir(char_name: &str) -> PathBuf {
        let safe_char = PathResolver::sanitize_file_component(char_name);
        PathResolver::resolve_write(&format!("app/data/tts_audio/{}", safe_char))
    }

    pub fn resolve_message_audio_path(char_name: &str, message_id: &str) -> PathBuf {
        let safe_mid = Self::sanitize_message_id(message_id);
        Self::resolve_character_audio_dir(char_name).join(format!("{}.wav", safe_mid))
    }
    fn sanitize_message_id(mid: &str) -> String {
        let mapped: String = mid
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let trimmed = mapped.trim_matches('_');
        let cut: String = trimmed.chars().take(64).collect();
        let cut = cut.trim_matches('_');
        if cut.is_empty() {
            "preview".to_string()
        } else {
            cut.to_string()
        }
    }
    pub fn speak(
        _text: &str,
        char_name: &str,
        _message_id: Option<&str>,
    ) -> Result<TtsSpeakResult, String> {
        Err(format!(
            "TTS_SPEAK_UNIMPLEMENTED: this Phase-1 entry point synthesizes nothing for \
             character '{char_name}'. Use commands::tts_stt::tts_speak, which runs the real \
             engine and returns a written .wav path."
        ))
    }
}
