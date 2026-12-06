// Linkage probe: references every new native dependency except sherpa-onnx.
fn main() {
    // bzip2 + tar
    let data = b"hello native world, hello native world, hello native world";
    let mut enc = bzip2::write::BzEncoder::new(Vec::new(), bzip2::Compression::fast());
    use std::io::Write;
    enc.write_all(data).unwrap();
    let compressed = enc.finish().unwrap();
    println!("bzip2 ok: {} -> {}", data.len(), compressed.len());
    let mut ar = tar::Builder::new(Vec::new());
    let mut hdr = tar::Header::new_gnu();
    hdr.set_size(data.len() as u64);
    hdr.set_cksum();
    ar.append_data(&mut hdr, "probe.txt", &data[..]).unwrap();
    let _tarball = ar.into_inner().unwrap();
    println!("tar ok");
    // sha2
    use sha2::Digest;
    let mut h = sha2::Sha256::new();
    h.update(b"probe");
    println!("sha2 ok: {:x}", h.finalize());
    // tungstenite + native-tls types only (no network)
    let _ = tokio_tungstenite::tungstenite::protocol::Role::Client;
    let _ = native_tls::TlsConnector::new().is_ok();
    println!("tungstenite/native-tls link ok");
    println!("ALL NATIVE PROBE OK");
}
