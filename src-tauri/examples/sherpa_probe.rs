fn main() {
    println!("sherpa-onnx crate version: {}", sherpa_onnx::version());
    println!("native lib version: {}", sherpa_onnx::git_sha1());
    println!("onnxruntime version: {}", sherpa_onnx::onnxruntime_version());
}
