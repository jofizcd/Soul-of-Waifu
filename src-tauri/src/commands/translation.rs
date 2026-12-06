use crate::services::translation::TranslationService;
use crate::services::AppLogger;
#[tauri::command]
pub async fn translate_text(text: String, engine: String, target_lang: String) -> Result<String, String> {
    let res = TranslationService::translate(&text, &engine, &target_lang).await;
    AppLogger::op_err("translate", &res);
    res
}
