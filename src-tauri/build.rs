fn main() {
    verify_sherpa_runtime();
    tauri_build::try_build(windows_attributes()).expect("tauri_build failed");
    #[cfg(target_os = "windows")]
    embed_common_controls_manifest();
    delayload_sherpa();
    match std::env::var("CARGO_CFG_TARGET_OS").as_deref() {
        Ok("linux") => link_linux_runtime(),
        Ok("macos") => link_macos_runtime(),
        _ => {}
    }
}
#[cfg(target_os = "windows")]
fn delayload_sherpa() {
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() != Ok("msvc") {
        return;
    }
    println!("cargo:rustc-link-arg=/DELAYLOAD:sherpa-onnx-c-api.dll");
    println!("cargo:rustc-link-lib=delayimp");
}
#[cfg(not(target_os = "windows"))]
fn delayload_sherpa() {}
fn verify_sherpa_runtime() {
    println!("cargo:rerun-if-env-changed=SHERPA_ONNX_LIB_DIR");
    let Some(dir) = std::env::var_os("SHERPA_ONNX_LIB_DIR") else {
        panic!(
            "SHERPA_ONNX_LIB_DIR is not set.\n\
             The sherpa-onnx 1.13.8 automatic download is broken, so the native runtime must be vendored.\n\
             Run:  node scripts/setup-sherpa-runtime.mjs\n\
             It downloads the build for this host into app/utils/sherpa-onnx-<os>-<arch>-shared/ and writes the\n\
             SHERPA_ONNX_LIB_DIR line into src-tauri/.cargo/config.toml for you."
        );
    };
    let path = std::path::Path::new(&dir);
    if !path.is_dir() {
        panic!(
            "SHERPA_ONNX_LIB_DIR points at \"{}\", which does not exist.\n\
             Re-run:  node scripts/setup-sherpa-runtime.mjs --force",
            path.display()
        );
    }
    let expected: &[&str] = if cfg!(target_os = "windows") {
        &["sherpa-onnx-c-api.lib", "sherpa-onnx-cxx-api.lib"]
    } else if cfg!(target_os = "macos") {
        &["libsherpa-onnx-c-api.dylib", "libsherpa-onnx-cxx-api.dylib"]
    } else {
        &["libsherpa-onnx-c-api.so", "libsherpa-onnx-cxx-api.so"]
    };
    let found = expected
        .iter()
        .any(|name| std::fs::read_dir(path).is_ok_and(|rd| {
            rd.flatten().any(|e| e.file_name() == std::ffi::OsStr::new(*name))
        }));
    if !found {
        panic!(
            "SHERPA_ONNX_LIB_DIR = \"{}\" holds no library for this target.\n\
             Expected one of: {}\n\
             That usually means the folder was vendored on a different OS.\n\
             Fix:  node scripts/setup-sherpa-runtime.mjs --force",
            path.display(),
            expected.join(", ")
        );
    }
}
#[cfg(target_os = "windows")]
fn windows_attributes() -> tauri_build::Attributes {
    tauri_build::Attributes::new()
        .windows_attributes(tauri_build::WindowsAttributes::new_without_app_manifest())
}
#[cfg(not(target_os = "windows"))]
fn windows_attributes() -> tauri_build::Attributes {
    tauri_build::Attributes::new()
}
#[cfg(target_os = "windows")]
fn embed_common_controls_manifest() {
    let manifest_dir = std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR");
    let manifest = std::path::Path::new(&manifest_dir).join("windows-app-manifest.xml");
    if !manifest.is_file() {
        panic!(
            "missing {} — unit tests cannot start without the Common-Controls v6 manifest",
            manifest.display()
        );
    }
    println!("cargo:rerun-if-changed=windows-app-manifest.xml");
    println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
    println!(
        "cargo:rustc-link-arg=/MANIFESTINPUT:{}",
        manifest.display()
    );
}
fn link_linux_runtime() {
    let runtime_dir = std::path::PathBuf::from(
        std::env::var_os("SHERPA_ONNX_LIB_DIR").expect("SHERPA_ONNX_LIB_DIR"),
    );
    let runtime_name = runtime_dir.file_name().expect("sherpa runtime directory");
    let runtime_name = runtime_name.to_string_lossy();
    println!("cargo:rustc-link-arg=-Wl,--disable-new-dtags");
    for path in [
        "$ORIGIN".to_string(),
        "$ORIGIN/../lib".to_string(),
        format!("$ORIGIN/../lib/Soul of Waifu/_up_/app/utils/{runtime_name}"),
        format!("$ORIGIN/../../../app/utils/{runtime_name}"),
        format!("$ORIGIN/../../../../app/utils/{runtime_name}"),
        runtime_dir.display().to_string(),
    ] {
        println!("cargo:rustc-link-arg=-Wl,-rpath,{path}");
    }
}

fn link_macos_runtime() {
    let dir = std::path::PathBuf::from(
        std::env::var_os("SHERPA_ONNX_LIB_DIR").expect("sherpa runtime directory"),
    );
    let name = dir.file_name().expect("sherpa runtime directory name").to_string_lossy();
    println!("cargo:rustc-link-arg=-Wl,-rpath,@executable_path/../Resources/_up_/app/utils/{name}");
    if std::env::var("PROFILE").as_deref() == Ok("debug") {
        println!("cargo:rustc-link-arg=-Wl,-rpath,{}", dir.display());
    }
}
