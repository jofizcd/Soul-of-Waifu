pub mod playback;
pub mod device;
pub mod conversion;

pub fn profile_path(id:&str)->Result<std::path::PathBuf,String>{
    let uuid=uuid::Uuid::parse_str(id).map_err(|_|"VOICE_REFERENCE_REQUIRED")?;
    Ok(crate::services::PathResolver::resolve_write(&format!("app/data/voice_profiles/{uuid}.wav")))
}

#[tauri::command]
pub fn voice_import(request:tauri::ipc::Request<'_>)->Result<String,String>{
    let tauri::ipc::InvokeBody::Raw(raw)=request.body() else{return Err("VOICE_BINARY_REQUIRED".into())};
    if !(96000..=1440000).contains(&raw.len())||raw.len()%4!=0{return Err("VOICE_REFERENCE_1_15_SECONDS".into())}
    let mut pcm:Vec<_>=raw.chunks_exact(4).map(|p|f32::from_le_bytes(p.try_into().unwrap())).collect();
    if pcm.iter().any(|x|!x.is_finite()){return Err("VOICE_REFERENCE_INVALID".into())}
    let start=pcm.iter().position(|x|x.abs()>0.01).ok_or("VOICE_REFERENCE_SILENT")?.saturating_sub(2400);
    let end=(pcm.iter().rposition(|x|x.abs()>0.01).unwrap()+2400).min(pcm.len());
    if end-start<24000{return Err("VOICE_REFERENCE_TOO_SHORT".into())}
    pcm.truncate(end);
    let id=uuid::Uuid::new_v4().to_string();
    let path=profile_path(&id)?;
    std::fs::create_dir_all(path.parent().unwrap()).map_err(|e|e.to_string())?;
    crate::commands::tts_stt::write_wav_pcm16(&path,&pcm[start..],24000).map_err(|e|e.to_string())?;
    Ok(id)
}
#[tauri::command]
pub fn voice_remove_profile(id:String)->Result<(),String>{
    std::fs::remove_file(profile_path(&id)?).map_err(|e|e.to_string())
}
