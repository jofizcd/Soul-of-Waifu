use ort::ep::ExecutionProvider;
use std::sync::{OnceLock,Mutex};

#[derive(Clone,Debug,serde::Serialize,serde::Deserialize,PartialEq)]
#[serde(default)]
pub struct Options {pub tts:String,pub stt:String,pub rvc:String,pub threads:i32}
impl Default for Options {
    fn default()->Self {Self{tts:"auto".into(),stt:"auto".into(),rvc:"auto".into(),threads:2}}
}
fn config()->&'static Mutex<Options>{
    static CONFIG:OnceLock<Mutex<Options>>=OnceLock::new();
    CONFIG.get_or_init(||Mutex::new(Options::default()))
}
pub fn runtime()->Result<(),String>{
    static INIT:OnceLock<Result<(),String>>=OnceLock::new();
    INIT.get_or_init(||{
        let dll=crate::services::native_runtime::voice_cuda_dir().map(|d|d.join("onnxruntime.dll"))
            .or_else(||crate::services::embeddings::resolve_onnxruntime_lib(&[])).ok_or("ORT runtime missing")?;
        ort::init_from(dll).map_err(|e|e.to_string())?.commit();
        Ok(())
    }).clone()
}
#[tauri::command]
pub async fn voice_benchmark()->Result<serde_json::Value,String>{
    tokio::task::spawn_blocking(||{
        use crate::services::tts_engine::*;
        let id=TTS_PACKS.iter().find(|p|!matches!(p.kind,"pocket"|"component") && pack_ready(p.id) &&
           (!matches!(p.kind,"kokoro"|"piper")||locate_espeak_data().is_some())).ok_or("TTS_WEIGHTS_OR_ESPEAK_MISSING")?;
        let text=if id.lang=="ru" {"Привет! Как проходит твой день?"}else{"Hello! How is your day going?"};
        let opts=LocalSynthOpts{reference:None,output:None,sid:0,speed:1.,lang:id.lang.into()};
        let mut times=vec![];
        let mut duration=0;
        let token=crate::services::tts_cancel::begin();
        for _ in 0..5{
            let now=std::time::Instant::now();
            let (pcm,hz)=synthesize_local(id.id,text,&opts,&ChunkOpts{limit:200,pause_ms:0,max_chunks:5},token)?;
            duration=pcm.len()*1000/hz.max(1) as usize;
            times.push(now.elapsed().as_millis() as usize);
        }
        let cold=times.remove(0);
        times.sort();
        Ok(serde_json::json!({"model":id.id,"first":cold,"warm":(times[1]+times[2])/2,"audio":duration}))
    }).await.map_err(|e|e.to_string())?
}
fn providers()->Vec<String>{
    let mut list=vec!["cpu".into()];
    if runtime().is_ok(){
        if ort::ep::CUDA::default().is_available().unwrap_or(false){list.push("cuda".into())}
        if ort::ep::DirectML::default().is_available().unwrap_or(false){list.push("directml".into())}
        if ort::ep::CoreML::default().is_available().unwrap_or(false){list.push("coreml".into())}
    }
    list
}
pub fn select(kind:&str)->(String,i32){
    let c=config().lock().unwrap_or_else(|e|e.into_inner()).clone();
    let requested=match kind{"tts"=>c.tts,"stt"=>c.stt,_=>c.rvc};
    let devices=providers();
    let p=if requested=="auto" {
        "cpu".into()
    } else if devices.contains(&requested){requested}
    else {crate::services::AppLogger::warn(kind,"Requested provider not available, using CPU");"cpu".into()};
    (p,c.threads)
}

#[tauri::command]
pub fn voice_configure(mut options:Options)->Result<(),String>{
    options.threads=options.threads.clamp(1,8);
    let mut current=config().lock().map_err(|e|e.to_string())?;
    if *current!=options{
        *current=options;
        drop(current);
        crate::services::tts_engine::clear_cache();
        crate::services::stt_engine::clear_cache();
    }
    Ok(())
}
#[tauri::command]
pub fn voice_devices()->serde_json::Value{
    if !crate::services::native_runtime::sherpa_runtime_available(){return serde_json::json!({"providers":[],"error":"SHERPA_MISSING"})}
    serde_json::json!({"providers":providers(),"version":sherpa_onnx::onnxruntime_version(),
        "tts":select("tts").0,"stt":select("stt").0,"rvc":select("rvc").0,"error":runtime().err()})
}
