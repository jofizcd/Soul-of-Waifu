use std::sync::{OnceLock, RwLock};
use std::time::Duration;
use serde_json::json;
pub const DISCORD_CLIENT_ID: &str = "1540392006956621876";
static SESSION_START: OnceLock<u64> = OnceLock::new();
fn get_session_start() -> u64 {
    *SESSION_START.get_or_init(|| {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs()
    })
}
#[derive(Debug, Clone)]
pub struct DiscordRpcState {
    pub state: String,
    pub details: String,
    pub char_name: Option<String>,
    pub mode: String,
}
fn get_discord_state() -> &'static RwLock<DiscordRpcState> {
    static STATE: OnceLock<RwLock<DiscordRpcState>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(DiscordRpcState {
            state: "Exploring Characters".to_string(),
            details: "Main Hub".to_string(),
            char_name: None,
            mode: "Main Hub".to_string(),
        })
    })
}
enum RpcCommand {
    SetActivity(serde_json::Value),
    Clear,
}
fn get_rpc_tx() -> &'static std::sync::mpsc::SyncSender<RpcCommand> {
    static RPC_TX: OnceLock<std::sync::mpsc::SyncSender<RpcCommand>> = OnceLock::new();
    RPC_TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::sync_channel::<RpcCommand>(32);
        std::thread::Builder::new()
            .name("discord-rpc-worker".into())
            .spawn(move || {
                run_rpc_worker_loop(rx);
            })
            .expect("Failed to spawn Discord RPC worker thread");
        tx
    })
}
fn send_ipc_packet<W: std::io::Write>(writer: &mut W, opcode: u32, payload: &serde_json::Value) -> Result<(), std::io::Error> {
    let msg = payload.to_string();
    let length = msg.len() as u32;
    let mut packet = Vec::with_capacity(8 + msg.len());
    packet.extend_from_slice(&opcode.to_le_bytes());
    packet.extend_from_slice(&length.to_le_bytes());
    packet.extend_from_slice(msg.as_bytes());
    writer.write_all(&packet)?;
    writer.flush()?;
    Ok(())
}
fn read_ipc_packet<R: std::io::Read>(reader: &mut R) -> Result<(u32, serde_json::Value), std::io::Error> {
    let mut header = [0u8; 8];
    reader.read_exact(&mut header)?;
    let op = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if len > 65536 {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidData, "IPC packet too large"));
    }
    let mut buf = vec![0u8; len];
    reader.read_exact(&mut buf)?;
    let val: serde_json::Value = serde_json::from_slice(&buf).map_err(|e| {
        std::io::Error::new(std::io::ErrorKind::InvalidData, e.to_string())
    })?;
    Ok((op, val))
}
struct RpcStream {
    #[cfg(target_os = "windows")]
    file: std::fs::File,
    #[cfg(not(target_os = "windows"))]
    stream: std::os::unix::net::UnixStream,
}
impl RpcStream {
    fn try_connect() -> Option<Self> {
        #[cfg(target_os = "windows")]
        {
            use std::fs::OpenOptions;
            let handshake = json!({
                "v": 1,
                "client_id": DISCORD_CLIENT_ID
            });
            for i in 0..10 {
                let pipe_name = format!(r"\\.\pipe\discord-ipc-{}", i);
                if let Ok(mut file) = OpenOptions::new().read(true).write(true).open(&pipe_name) {
                    if send_ipc_packet(&mut file, 0, &handshake).is_ok() {
                        if let Ok((op, _)) = read_ipc_packet(&mut file) {
                            if op == 1 || op == 0 {
                                return Some(RpcStream { file });
                            }
                        }
                    }
                }
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            let handshake = json!({
                "v": 1,
                "client_id": DISCORD_CLIENT_ID
            });
            let possible_paths = [
                std::env::var("XDG_RUNTIME_DIR").ok().map(|p| format!("{}/discord-ipc-0", p)),
                std::env::var("TMPDIR").ok().map(|p| format!("{}/discord-ipc-0", p)),
                Some("/tmp/discord-ipc-0".to_string()),
            ];
            for path_opt in possible_paths.into_iter().flatten() {
                if let Ok(mut stream) = std::os::unix::net::UnixStream::connect(&path_opt) {
                    if send_ipc_packet(&mut stream, 0, &handshake).is_ok() {
                        if let Ok((op, _)) = read_ipc_packet(&mut stream) {
                            if op == 1 || op == 0 {
                                return Some(RpcStream { stream });
                            }
                        }
                    }
                }
            }
        }
        None
    }
    fn write_frame(&mut self, payload: &serde_json::Value) -> Result<(), std::io::Error> {
        #[cfg(target_os = "windows")]
        {
            send_ipc_packet(&mut self.file, 1, payload)?;
            let _ = read_ipc_packet(&mut self.file);
            Ok(())
        }
        #[cfg(not(target_os = "windows"))]
        {
            send_ipc_packet(&mut self.stream, 1, payload)?;
            let _ = read_ipc_packet(&mut self.stream);
            Ok(())
        }
    }
}
fn run_rpc_worker_loop(rx: std::sync::mpsc::Receiver<RpcCommand>) {
    let mut current_stream: Option<RpcStream> = None;
    let mut last_activity_payload: Option<serde_json::Value> = None;
    loop {
        let cmd = match rx.recv_timeout(Duration::from_secs(15)) {
            Ok(cmd) => cmd,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                if current_stream.is_none() {
                    if let Some(ref payload) = last_activity_payload {
                        if let Some(mut stream) = RpcStream::try_connect() {
                            let _ = stream.write_frame(payload);
                            current_stream = Some(stream);
                        }
                    }
                }
                continue;
            }
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                break;
            }
        };
        match cmd {
            RpcCommand::SetActivity(payload) => {
                last_activity_payload = Some(payload.clone());
                let mut sent = false;
                if let Some(ref mut stream) = current_stream {
                    if stream.write_frame(&payload).is_ok() {
                        sent = true;
                    } else {
                        current_stream = None;
                    }
                }
                if !sent {
                    if let Some(mut stream) = RpcStream::try_connect() {
                        let _ = stream.write_frame(&payload);
                        current_stream = Some(stream);
                    }
                }
            }
            RpcCommand::Clear => {
                last_activity_payload = None;
                if let Some(ref mut stream) = current_stream {
                    let clear_payload = json!({
                        "cmd": "SET_ACTIVITY",
                        "args": {
                            "pid": std::process::id(),
                            "activity": serde_json::Value::Null
                        },
                        "nonce": uuid::Uuid::new_v4().to_string()
                    });
                    let _ = stream.write_frame(&clear_payload);
                }
                current_stream = None;
            }
        }
    }
}
pub struct DiscordRpcService;
impl DiscordRpcService {
    pub fn sanitize_presence_for_privacy(mode: &str) -> (&'static str, &'static str, &'static str) {
        let norm = mode.trim().to_lowercase();
        if norm.contains("voice") || norm.contains("call") || norm.contains("system") {
            ("Voice Call in Progress", "Soul of Waifu System", "Soul of Waifu System")
        } else if norm.contains("chat") {
            ("In Roleplay", "Single Chat", "Single Chat")
        } else if norm.contains("stage") {
            ("Playing TTRPG Story", "Soul Stage", "Soul Stage")
        } else if norm.contains("companion") {
            ("Desktop Companion Active", "Soul Companion", "Soul Companion")
        } else if norm.contains("aistudio") || norm.contains("ai_studio") {
            ("AI Character Synthesis", "RP AI Studio", "RP AI Studio")
        } else if norm.contains("character") {
            ("Authoring Character Profile", "Character Editor", "Character Editor")
        } else if norm.contains("persona") {
            ("Customizing User Persona", "User Personas", "User Personas")
        } else if norm.contains("prompt") {
            ("Refining System Prompts", "Prompt Presets", "Prompt Presets")
        } else if norm.contains("image") || norm.contains("imagegen") {
            ("Configuring Image Generation", "Image Studio", "Image Studio")
        } else if norm.contains("discord") {
            ("Configuring Discord Gateway", "Discord Gateway", "Discord Gateway")
        } else if norm.contains("creator") || norm.contains("studio") || norm.contains("create") || norm.contains("editor") {
            ("Crafting RP Content", "RP Editors", "RP Editors")
        } else if norm.contains("model") {
            ("Browsing local models", "Models Hub", "Models Hub")
        } else if norm.contains("gateway") {
            ("Exploring Community Creations", "Soul Hub", "Soul Hub")
        } else if norm.contains("lorebook") || norm.contains("codex") {
            ("Writing World Codex", "World Lorebooks", "World Lorebooks")
        } else if norm.contains("setting") {
            ("Configuring Application", "Settings", "Settings")
        } else {
            ("Browsing Character Collection", "Main Hub", "Main Hub")
        }
    }
    pub fn clamp_text(s: &str, max_len: usize) -> String {
        let clean: String = s.chars().filter(|c| !c.is_control()).collect();
        if clean.chars().count() > max_len {
            clean.chars().take(max_len).collect()
        } else {
            clean
        }
    }
    pub fn update_presence(
        state: &str,
        details: &str,
        _char_name: Option<&str>,
        mode: Option<&str>,
    ) -> Result<(), String> {
        if let Some(m) = mode {
            let m_lower = m.trim().to_lowercase();
            if m_lower == "disabled" || m_lower == "off" || m_lower == "none" || m_lower == "clear" {
                return Self::clear_presence();
            }
        }
        if state.trim().is_empty() && details.trim().is_empty() {
            return Self::clear_presence();
        }
        let (safe_state, safe_details, large_text) = if let Some(m) = mode {
            let (st, det, lt) = Self::sanitize_presence_for_privacy(m);
            (st.to_string(), det.to_string(), lt.to_string())
        } else {
            (Self::clamp_text(state, 127), Self::clamp_text(details, 127), "Soul of Waifu".to_string())
        };
        {
            let mut st = get_discord_state().write().map_err(|e| e.to_string())?;
            st.state = safe_state.clone();
            st.details = safe_details.clone();
            st.char_name = None;
            st.mode = mode.unwrap_or("Main Hub").to_string();
        }
        let payload = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": {
                    "state": safe_state,
                    "details": safe_details,
                    "timestamps": {
                        "start": get_session_start()
                    },
                    "assets": {
                        "large_image": "logotype",
                        "large_text": large_text,
                    },
                    "buttons": [
                        {
                            "label": "Get Soul of Waifu",
                            "url": "https://github.com/jofizcd/Soul-of-Waifu"
                        }
                    ]
                }
            },
            "nonce": uuid::Uuid::new_v4().to_string()
        });
        let _ = get_rpc_tx().try_send(RpcCommand::SetActivity(payload));
        Ok(())
    }
    pub fn clear_presence() -> Result<(), String> {
        {
            if let Ok(mut st) = get_discord_state().write() {
                st.state = String::new();
                st.details = String::new();
                st.char_name = None;
                st.mode = "disabled".to_string();
            }
        }
        let _ = get_rpc_tx().try_send(RpcCommand::Clear);
        Ok(())
    }
    pub fn get_current_presence() -> Result<(String, String, Option<String>), String> {
        let st = get_discord_state().read().map_err(|e| e.to_string())?;
        Ok((st.state.clone(), st.details.clone(), st.char_name.clone()))
    }
}
