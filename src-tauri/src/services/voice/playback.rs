use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use std::sync::{Arc, Mutex, atomic::{AtomicU32,AtomicUsize,AtomicBool, Ordering::*}};
use std::time::{Duration,Instant};
use crate::services::tts_engine::resample_linear;

static ACTIVE: Mutex<Option<Arc<Session>>> = Mutex::new(None);

pub struct Session {
    id:String,
    rate:u32,
    gain:f32,
    ducked:AtomicBool,
    ring:Vec<AtomicU32>,
    read:AtomicUsize,
    write:AtomicUsize,
    paused:AtomicBool,
    cancelled:AtomicBool,
    closing:AtomicBool,
    running:AtomicBool,
    underflows:AtomicUsize,
    level:AtomicU32,
    start:Instant,
    first:AtomicUsize,
    signal:AtomicUsize,
    received:AtomicUsize,
    producer:Mutex<()>,
    streamed:AtomicUsize,
}

impl Session {
    fn new(id:String,rate:u32,gain:f32)->Self {
        Self{id,rate,gain,ducked:AtomicBool::new(false),ring:(0..rate*3).map(|_|AtomicU32::new(0)).collect(),
            read:0.into(),write:0.into(),paused:false.into(),cancelled:false.into(),
            closing:false.into(),running:false.into(),underflows:0.into(),
            level:0.into(),start:Instant::now(),first:0.into(),signal:0.into(),received:0.into(),producer:Mutex::new(()),streamed:0.into()}
    }

    fn render<T:cpal::Sample + cpal::FromSample<f32>>(&self, out:&mut [T],channels:usize){
        out.fill(T::EQUILIBRIUM);
        self.level.store(0,Relaxed);
        if self.cancelled.load(Acquire)||self.paused.load(Acquire){return}
        let mut r=self.read.load(Relaxed);
        let w=self.write.load(Acquire);
        let target=(self.rate as usize)*(100+50*self.underflows.load(Relaxed).min(5))/1000;
        if !self.running.load(Relaxed) {
            if w==r || (w-r<target && !self.closing.load(Acquire)){return}
            self.running.store(true,Relaxed);
        }
        let gain = if self.ducked.load(Acquire) { self.gain * 0.22 } else { self.gain };
        let mut peak=0f32;
        for frame in out.chunks_exact_mut(channels) {
            if r==w {
                if !self.closing.load(Acquire){self.underflows.fetch_add(1,Relaxed);}
                self.running.store(false,Relaxed);
                break
            }
            let x=f32::from_bits(self.ring[r%self.ring.len()].load(Relaxed))*gain;
            peak=peak.max(x.abs());
            frame.fill(T::from_sample(x.clamp(-1.,1.)));
            r+=1;
        }
        if peak>0.001 && self.signal.load(Relaxed)==0 {
            self.signal.store(self.start.elapsed().as_millis() as usize+1,Relaxed);
        }
        if r>0 && self.first.load(Relaxed)==0 {
            self.first.store(self.start.elapsed().as_millis() as usize+1,Relaxed);
        }
        self.read.store(r,Release);
        self.level.store(peak.to_bits(),Relaxed);
    }

    pub fn streamed(&self)->usize { self.streamed.load(Acquire) }
    pub fn publish(&self,pcm:&[f32],rate:i32)->bool{
        if self.push(pcm,rate).is_err(){return false}
        self.streamed.fetch_add(pcm.len(),Release);
        true
    }
    pub fn push(&self,pcm:&[f32],rate:i32)->Result<(),String>{
        if !pcm.is_empty() && self.received.load(Relaxed)==0 {
            self.received.store(self.start.elapsed().as_millis() as usize+1,Relaxed);
        }
        let _guard=self.producer.lock().map_err(|e|e.to_string())?;
        let samples=resample_linear(pcm,rate,self.rate as i32);
        let mut pos=0;
        let mut last=Instant::now();
        while pos<samples.len(){
            if self.cancelled.load(Acquire)||self.closing.load(Acquire){return Err("VOICE_CANCELLED".into())}
            let w=self.write.load(Relaxed);
            let free=self.ring.len()-(w-self.read.load(Acquire));
            if free==0{
                if self.paused.load(Acquire){last=Instant::now()}
                if last.elapsed()>Duration::from_secs(5){return Err("VOICE_OUTPUT_STALLED".into())}
                std::thread::sleep(Duration::from_millis(5));
                continue
            }
            let n=free.min(samples.len()-pos);
            for (i,x) in samples[pos..pos+n].iter().enumerate(){
                self.ring[(w+i)%self.ring.len()].store(x.to_bits(),Relaxed);
            }
            pos+=n;
            self.write.store(w+n,Release);
            last=Instant::now();
        }
        Ok(())
    }
    fn stats(&self)->Stats{
        let r=self.read.load(Acquire);
        let w=self.write.load(Acquire);
        let start = r.saturating_sub(self.rate as usize / 25).max(w.saturating_sub(self.ring.len()));
        let mut crossings = 0;
        let mut previous = 0.0;
        for i in start..r {
            let sample = f32::from_bits(self.ring[i % self.ring.len()].load(Relaxed));
            if i > start && (sample < 0.0) != (previous < 0.0) { crossings += 1; }
            previous = sample;
        }
        let hz = crossings as f32 * self.rate as f32 / (2 * (r - start).max(1)) as f32;
        Stats{signal_ms:self.signal.load(Relaxed).checked_sub(1),received_ms:self.received.load(Relaxed).checked_sub(1),played:r,voice_hz:hz,queued_ms:(w-r)*1000/self.rate as usize,level:f32::from_bits(self.level.load(Relaxed)),
          gaps:self.underflows.load(Relaxed),first_ms:self.first.load(Relaxed).saturating_sub(1),
          paused:self.paused.load(Relaxed),active:self.running.load(Relaxed)&&!self.paused.load(Relaxed)}
    }
}

#[derive(serde::Serialize)]
pub struct Stats{signal_ms:Option<usize>,received_ms:Option<usize>,played:usize,voice_hz:f32,queued_ms:usize,level:f32,gaps:usize,first_ms:usize,paused:bool,active:bool}

fn open(id:String,device:String,volume:f32)->Result<(Arc<Session>,cpal::Stream),String>{
    let host=cpal::default_host();
    let dev=if device=="default" || device.is_empty(){host.default_output_device()}else{
        let key=device.strip_prefix("output:").unwrap_or(&device);
        host.output_devices().map_err(|e|e.to_string())?.find(|d|d.id().is_ok_and(|i|i.to_string()==key))
    }.ok_or("VOICE_OUTPUT_UNAVAILABLE")?;
    let cfg=dev.default_output_config().map_err(|e|e.to_string())?;
    let ch=cfg.channels() as usize;
    let s=Arc::new(Session::new(id,cfg.sample_rate(),volume.clamp(0.,1.)));
    let reader=s.clone();
    let fail=s.clone();
    let error=move |_:cpal::StreamError|{fail.cancelled.store(true,Release);};
    macro_rules! build {($ty:ty)=>{dev.build_output_stream(&cfg.config(),move |out:&mut [$ty],_|reader.render(out,ch),error,None)};}
    let stream=match cfg.sample_format(){
        cpal::SampleFormat::F32=>build!(f32),
        cpal::SampleFormat::I16=>build!(i16),
        cpal::SampleFormat::U16=>build!(u16),
        cpal::SampleFormat::I32=>build!(i32),
        _=>return Err("VOICE_OUTPUT_FORMAT".into()),
    }.map_err(|e|e.to_string())?;
    stream.play().map_err(|e|e.to_string())?;
    Ok((s,stream))
}

#[tauri::command]
pub async fn voice_begin(id:String,device:String,volume:f32)->Result<(),String>{
    let (tx,rx)=tokio::sync::oneshot::channel();
    std::thread::Builder::new().name("voice-output".into()).spawn(move || {
        let (s,_stream)=match open(id,device,volume){
            Ok(pair)=>pair,
            Err(e)=>{let _=tx.send(Err(e));return}
        };
        if tx.send(Ok(s.clone())).is_err(){return}
        while !s.cancelled.load(Acquire) {
            std::thread::sleep(Duration::from_millis(15));
        }
    }).map_err(|e|e.to_string())?;
    let s=rx.await.map_err(|e|e.to_string())??;
    let mut slot=ACTIVE.lock().map_err(|e|e.to_string())?;
    if slot.as_ref().is_some_and(|old|!old.cancelled.load(Acquire)){
        s.cancelled.store(true,Release);
        return Err("VOICE_OUTPUT_BUSY".into())
    }
    *slot=Some(s);
    Ok(())
}

pub fn current(id:&str)->Result<Arc<Session>,String>{
    ACTIVE.lock().map_err(|e|e.to_string())?.as_ref()
        .filter(|s|s.id==id && !s.cancelled.load(Acquire)).cloned().ok_or("VOICE_CANCELLED".into())
}

#[tauri::command]
pub fn voice_control(id:String,action:String)->Result<Stats,String>{
    let s=current(&id)?;
    match action.as_str(){
        "pause"=>s.paused.store(true,Release),
        "resume"=>s.paused.store(false,Release),
        "cancel"=>s.cancelled.store(true,Release),
        "duck"=>s.ducked.store(true,Release),
        "restore"=>s.ducked.store(false,Release),
        "status"=>{},
        _=>return Err("VOICE_UNKNOWN_ACTION".into())
    }
    Ok(s.stats())
}

#[tauri::command]
pub async fn voice_drain(id:String)->Result<Stats,String>{
    let s=current(&id)?;
    s.closing.store(true,Release);
    let mut last=Instant::now();
    let mut r=s.read.load(Acquire);
    while r<s.write.load(Acquire) {
        if s.cancelled.load(Acquire){return Err("VOICE_CANCELLED".into())}
        tokio::time::sleep(Duration::from_millis(10)).await;
        let next=s.read.load(Acquire);
        if next!=r || s.paused.load(Acquire){last=Instant::now()}
        if last.elapsed()>Duration::from_secs(5){
            s.cancelled.store(true,Release);
            return Err("VOICE_OUTPUT_STALLED".into())
        }
        r=next;
    }
    tokio::time::sleep(Duration::from_millis(75)).await;
    s.cancelled.store(true,Release);
    Ok(s.stats())
}
