mod mcp;
pub mod models;
pub mod services;
pub mod commands;
pub mod tray;
pub mod hotkey;
use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager};
#[derive(Debug, Serialize, Deserialize)]
pub struct SystemStatus {
    pub version: String,
    pub platform: String,
    pub gpu_backend: String,
}
#[tauri::command]
fn get_system_status() -> SystemStatus {
    SystemStatus {
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        gpu_backend: "CUDA / Vulkan (Auto-detected)".to_string(),
    }
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::panic::set_hook(Box::new(|info| {
        let payload = info
            .payload()
            .downcast_ref::<&str>()
            .copied()
            .or_else(|| info.payload().downcast_ref::<String>().map(String::as_str))
            .unwrap_or("<non-string panic payload>");
        let loc = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "<unknown location>".to_string());
        let backtrace = std::backtrace::Backtrace::capture();
        let msg = format!("CRITICAL PANIC at {}: {}\nBacktrace:\n{:?}", loc, payload, backtrace);
        crate::services::AppLogger::error("panic", &msg);
        eprintln!("{}", msg);
    }));
    #[cfg(target_os = "windows")]
    unsafe {
        extern "system" {
            fn SetUnhandledExceptionFilter(
                lpTopLevelExceptionFilter: Option<unsafe extern "system" fn(*mut std::ffi::c_void) -> i32>,
            ) -> usize;
        }
        unsafe extern "system" fn seh_crash_handler(info: *mut std::ffi::c_void) -> i32 {
            let code: u32 = if !info.is_null() {
                let p_record = *(info as *mut *mut u32);
                if !p_record.is_null() {
                    *p_record
                } else {
                    0
                }
            } else {
                0
            };
            let msg = format!(
                "CRITICAL NATIVE EXCEPTION / SEH CRASH (Code: 0x{:08X}). Process terminated.",
                code
            );
            crate::services::AppLogger::error("native_crash", &msg);
            eprintln!("{}", msg);
            0
        }
        SetUnhandledExceptionFilter(Some(seh_crash_handler));
    }
    let mut context = tauri::generate_context!();
    if let Some(data_root) = crate::services::PathResolver::preferred_data_root() {
        context.config_mut().app.app_directories_override =
            Some(tauri::utils::config::AppDirectoriesOverride::Root(data_root));
    }
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.show();
                let _ = main.unminimize();
                let _ = main.set_focus();
            }
        }))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_process::init());
        let has_updater_pubkey = context
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|v| v.get("pubkey"))
            .and_then(|v| v.as_str())
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        let builder = if has_updater_pubkey {
            builder.plugin(tauri_plugin_updater::Builder::new().build())
        } else {
            builder
        };
        #[cfg(target_os = "linux")]
        let builder = builder.on_page_load(|webview, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Started) {
                if let Err(error) = webview.with_webview(|platform| {
                    use webkit2gtk::{WebContextExt, WebViewExt};
                    if let Some(context) = platform.inner().context() {
                        context.set_spell_checking_languages(&["ru_RU", "en_US"]);
                        context.set_spell_checking_enabled(true);
                    }
                }) {
                    eprintln!("Failed to configure spell checking: {error}");
                }
            }
        });
        builder
        .setup(|app| {
            let app_data = app.path().app_data_dir().ok();
            let resources = app.path().resource_dir().ok();
            crate::services::PathResolver::init(app_data, resources);
            crate::services::AppLogger::init();
            crate::services::native_runtime::ensure_dll_path();
            if let Ok(root) = app.path().app_data_dir() {
                crate::services::AppLogger::info(
                    "storage",
                    &format!("App data directory: {}", root.display()),
                );
            }
            if let Some(main) = app.get_webview_window("main") {
                crate::services::main_window_state::restore_main_window(&main);
            }            crate::services::AppLogger::info(
                "root",
                &format!("Soul of Waifu v{} starting.", env!("CARGO_PKG_VERSION")),
            );
            let swept = crate::services::StorageService::sweep_temp_files(
                &crate::services::StorageService::get_settings_path(),
            ) + crate::services::StorageService::sweep_temp_files(
                &crate::commands::storage::ui_kv_path(),
            );
            if swept > 0 {
                crate::services::AppLogger::info(
                    "root",
                    &format!("Removed {} leftover temp file(s) from an interrupted write.", swept),
                );
            }
            match crate::services::migration::MigrationRunner::run_on_startup() {
                out if !out.applied_steps.is_empty() => {
                    crate::services::AppLogger::info(
                        "migration",
                        &format!(
                            "Migration complete: v{} -> v{}. Snapshot: {}",
                            out.from_version,
                            out.to_version,
                            out.safety_snapshot.as_deref().unwrap_or("(none)")
                        ),
                    );
                }
                out if !out.ok => {
                    crate::services::AppLogger::error(
                        "migration",
                        &format!(
                            "Migration failed and stays pending: {}",
                            out.error.unwrap_or_default()
                        ),
                    );
                }
                _ => {}
            }
            crate::hotkey::start_companion_hotkey_listener(app.handle().clone());
            crate::commands::companion::start_companion_hit_test_loop(app.handle().clone());
            crate::commands::companion::start_foreground_hook(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_status,
            commands::logs::get_app_logs,
            commands::logs::get_logs_dir,
            commands::logs::open_logs_dir,
            commands::logs::clear_app_logs,
            commands::logs::append_frontend_log,
            commands::support::build_support_report,
            commands::support::support_build_info,
            commands::support::get_migration_plan,
            commands::support::get_migration_outcome,
            commands::support::get_consent_status,
            commands::support::accept_license_terms,
            commands::support::revoke_license_consent,
            commands::stage::load_stage_scenes_file,
            commands::stage::save_stage_scenes_file,
            commands::stage::load_stage_folders_file,
            commands::stage::save_stage_folders_file,
            commands::stage::load_stage_session_file,
            commands::stage::save_stage_session_file,
            commands::stage::delete_stage_session_file,
            commands::stage::load_all_stage_sessions,
            commands::stage::load_stage_ui,
            commands::stage::save_stage_ui,
            commands::storage::get_settings,
            commands::storage::save_settings,
            commands::storage::get_api_keys,
            commands::storage::save_api_keys,
            commands::storage::save_api_token,
            commands::storage::get_characters_index,
            commands::storage::get_character_shard,
            commands::storage::save_character_shard,
            commands::storage::read_avatar_data_url,
            commands::storage::resolve_stored_path,
            commands::storage::get_app_root_dir,
            commands::storage::get_install_root_dir,
            commands::storage::rename_character,
            commands::storage::delete_character,
            commands::storage::branch_chat,
            commands::storage::mutate_variables,
            commands::storage::delete_chat_message,
            commands::storage::append_chat_message,
            commands::storage::summarize_chat,
            commands::storage::set_message_extra,
            commands::storage::backfill_message_timestamps,
            commands::storage::set_chat_author_notes,
            commands::storage::count_tokens,
            commands::storage::count_tokens_batch,
            commands::storage::save_text_file,
            commands::storage::save_binary_file,
            commands::storage::read_text_file,
            commands::storage::read_file_base64,
            commands::storage::list_sowlive_project_files,
            commands::storage::delete_sowlive_project_file,
            commands::storage::load_ui_kv,
            commands::storage::save_ui_kv_patch,
            commands::cards::import_png_card,
            commands::cards::import_card_file,
            commands::cards::export_png_card,
            commands::cards::import_soul_stage,
            commands::cards::export_soul_stage,
            commands::cards::search_chub_cards,
            commands::cards::search_chub_tags,
            commands::cards::download_chub_card,
            commands::cards::search_botbooru_cards,
            commands::cards::search_botbooru_tags,
            commands::cards::botbooru_me,
            commands::cards::botbooru_set_show_nsfw,
            commands::cards::search_botbooru_lorebooks,
            commands::cards::download_botbooru_lorebook,
            commands::cards::import_card_from_url,
            commands::gateway::get_soul_registry,
            commands::gateway::get_lorebooks_registry,
            commands::gateway::get_scenes_registry,
            commands::gateway::download_gateway_bytes,
            commands::gateway::search_charavault,
            commands::calling::calling_selection,
            commands::calling::open_calling_window,
            commands::calling::close_calling_window,
            commands::companion::open_companion_window,
            commands::companion::close_companion_window,
            commands::companion::companion_is_open,
            commands::companion::open_companion_menu_window,
            commands::companion::close_companion_menu_window,
            commands::companion::get_companion_character,
            commands::companion::companion_menu_ready,
            commands::companion::send_companion_menu_action,
            commands::companion::companion_mask,
            commands::companion::companion_ledges,
            commands::companion::companion_menu_visible,
            commands::companion::update_companion_hitboxes,
            commands::companion::set_companion_click_through,
            commands::companion::set_companion_tray_lang,
            commands::companion::set_companion_always_on_top,
            commands::companion::set_companion_window_size,
            commands::companion::companion_get_system_info,
            commands::companion::companion_get_idle_ms,
            commands::companion::companion_get_cursor_pos,
            commands::voice::acquire_voice_owner,
            commands::voice::release_voice_owner,
            commands::audio_devices::list_audio_devices,
            commands::memory::get_memory_batch_progress,
            commands::memory::get_soul_memory,
            commands::memory::ensure_soul_memory,
            commands::memory::save_soul_memory_file,
            commands::memory::copy_soul_memory,
            commands::memory::reset_soul_memory,
            commands::memory::search_memory_episodes,
            commands::memory::forget_memory_fact,
            commands::memory::generate_diary_entry,
            commands::memory::update_soul_memory,
            commands::memory::commit_memory_update,
            commands::memory::soul_memory_snapshots,
            commands::memory::apply_soul_memory_batch,
            commands::memory::open_memory_folder,
            commands::memory::delete_soul_memory_file,
            commands::memory::create_soul_memory_topic,
            commands::memory::clear_memory_logs,
            commands::memory::save_last_prompt,
            commands::memory::rerank_lore_candidates,
            commands::memory::get_embedding_status,
            commands::memory::stage_add_npc_memory,
            commands::memory::stage_recall_npc_memory,
            commands::ambient::ambient_play,
            commands::ambient::ambient_stop,
            commands::ambient::ambient_set_volume,
            commands::ambient::ambient_set_output,
            commands::ambient::ambient_list_tracks,
            commands::ambient::ambient_get_status,
            commands::vrm::vrm_server_start,
            commands::vrm::vrm_server_stop,
            commands::vrm::vrm_server_get_status,
            commands::vrm::vrm_get_model_url,
            services::voice::voice_import,
            services::voice::voice_remove_profile,
            services::voice::device::voice_devices,
            services::voice::device::voice_benchmark,
            services::voice::device::voice_configure,
            services::voice::playback::voice_begin,
            services::voice::playback::voice_control,
            services::stt_engine::voice_confirm_speech,
            services::voice::playback::voice_drain,
            commands::tts_stt::fish_voices,
            commands::tts_stt::tts_speak,
            commands::tts_stt::tts_speak_chunk,
            commands::tts_stt::tts_concat_chunks,
            commands::tts_stt::tts_stop,
            commands::tts_stt::tts_delete_character_audio,
            commands::tts_stt::tts_delete_message_audio,
            commands::tts_stt::tts_replay_message,
            commands::tts_stt::tts_list_rvc_models,
            commands::tts_stt::tts_list_local_models,
            commands::tts_stt::tts_download_pack,
            commands::tts_stt::tts_cancel_pack_download,
            commands::tts_stt::tts_delete_pack,
            commands::tts_stt::tts_espeak_status,
            commands::tts_stt::tts_download_espeak_data,
            commands::tts_stt::stt_start_listening,
            commands::tts_stt::stt_stop_listening,
            commands::tts_stt::stt_get_audio_devices,
            commands::tts_stt::stt_binary,
            commands::tts_stt::companion_cloud_stt,
            commands::tts_stt::companion_warm,
            commands::tts_stt::companion_prepare,
            commands::tts_stt::companion_discard,
            commands::tts_stt::stt_transcribe_pcm,
            commands::tts_stt::stt_list_models,
            commands::tts_stt::stt_download_pack,
            commands::tts_stt::stt_cancel_download,
            commands::tts_stt::stt_delete_pack,
            commands::tts_stt::stt_download_vad,
            commands::tts_stt::stt_vad_status,
            commands::backup::create_backup,
            commands::backup::restore_backup,
            commands::backup::list_backups,
            commands::backup::list_safety_snapshots,
            commands::backup::inspect_pack,
            commands::backup::rollback_snapshot,
            commands::backup::delete_safety_snapshot,
            commands::backup::relaunch_app,
            commands::discord::update_discord_rpc,
            commands::discord::clear_discord_rpc,
            commands::discord::start_discord_bot,
            commands::discord::stop_discord_bot,
            commands::discord::get_discord_bot_status,
            commands::discord::get_discord_bot_config,
            commands::discord::save_discord_bot_config,
            commands::discord::get_discord_bindings,
            commands::discord::save_discord_bindings,
            commands::discord::send_discord_reply,
            commands::discord::fetch_discord_guilds,
            commands::discord::fetch_discord_channels,
            commands::discord::fetch_discord_members,
            commands::discord::get_discord_channel_history,
            commands::discord::fetch_discord_channel_messages,
            commands::discord::clear_discord_channel_history,
            commands::discord::trigger_discord_typing,
            commands::discord::send_discord_manual_message,
            commands::image::download_message_image,
            commands::image::generate_image,
            commands::image::resolve_generated_image,
            commands::image::list_generated_images,
            commands::image::delete_generated_image,
            commands::attachments::save_chat_attachment,
            commands::attachments::resolve_chat_attachment,
            commands::attachments::read_chat_attachment,
            commands::companion::get_foreground_window_title,
            commands::tools::sys_vision_tick,
            commands::tools::sys_screenshot_region,
            commands::web_bridge::toggle_web_server,
            commands::web_bridge::get_web_server_status,
            commands::web_bridge::regenerate_web_server_token,
            commands::web_bridge::open_in_browser,
            commands::web_bridge::broadcast_web_bridge_event,
            commands::server::scan_local_models,
            commands::server::start_local_server,
            commands::server::stop_local_server,
            commands::server::get_local_server_status,
            commands::server::check_local_server_health,
            commands::server::detect_gpu_vram,
            commands::server::detect_system_gpu_info,
            commands::server::list_system_gpus,
            commands::server::get_system_hardware_info,
            commands::server::probe_backend_devices,
            commands::server::run_benchmark,
            commands::engine::get_engine_versions,
            commands::engine::get_engine_status,
            commands::engine::check_engine_update,
            commands::engine::update_engine,
            commands::downloads::download_hf_model,
            commands::downloads::cancel_hf_download,
            commands::downloads::delete_local_model,
            commands::downloads::open_models_dir,
            commands::content_pack::get_content_pack_status,
            commands::content_pack::download_content_pack,
            commands::content_pack::cancel_content_pack_download,
            commands::expressions::resolve_emotion_image,
            commands::expressions::detect_emotion,
            commands::expressions::list_vrm_models,
            commands::expressions::list_sowlive_models,
            commands::expressions::delete_sowlive_model,
            commands::expressions::list_emotion_image_folders,
            commands::expressions::list_background_images,
            commands::expressions::open_visual_models_folder,
            commands::translation::translate_text,
            mcp::mcp_headers, mcp::mcp_rpc,
            commands::tools::web_search,
            commands::tools::searxng_ping,
            commands::tools::browse_web,
            commands::tools::gui_action,
            commands::tools::file_organizer,
            commands::tools::app_control,
            commands::tools::app_catalog_list,
            commands::tools::app_catalog_search,
            commands::tools::app_catalog_refresh,
            commands::tools::app_manual_add,
            commands::tools::app_manual_remove,
            commands::tools::app_manual_list,
            commands::tools::app_blocked_set,
            commands::tools::sys_time,
            commands::tools::sys_hardware,
            commands::tools::sys_vitals,
            commands::tools::sys_clipboard_read,
            commands::tools::sys_screenshot,
            commands::tools::sys_media_control,
            commands::tools::sys_open_url,
            commands::lounge::list_lounge_rooms,
            commands::lounge::get_lounge_room,
            commands::lounge::create_lounge_room,
            commands::lounge::save_lounge_room,
            commands::lounge::delete_lounge_room,
            commands::lounge::append_lounge_message,
            commands::lounge::list_lounge_messages,
            commands::lounge::edit_lounge_message,
            commands::lounge::delete_lounge_message,
            commands::lounge::clear_lounge_history,
            commands::lounge::save_lounge_summary,
            commands::lounge::get_lounge_summary,
        ])
        .on_window_event(|window, event| {
            use crate::commands::calling::{
                calling_window_event_action, restore_main_window,
                CallingWindowEventAction, CallingWindowSignal, CALLING_CLOSE_REQUEST_EVENT,
                CALLING_WINDOW_LABEL,
            };
            use crate::commands::companion::{
                companion_window_event_action, CompanionWindowEventAction,
                CompanionWindowSignal, COMPANION_CLOSE_REQUEST_EVENT,
            };
            if window.label() == "main" {
                match event {
                    tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => {
                        crate::services::main_window_state::save_throttled(window);
                    }
                    tauri::WindowEvent::CloseRequested { .. } => {
                        crate::services::main_window_state::mark_closing();
                        crate::services::main_window_state::save_now(window);
                    }
                    tauri::WindowEvent::Destroyed => {
                        crate::services::main_window_state::mark_closing();
                        let handle = window.app_handle().clone();
                        tauri::async_runtime::spawn(async move {
                            let _ =
                                crate::services::local_server::LocalServerService::stop_server()
                                    .await;
                            crate::tray::remove_companion_tray(&handle);
                            handle.exit(0);
                        });
                    }
                    _ => {}
                }
                return;
            }
            if window.label() != CALLING_WINDOW_LABEL && window.label() != "companion" {
                return;
            }
            if window.label() == "companion" {
                let csignal = match event {
                    tauri::WindowEvent::CloseRequested { .. } => CompanionWindowSignal::CloseRequested,
                    tauri::WindowEvent::Destroyed => CompanionWindowSignal::Destroyed,
                    _ => CompanionWindowSignal::Other,
                };
                if csignal == CompanionWindowSignal::Destroyed {
                    crate::commands::companion::clear_active_companion_character();
                }
                match companion_window_event_action(window.label(), csignal) {
                    CompanionWindowEventAction::AskOverlayToClose => {
                        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                            api.prevent_close();
                        }
                        let _ = window.emit(COMPANION_CLOSE_REQUEST_EVENT, serde_json::json!({}));
                        crate::services::AppLogger::info(
                            "call",
                            "Companion window close requested by the OS; asking the overlay to close.",
                        );
                    }
                    CompanionWindowEventAction::RestoreMain => {
                        if !crate::commands::companion::consume_companion_destroy_expected() {
                            crate::services::AppLogger::info(
                                "call",
                                "Companion window destroyed outside the UI; restoring the main window.",
                            );
                            crate::tray::remove_companion_tray(window.app_handle());
                            restore_main_window(window.app_handle());
                        }
                    }
                    CompanionWindowEventAction::Ignore => {}
                }
                return;
            }
            let signal = match event {
                tauri::WindowEvent::CloseRequested { .. } => CallingWindowSignal::CloseRequested,
                tauri::WindowEvent::Destroyed => CallingWindowSignal::Destroyed,
                _ => CallingWindowSignal::Other,
            };
            match calling_window_event_action(window.label(), signal) {
                CallingWindowEventAction::AskOverlayToClose => {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                    }
                    let _ = window.emit(CALLING_CLOSE_REQUEST_EVENT, serde_json::json!({}));
                    crate::services::AppLogger::info(
                        "call",
                        "Calling window close requested by the OS; asking the overlay to hang up.",
                    );
                }
                CallingWindowEventAction::RestoreMain => {
                    if !crate::commands::calling::consume_calling_destroy_expected() {
                        crate::services::AppLogger::info(
                            "call",
                            "Calling window destroyed outside the UI; restoring the main window.",
                        );
                        restore_main_window(window.app_handle());
                    }
                }
                CallingWindowEventAction::Ignore => {}
            }
        })
        .run(context)
        .expect("error while running Soul of Waifu application");
}
