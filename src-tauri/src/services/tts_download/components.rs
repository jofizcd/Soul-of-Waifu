use super::{
    AppHandle, Arc, AtomicBool, Ordering, PathResolver, TtsDownloadService as Service,
    TtsPackStatus,
};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
};
const CUDA: &str = "voice-cuda";
use crate::services::native_runtime::{VOICE_CUDA_DIR as CUDA_DIR, VOICE_CUDA_DLLS as DLLS};
const CUDA_DOWNLOAD_MB: u64 = 2470;
const WINDOWS: bool = cfg!(all(target_os = "windows", target_arch = "x86_64"));
const RVC: [(&str, &str, &str, u64, &str, &str); 2] = [
    (
        "rvc-contentvec",
        "ContentVec",
        "contentvec.onnx",
        378550151,
        "content-vec/contentvec-f.onnx",
        "4b31ed3d95a568fab7952de923ff7f7d3d17128ea6fce69f665509d24c3156db",
    ),
    (
        "rvc-rmvpe",
        "RMVPE",
        "rmvpe.onnx",
        362003174,
        "rmvpe/rmvpe_20231006.onnx",
        "84f0586308e36157f75b77c8591bf636d6719c0c4ba95f8faf3df479e7566219",
    ),
];
const ARCHIVES: [(&str, &str, &str); 6] = [
("sherpa.tar.bz2","https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-v1.13.8-cuda-12.x-cudnn-9.x-onnxruntime1.28.2-win-x64-cuda.tar.bz2","066c5b54dbafaa1388001a9c9837ac1374dbba6d6678f193ca06aa0d8e94d8c3"),
("cudnn.zip","https://developer.download.nvidia.com/compute/cudnn/redist/cudnn/windows-x86_64/cudnn-windows-x86_64-9.10.2.21_cuda12-archive.zip","c1a4567d822ebda7373fa1f19255dff4942302de741f830160b6c7d1fb31af23"),
("cuda_cudart.zip","https://developer.download.nvidia.com/compute/cuda/redist/cuda_cudart/windows-x86_64/cuda_cudart-windows-x86_64-12.9.79-archive.zip","179e9c43b0735ffe67207b3da556eb5a0c50f3047961882b7657d3b822d34ef8"),
("libcublas.zip","https://developer.download.nvidia.com/compute/cuda/redist/libcublas/windows-x86_64/libcublas-windows-x86_64-12.9.1.4-archive.zip","d534d98b0b453a98914dbf3adf47d7e84b55037abf02f87466439e1dcef581ed"),
("libcufft.zip","https://developer.download.nvidia.com/compute/cuda/redist/libcufft/windows-x86_64/libcufft-windows-x86_64-11.4.1.4-archive.zip","f26f80bb9abff3269c548e1559e8c2b4ba58ccb8acc6095bbc6404fc962d4b80"),
("nvrtc.zip","https://developer.download.nvidia.com/compute/cuda/redist/cuda_nvrtc/windows-x86_64/cuda_nvrtc-windows-x86_64-12.9.86-archive.zip","1aa0644fa53c8ca34cdc73db17bcc73530557bdd3f582c7bfdbd7916c8b48f65"),
];

pub(super) fn known(id: &str) -> bool {
    (WINDOWS && id == CUDA) || RVC.iter().any(|r| r.0 == id)
}
fn rvc_dir() -> PathBuf {
    PathResolver::resolve_write("assets/rvc_models")
}
pub(super) fn list() -> Vec<TtsPackStatus> {
    let mut out = vec![];
    let mut add = |id: &str, label: &str, lang: &str, mb, ready: bool, size, license: &str| {
        out.push(TtsPackStatus {
            id: id.into(),
            kind: "component".into(),
            label: label.into(),
            lang: lang.into(),
            license: license.into(),
            size_approx_mb: mb,
            ready,
            have_files: ready as usize,
            total_files: 1,
            size_bytes: size,
        })
    };
    if WINDOWS {
        let installed = crate::services::native_runtime::voice_cuda_dir();
        let size = installed.iter().flat_map(|dir| DLLS.iter().filter_map(move |file|
            dir.join(file).metadata().ok().map(|m| m.len()))).sum::<u64>();
        add(
            CUDA,
            "CUDA · TTS / STT / RVC",
            "Windows x64",
            CUDA_DOWNLOAD_MB,
            installed.is_some(),
            size,
            "NVIDIA CUDA / cuDNN · Sherpa-ONNX",
        );
    }
    for (id, label, file, size, _, _) in RVC {
        let actual = rvc_dir()
            .join(file)
            .metadata()
            .map(|m| m.len())
            .unwrap_or(0);
        add(
            id,
            &format!("RVC · {label}"),
            "RVC v2",
            size.div_ceil(1048576),
            actual == size,
            actual,
            "wok000/weights_gpl",
        );
    }
    out
}
pub(super) fn delete(id: &str) -> Result<(), String> {
    let row = RVC
        .iter()
        .find(|r| r.0 == id)
        .ok_or("CUDA_RUNTIME_IN_USE")?;
    fs::remove_file(rvc_dir().join(row.2)).map_err(|e| e.to_string())?;
    crate::services::voice::conversion::clear_cache();
    Ok(())
}
struct Stage(PathBuf);
impl Drop for Stage {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn unpack(path: &Path, stage: &Path, tarball: bool) -> std::io::Result<()> {
    fn copy(name: &Path, stream: &mut impl std::io::Read, stage: &Path) -> std::io::Result<()> {
        if let Some(name) = name
            .file_name()
            .and_then(|n| n.to_str())
            .filter(|n| DLLS.contains(n))
        {
            std::io::copy(stream, &mut fs::File::create(stage.join(name))?)?;
        }
        Ok(())
    }
    if tarball {
        let decoder = bzip2::read::BzDecoder::new(fs::File::open(path)?);
        for e in tar::Archive::new(decoder).entries()? {
            let mut entry = e?;
            if entry.header().entry_type().is_file() {
                let name = entry.path()?.into_owned();
                copy(&name, &mut entry, stage)?
            }
        }
    } else {
        let mut archive = zip::ZipArchive::new(fs::File::open(path)?)?;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i)?;
            if let Some(name) = entry.enclosed_name() {
                copy(&name, &mut entry, stage)?
            }
        }
    }
    Ok(())
}
pub(super) async fn install(
    id: &str,
    app: Option<AppHandle>,
    cancel: Arc<AtomicBool>,
) -> Result<String, String> {
    let cuda = id == CUDA;
    let mut sources = vec![];
    let dest = if cuda {
        for (name, url, hash) in ARCHIVES {
            sources.push((name, url.to_owned(), hash))
        }
        PathResolver::resolve_write(CUDA_DIR)
    } else {
        let &(_, _, name, _, remote, hash) =
            RVC.iter().find(|r| r.0 == id).ok_or("TTS_PACK_UNKNOWN")?;
        sources.push((name,format!("https://huggingface.co/wok000/weights_gpl/resolve/d1b578cfcdf944dd3910786f7604754c79234b36/{remote}"),hash));
        rvc_dir().join(name)
    };
    if dest.exists() && (cuda || RVC.iter().any(|r| r.0 == id && dest.metadata().is_ok_and(|m| m.len() == r.3))) {
        return Err(format!("TTS_ALREADY_EXISTS: {}", dest.display()));
    }
    let parent = dest.parent().ok_or("TTS_PATH")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let stage = Stage(parent.join(format!(".voice-{}", uuid::Uuid::new_v4())));
    fs::create_dir(&stage.0).map_err(|e| e.to_string())?;
    for (name, url, hash) in sources {
        let path = stage.0.join(name);
        Service::fetch_url(&url, &path, id, name, &app, &cancel).await?;
        Service::emit(&app, id, name, "extracting", 0, 0, "SHA-256");
        let dir = stage.0.clone();
        let guard = tokio::task::spawn_blocking(move || -> Result<(), String> {
            let mut digest = Sha256::new();
            std::io::copy(
                &mut fs::File::open(&path).map_err(|e| e.to_string())?,
                &mut digest,
            )
            .map_err(|e| e.to_string())?;
            if format!("{:x}", digest.finalize()) != hash {
                return Err(format!("SHA256: {name}"));
            }
            if cuda {
                unpack(&path, &dir, name.ends_with(".bz2")).map_err(|e| e.to_string())?;
                fs::remove_file(path).map_err(|e| e.to_string())?
            }
            Ok(())
        })
        .await
        .map_err(|e| e.to_string())?;
        guard?;
        if cancel.load(Ordering::Relaxed) {
            return Err("TTS_CANCELLED".into());
        }
    }
    let source = if cuda {
        for name in DLLS {
            if !stage.0.join(name).metadata().is_ok_and(|m| m.is_file() && m.len() > 0) {
                return Err(format!("CUDA: {name}"));
            }
        }
        fs::write(stage.0.join("verified-v1.13.8"), "Sherpa 1.13.8").map_err(|e| e.to_string())?;
        stage.0.clone()
    } else {
        stage.0.join(dest.file_name().ok_or("TTS_PATH")?)
    };
    fs::rename(source, &dest).map_err(|e| e.to_string())?;
    Service::emit(&app, id, id, "done", 1, 1, "Installed");
    Ok(dest.to_string_lossy().into())
}
