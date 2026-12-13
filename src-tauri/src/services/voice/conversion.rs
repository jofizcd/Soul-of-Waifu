use crate::{
    models::{RvcModelInfo, RvcParams},
    services::{tts_engine::resample_linear, PathResolver},
};
use ort::{session::Session, value::Tensor};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};
type Error = Box<dyn std::error::Error>;
struct Chain {
    key: String,
    features: Session,
    pitch: Session,
    generator: Session,
    bank: Index,
    rate: i32,
}
static CACHE: Mutex<Option<Chain>> = Mutex::new(None);
pub fn clear_cache() { if let Ok(mut cache) = CACHE.lock() { *cache = None; } }
fn root() -> PathBuf {
    PathResolver::resolve_owned("assets/rvc_models")
}
fn ext(p: &Path, e: &str) -> bool {
    p.extension()
        .and_then(|x| x.to_str())
        .is_some_and(|x| x.eq_ignore_ascii_case(e))
}
fn scan(dir: &Path, out: &mut Vec<RvcModelInfo>, nested: bool) {
    let Ok(entries) = dir.read_dir() else { return };
    let mut files = vec![];
    for entry in entries.flatten() {
        let Ok(t) = entry.file_type() else { continue };
        if t.is_dir() && !nested {
            scan(&entry.path(), out, true)
        }
        if t.is_file() {
            files.push(entry.path())
        }
    }
    files.sort();
    let weights: Vec<_> = files.iter().filter(|p| ext(p, "pth")).collect();
    let indices: Vec<_> = files
        .iter()
        .filter(|p| {
            ext(p, "index")
                && !p
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .to_lowercase()
                    .starts_with("trained_")
        })
        .collect();
    let mut models = weights.clone();
    let onnx = dir.join("model.onnx");
    if nested && onnx.is_file() && dir.join("voice.json").is_file() {
        models.push(&onnx)
    }
    for model in models {
        let name = model.file_stem().unwrap().to_string_lossy();
        let index = indices
            .iter()
            .copied()
            .find(|i| i.file_stem() == model.file_stem())
            .or_else(|| {
                indices.iter().copied().find(|i| {
                    i.file_stem()
                        .unwrap()
                        .to_string_lossy()
                        .to_lowercase()
                        .ends_with(&format!("_{}_v2", name.to_lowercase()))
                })
            })
            .or_else(|| {
                if indices.len() == 1 && (nested || weights.len() == 1) {
                    Some(indices[0])
                } else {
                    None
                }
            });
        let id = if model == &onnx {
            dir.file_name().unwrap().to_string_lossy().into_owned()
        } else {
            model
                .strip_prefix(root())
                .unwrap_or(model)
                .to_string_lossy()
                .replace('\\', "/")
        };
        let legacy = dir.join("features.f32");
        let index = index.or_else(|| (model == &onnx && legacy.is_file()).then_some(&legacy));
        out.push(RvcModelInfo {
            name: id.clone(),
            id,
            pth_path: model.to_string_lossy().into(),
            index_path: index.map(|p| p.to_string_lossy().into()),
        });
    }
}
pub fn catalog() -> Vec<RvcModelInfo> {
    let mut out = vec![];
    scan(&root(), &mut out, false);
    out.sort_by(|a, b| a.id.cmp(&b.id));
    out
}
#[derive(Default)]
struct Index {
    centers: Vec<f32>,
    rows: Vec<f32>,
    ranges: Vec<std::ops::Range<usize>>,
}
impl Index {
    fn nearest(&self, frame: &[f32]) -> Option<&[f32]> {
        if self.centers.is_empty() {
            return nearest(frame, &self.rows);
        }
        let i = self
            .centers
            .chunks_exact(768)
            .enumerate()
            .filter(|(i, _)| !self.ranges[*i].is_empty())
            .min_by_key(|(_, c)| {
                c.iter()
                    .zip(frame)
                    .map(|(x, y)| (x - y) * (x - y))
                    .sum::<f32>()
                    .to_bits()
            })?
            .0;
        nearest(frame, &self.rows[self.ranges[i].clone()])
    }
    fn parse(bytes: &[u8], raw: bool) -> Result<Self, Error> {
        fn num(b: &[u8], at: usize) -> Result<usize, Error> {
            Ok(usize::try_from(u64::from_le_bytes(
                b.get(at..at + 8).ok_or("RVC_INDEX_SHORT")?.try_into()?,
            ))?)
        }
        fn floats(b: &[u8]) -> Result<Vec<f32>, Error> {
            if b.len() % 3072 != 0 {
                return Err("RVC_INDEX_SHAPE".into());
            }
            let v: Vec<_> = b
                .chunks_exact(4)
                .map(|b| f32::from_le_bytes(b.try_into().unwrap()))
                .collect();
            if v.iter().any(|x| !x.is_finite()) {
                return Err("RVC_INDEX_FINITE".into());
            }
            Ok(v)
        }
        if raw && !bytes.is_empty() {
            return Ok(Self {
                rows: floats(bytes)?,
                ..Self::default()
            });
        }
        if bytes.get(4..8) != Some(&768u32.to_le_bytes()[..]) {
            return Err("RVC_INDEX_DIM".into());
        }
        let total = num(bytes, 8)?;
        if total == 0 || total > bytes.len() / 3072 {
            return Err("RVC_INDEX_COUNT".into());
        }
        if bytes.starts_with(b"IxF2") && bytes.len() == 45 + total * 3072 {
            return Ok(Self {
                rows: floats(&bytes[45..])?,
                ..Self::default()
            });
        }
        let n = num(bytes, 37)?;
        if !bytes.starts_with(b"IwFl")
            || n == 0
            || n > bytes.len() / 3072
            || bytes.get(53..57) != Some(b"IxF2")
        {
            return Err("RVC_INDEX_IVFFLAT".into());
        }
        let end = 98 + n * 3072;
        let centers = floats(bytes.get(98..end).ok_or("RVC_INDEX_CENTERS")?)?;
        let tail = &bytes[end..];
        let b = &tail[tail
            .windows(4)
            .position(|w| w == b"ilar")
            .ok_or("RVC_INDEX_LISTS")?..];
        if num(b, 4)? != n || num(b, 12)? != 3072 {
            return Err("RVC_INDEX_SIZE".into());
        }
        let count = num(b, 24)?;
        let mut sizes = vec![0; n];
        match &b[20..24] {
            b"full" if count == n => {
                for (i, size) in sizes.iter_mut().enumerate() {
                    *size = num(b, 32 + i * 8)?
                }
            }
            b"sprs" if count % 2 == 0 && count <= 2 * n => {
                for i in 0..count / 2 {
                    *sizes.get_mut(num(b, 32 + i * 16)?).ok_or("RVC_INDEX_ID")? =
                        num(b, 40 + i * 16)?
                }
            }
            _ => return Err("RVC_INDEX_TABLE".into()),
        }
        let mut at = 32 + count * 8;
        let mut rows = vec![];
        let mut ranges = vec![];
        for size in sizes {
            if size > total {
                return Err("RVC_INDEX_SIZE".into());
            }
            let start = rows.len();
            rows.extend(floats(
                b.get(at..at + size * 3072).ok_or("RVC_INDEX_DATA")?,
            )?);
            ranges.push(start..rows.len());
            at += size * 3080;
        }
        if rows.len() != total * 768 || at != b.len() {
            return Err("RVC_INDEX_LENGTH".into());
        }
        Ok(Self {
            centers,
            rows,
            ranges,
        })
    }
}
fn load(path: &Path, provider: &str, threads: i32) -> Result<Session, Error> {
    session(provider, threads)?
        .commit_from_file(path)
        .map_err(Into::into)
}
fn session(provider: &str, threads: i32) -> Result<ort::session::builder::SessionBuilder, Error> {
    let mut builder = Session::builder()?.with_intra_threads(threads as usize)?;
    let ep = match provider {
        "cuda" => Some(ort::ep::CUDA::default().build()),
        "directml" => Some(ort::ep::DirectML::default().build()),
        "coreml" => Some(ort::ep::CoreML::default().build()),
        _ => None,
    };
    if let Some(ep) = ep {
        builder = builder.with_execution_providers([ep.error_on_failure()])?;
    }
    Ok(builder)
}
fn width(session: &Session) -> usize {
    session
        .inputs()
        .first()
        .and_then(|i| i.dtype().tensor_shape())
        .map_or(0, |s| s.len())
}
fn infer(session: &mut Session, wave: &[f32]) -> Result<(Vec<i64>, Vec<f32>), Error> {
    let shape = match width(session) {
        1 => vec![wave.len()],
        2 => vec![1, wave.len()],
        3 => vec![1, 1, wave.len()],
        _ => return Err("RVC_INPUT_RANK".into()),
    };
    let x = Tensor::from_array((shape, wave.to_vec()))?;
    let outputs = match session.inputs().len() {
        1 => session.run(ort::inputs![x])?,
        2 => session.run(ort::inputs![
            x,
            Tensor::from_array(([1usize], vec![0.03f32]))?
        ])?,
        _ => return Err("RVC_ENCODER_SIGNATURE".into()),
    };
    let index = outputs
        .iter()
        .position(|(_, t)| {
            t.try_extract_tensor::<f32>()
                .is_ok_and(|(shape, _)| shape.len() == 3 && shape[2] == 768)
        })
        .unwrap_or(0);
    let (dims, y) = outputs[index].try_extract_tensor::<f32>()?;
    if y.is_empty() || y.iter().any(|v| !v.is_finite()) {
        return Err("RVC_ENCODER_OUTPUT".into());
    }
    Ok((dims.to_vec(), y.to_vec()))
}
fn coarse(f: f32) -> i64 {
    let mel = |hz: f32| (1. + hz / 700.).ln();
    (1. + 254. * (mel(f) - mel(50.)) / (mel(1100.) - mel(50.)))
        .round()
        .clamp(1., 255.) as i64
}
fn nearest<'a>(frame: &[f32], bank: &'a [f32]) -> Option<&'a [f32]> {
    let dist = |v: &[f32]| {
        v.iter()
            .zip(frame)
            .map(|(x, y)| (x - y) * (x - y))
            .sum::<f32>()
    };
    bank.chunks_exact(768)
        .map(|row| (dist(row), row))
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, r)| r)
}
impl Chain {
    fn new(voice: &RvcModelInfo, key: String, provider: &str, threads: i32) -> Result<Self, Error> {
        #[derive(serde::Deserialize)]
        struct Manifest {
            version: u8,
            sample_rate: i32,
        }
        let model = Path::new(&voice.pth_path);
        let base = root();
        let bank = if let Some(file) = &voice.index_path {
            if std::fs::metadata(file)?.len() > 512 * 1024 * 1024 {
                return Err("RVC_INDEX_LIMIT".into());
            }
            Index::parse(&std::fs::read(file)?, ext(Path::new(file), "f32"))?
        } else {
            Index::default()
        };
        let (m, generator) = if ext(model, "pth") {
            if model.metadata()?.len() > 256 * 1024 * 1024 {
                return Err("RVC_PTH_LIMIT".into());
            }
            let options = vc_convert::ConvertOptions {
                export_mode: vc_convert::ExportMode::Webui,
                ..Default::default()
            };
            let output = vc_convert::pth_to_onnx(&std::fs::read(model)?, &options, &mut |_| {})
                .map_err(|e| format!("RVC_PTH: {e}"))?;
            if !matches!(output.version, vc_convert::RvcVersion::V2) {
                return Err("RVC_V2_REQUIRED".into());
            }
            let generator = session(provider, threads)?.commit_from_memory(&output.onnx_bytes)?;
            if generator.inputs().len() != 6 {
                return Err("RVC_F0_REQUIRED".into());
            }
            (
                Manifest {
                    version: 2,
                    sample_rate: output.sample_rate as i32,
                },
                generator,
            )
        } else {
            let m: Manifest =
                serde_json::from_slice(&std::fs::read(model.with_file_name("voice.json"))?)?;
            (m, load(model, provider, threads)?)
        };
        if m.version != 2 || ![32000, 40000, 48000].contains(&m.sample_rate) {
            return Err("RVC_MANIFEST".into());
        }
        Ok(Self {
            key,
            rate: m.sample_rate,
            bank,
            features: load(&base.join("contentvec.onnx"), provider, threads)?,
            pitch: load(&base.join("rmvpe.onnx"), provider, threads)?,
            generator,
        })
    }
    fn process(&mut self, pcm: &[f32], rate: i32, p: &RvcParams) -> Result<Vec<f32>, Error> {
        let samples = resample_linear(pcm, rate, 16000);
        const PAD: usize = 1600;
        let mut wave = vec![0.; PAD];
        wave.extend_from_slice(&samples);
        wave.resize((wave.len() + PAD).div_ceil(160) * 160, 0.);
        let (shape, features) = infer(&mut self.features, &wave)?;
        if shape.len() != 3 || shape[0] != 1 || shape[2] != 768 {
            return Err(format!("RVC_V2_FEATURES {shape:?}").into());
        }
        let (_, mut f0) = infer(&mut self.pitch, &wave)?;
        let n = (features.len() / 768 * 2).min(wave.len() / 160);
        if n < 2 || f0.len().abs_diff(n) > 8 {
            return Err(format!("RVC_F0_SHAPE {} vs {n}", f0.len()).into());
        }
        f0.resize(n, 0.);
        let transpose = 2f32.powf(p.f0up_key as f32 / 12.);
        let mut phones = Vec::with_capacity(n * 768);
        for (i, frame) in features.chunks_exact(768).enumerate() {
            let similar = if p.index_rate > 0. {
                self.bank.nearest(frame)
            } else {
                None
            };
            for j in i * 2..(i * 2 + 2).min(n) {
                f0[j] = (f0[j] * transpose).clamp(0., 2000.);
                let mix = p.index_rate
                    * if f0[j] < 1. && p.protect < 0.5 {
                        p.protect
                    } else {
                        1.
                    };
                if let Some(row) = similar {
                    phones.extend(frame.iter().zip(row).map(|(x, y)| x + (y - x) * mix))
                } else {
                    phones.extend_from_slice(frame)
                }
            }
        }
        let feats = Tensor::from_array(([1, n, 768], phones))?;
        let lengths = Tensor::from_array(([1usize], vec![n as i64]))?;
        let pitch =
            Tensor::from_array(([1, n], f0.iter().copied().map(coarse).collect::<Vec<_>>()))?;
        let hz = Tensor::from_array(([1, n], f0))?;
        let sid = Tensor::from_array(([1usize], vec![0i64]))?;
        let out = match self.generator.inputs().len() {
            5 => self
                .generator
                .run(ort::inputs![feats, lengths, pitch, hz, sid])?,
            6 => {
                let mut seed = 1234567u32;
                let channels = self.generator.inputs()[5]
                    .dtype()
                    .tensor_shape()
                    .and_then(|shape| shape.get(1))
                    .copied()
                    .unwrap_or(-1);
                let channels = match channels {
                    -1 => 192,
                    1..=1024 => channels as usize,
                    _ => return Err("RVC_NOISE_DIM".into()),
                };
                let noise = (0..channels * n)
                    .map(|_| {
                        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                        (seed as f32 / u32::MAX as f32 - 0.5) * 1.5
                    })
                    .collect::<Vec<_>>();
                let rnd = Tensor::from_array(([1, channels, n], noise))?;
                self.generator
                    .run(ort::inputs![feats, lengths, pitch, hz, sid, rnd])?
            }
            _ => return Err("RVC_GENERATOR_SIGNATURE".into()),
        };
        let (_, y) = out[0].try_extract_tensor::<f32>()?;
        let offset = self.rate as usize / 10;
        let end = offset + samples.len() * self.rate as usize / 16000;
        if y.len() < end || y.len().abs_diff(n * self.rate as usize / 100) > self.rate as usize / 20
        {
            return Err("RVC_AUDIO_SHAPE".into());
        }
        let mut result = y[offset..end].to_vec();
        let peak = result.iter().fold(0f32, |a, x| a.max(x.abs()));
        if peak < 0.00001 || result.iter().any(|x| !x.is_finite()) {
            return Err("RVC_INVALID_AUDIO".into());
        }
        if peak > 0.98 {
            for x in &mut result {
                *x *= 0.98 / peak
            }
        }
        Ok(result)
    }
}
pub fn convert(
    id: &str,
    pcm: &[f32],
    rate: i32,
    params: &RvcParams,
) -> Result<(Vec<f32>, i32), Error> {
    if rate <= 0 || pcm.is_empty() || pcm.len() > rate as usize * 90 {
        return Err("RVC_DURATION".into());
    }
    let voice = catalog()
        .into_iter()
        .find(|m| m.id == id)
        .ok_or("RVC_MODEL_MISSING")?;
    let mut voice = voice;
    if params.index_rate <= 0. {
        voice.index_path = None;
    }
    super::device::runtime()?;
    let (provider, threads) = super::device::select("rvc");
    let key = format!(
        "{id}:{provider}:{threads}:{:?}:{:?}",
        voice.index_path,
        [Some(&voice.pth_path), voice.index_path.as_ref()]
            .map(|p| p.and_then(|f| std::fs::metadata(f).ok()?.modified().ok()))
    );
    let mut lock = CACHE.lock().map_err(|_| "RVC_CACHE")?;
    if lock.as_ref().map(|m| &m.key) != Some(&key) {
        *lock = None;
        *lock = Some(match Chain::new(&voice, key.clone(), &provider, threads) {
            Ok(m) => m,
            Err(e) if provider != "cpu" => {
                crate::services::AppLogger::warn(
                    "rvc",
                    &format!("Provider failed: {e}, switching to CPU"),
                );
                Chain::new(&voice, key, "cpu", threads)?
            }
            Err(e) => return Err(e),
        });
    }
    let chain = lock.as_mut().unwrap();
    Ok((chain.process(pcm, rate, params)?, chain.rate))
}
