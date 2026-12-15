#[cfg(windows)]
use std::path::Path;
use std::path::PathBuf;
fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe().ok()?.parent().map(|p| p.to_path_buf())
}
pub fn sherpa_runtime_dir_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "sherpa-onnx-win-x64-shared"
    } else if cfg!(target_os = "macos") {
        if cfg!(target_arch = "aarch64") {
            "sherpa-onnx-osx-arm64-shared"
        } else {
            "sherpa-onnx-osx-x64-shared"
        }
    } else if cfg!(target_arch = "aarch64") {
        "sherpa-onnx-linux-aarch64-shared"
    } else {
        "sherpa-onnx-linux-x64-shared"
    }
}
pub fn sherpa_lib_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "sherpa-onnx-c-api.dll"
    } else if cfg!(target_os = "macos") {
        "libsherpa-onnx-c-api.dylib"
    } else {
        "libsherpa-onnx-c-api.so"
    }
}
pub const VOICE_CUDA_DIR: &str = "app/utils/sherpa-onnx-win-x64-cuda-portable";
pub const VOICE_CUDA_DLLS: &[&str] = &[
    "cublas64_12.dll",
    "cublasLt64_12.dll",
    "cufft64_11.dll",
    "nvrtc64_120_0.dll",
    "nvrtc-builtins64_129.dll",
    "cudart64_12.dll",
    "cudnn64_9.dll",
    "cudnn_adv64_9.dll",
    "cudnn_cnn64_9.dll",
    "cudnn_engines_precompiled64_9.dll",
    "cudnn_engines_runtime_compiled64_9.dll",
    "cudnn_graph64_9.dll",
    "cudnn_heuristic64_9.dll",
    "cudnn_ops64_9.dll",
    "onnxruntime.dll",
    "onnxruntime_providers_cuda.dll",
    "onnxruntime_providers_shared.dll",
    "onnxruntime_providers_tensorrt.dll",
    "sherpa-onnx-c-api.dll",
];

fn legacy_cuda_bin() -> Option<PathBuf> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::var_os("CUDA_PATH").map(|root| PathBuf::from(root).join("bin"))
        .into_iter().chain(std::env::split_paths(&path))
        .find(|dir| dir.is_absolute() && ["cublas64_12.dll", "cublasLt64_12.dll", "cufft64_11.dll"]
            .iter().all(|file| dir.join(file).is_file()))
}

pub fn voice_cuda_dir() -> Option<PathBuf> {
    if !cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        return None;
    }
    let dir = crate::services::PathResolver::resolve_owned(VOICE_CUDA_DIR);
    if dir.join("verified-v1.13.8").is_file() && VOICE_CUDA_DLLS.iter()
        .all(|file| dir.join(file).metadata().is_ok_and(|m| m.is_file() && m.len() > 0)) {
        return Some(dir);
    }
    let legacy = crate::services::PathResolver::resolve_owned("app/utils/sherpa-onnx-win-x64-cuda");
    if ["verified-v1.13.8", "sherpa-onnx-c-api.dll", "onnxruntime.dll", "onnxruntime_providers_cuda.dll",
        "cudnn64_9.dll", "cudart64_12.dll"].iter().all(|file| legacy.join(file).is_file())
        && legacy_cuda_bin().is_some() {
        return Some(legacy);
    }
    None
}

fn candidate_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(dir) = voice_cuda_dir() {
        let legacy = dir.ends_with("sherpa-onnx-win-x64-cuda");
        dirs.push(dir);
        if legacy {
            dirs.extend(legacy_cuda_bin());
        }
    }
    let runtime_dir = sherpa_runtime_dir_name();
    dirs.push(crate::services::PathResolver::resolve(&format!(
        "app/utils/{}",
        runtime_dir
    )));
    dirs.push(crate::services::PathResolver::resolve(
        "app/utils/ai_clients/detector",
    ));
    if let Some(exe) = exe_dir() {
        dirs.push(exe.clone());
        dirs.push(exe.join(format!("app/utils/{}", runtime_dir)));
        dirs.push(exe.join("app/utils/ai_clients/detector"));
        dirs.push(exe.join(format!("_up_/app/utils/{}", runtime_dir)));
        dirs.push(exe.join(format!("_up_/src-tauri/vendor/{}", runtime_dir)));
        dirs.push(exe.join("_up_/app/utils/ai_clients/detector"));
    }
    if let Ok(vendor) = std::env::var("SHERPA_ONNX_LIB_DIR") {
        let v = vendor.trim().trim_matches('"').to_string();
        if !v.is_empty() {
            let p = PathBuf::from(&v);
            let abs = if p.is_absolute() {
                p
            } else {
                std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")).join(p)
            };
            dirs.push(abs);
        }
    }
    dirs
}
#[cfg(windows)]
fn preload_native_runtime() {
    use std::os::windows::ffi::OsStrExt;
    const LOAD_WITH_ALTERED_SEARCH_PATH: u32 = 0x0000_0008;
    extern "system" {
        fn LoadLibraryExW(
            lp_lib_file_name: *const u16,
            h_file: *mut core::ffi::c_void,
            dw_flags: u32,
        ) -> *mut core::ffi::c_void;
        fn GetModuleHandleW(lp_module_name: *const u16) -> *mut core::ffi::c_void;
    }
    let lib = sherpa_lib_name();
    let name: Vec<u16> = std::ffi::OsStr::new(lib)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    if !unsafe { GetModuleHandleW(name.as_ptr()) }.is_null() {
        return;
    }
    let Some(dll) = candidate_dirs()
        .into_iter()
        .map(|d| d.join(sherpa_lib_name()))
        .find(|p| p.is_file())
    else {
        crate::services::AppLogger::warn(
            "native_runtime",
            &format!("{} not found in any candidate directory — voice will be unavailable.", sherpa_lib_name()),
        );
        return;
    };
    let wide: Vec<u16> = dll
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let handle =
        unsafe { LoadLibraryExW(wide.as_ptr(), std::ptr::null_mut(), LOAD_WITH_ALTERED_SEARCH_PATH) };
    if handle.is_null() {
        crate::services::AppLogger::error(
            "native_runtime",
            &format!(
                "failed to load {}: {} — voice will be unavailable.",
                dll.display(),
                std::io::Error::last_os_error()
            ),
        );
    }
}
pub fn sherpa_runtime_available() -> bool {
    #[cfg(not(windows))]
    {
        candidate_dirs()
            .into_iter()
            .map(|d| d.join(sherpa_lib_name()))
            .any(|p| p.is_file())
    }
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        extern "system" {
            fn GetModuleHandleW(lp_module_name: *const u16) -> *mut core::ffi::c_void;
        }
        let name: Vec<u16> = std::ffi::OsStr::new(sherpa_lib_name())
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        !unsafe { GetModuleHandleW(name.as_ptr()) }.is_null()
    }
}
pub fn ensure_dll_path() {
    #[cfg(not(windows))]
    {
        return;
    }
    #[cfg(windows)]
    {
        preload_native_runtime();
        let dirs: Vec<PathBuf> = candidate_dirs()
            .into_iter()
            .filter(|d| d.is_dir())
            .collect();
        if dirs.is_empty() {
            return;
        }
        let mut ordered: Vec<String> = Vec::new();
        for d in &dirs {
            ordered.push(d.to_string_lossy().to_string());
        }
        let old = std::env::var_os("PATH").unwrap_or_default();
        for part in std::env::split_paths(&old) {
            let s = part.to_string_lossy().to_string();
            if !ordered.iter().any(|e| e.eq_ignore_ascii_case(&s)) {
                ordered.push(s);
            }
        }
        if let Ok(joined) = std::env::join_paths(ordered.iter().map(Path::new)) {
            std::env::set_var("PATH", joined);
        }
        if let Err(e) = crate::services::voice::device::runtime() {
            crate::services::AppLogger::warn("native_runtime",&format!("ORT unavailable: {e}"));
        }
    }
}
