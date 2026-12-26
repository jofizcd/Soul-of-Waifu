use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::SystemTime;

const GGUF_MAGIC: [u8; 4] = *b"GGUF";
const MAX_KV_COUNT: u64 = 2_000_000;
const MAX_STRING_LEN: u64 = 64 * 1024 * 1024;
const MAX_ARRAY_DEPTH: u8 = 4;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GgufMetadata {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub architecture: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quantization: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context_length: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub block_count: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedding_length: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub head_count: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub head_count_kv: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tokenizer_type: Option<String>,
    #[serde(default)]
    pub has_chat_template: bool,
    pub file_size: u64,
    pub gguf_version: u32,
}

#[derive(Debug, Clone)]
struct CachedGguf {
    len: u64,
    modified: Option<SystemTime>,
    value: Option<GgufMetadata>,
}

fn cache() -> &'static Mutex<HashMap<PathBuf, CachedGguf>> {
    static CACHE: OnceLock<Mutex<HashMap<PathBuf, CachedGguf>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn clear_metadata_cache() {
    if let Ok(mut guard) = cache().lock() {
        guard.clear();
    }
}

pub fn read_metadata_cached(path: &Path) -> Option<GgufMetadata> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let len = meta.len();
    let modified = meta.modified().ok();
    let key = path.to_path_buf();
    if let Ok(guard) = cache().lock() {
        if let Some(hit) = guard.get(&key) {
            if hit.len == len && hit.modified == modified {
                return hit.value.clone();
            }
        }
    }
    let parsed = parse_gguf(path).ok();
    if let Ok(mut guard) = cache().lock() {
        if guard.len() > 512 {
            guard.clear();
        }
        guard.insert(
            key,
            CachedGguf {
                len,
                modified,
                value: parsed.clone(),
            },
        );
    }
    parsed
}

struct Cursor {
    reader: BufReader<File>,
    pos: u64,
    len: u64,
    version: u32,
}

impl Cursor {
    fn new(file: File, len: u64, version: u32) -> Self {
        Self {
            reader: BufReader::new(file),
            pos: 0,
            len,
            version,
        }
    }

    fn remaining(&self) -> u64 {
        self.len.saturating_sub(self.pos)
    }

    fn ensure(&self, n: u64) -> Result<(), ()> {
        if n > self.remaining() {
            Err(())
        } else {
            Ok(())
        }
    }

    fn read_exact(&mut self, buf: &mut [u8]) -> Result<(), ()> {
        let n = buf.len() as u64;
        self.ensure(n)?;
        self.reader.read_exact(buf).map_err(|_| ())?;
        self.pos = self.pos.checked_add(n).ok_or(())?;
        Ok(())
    }

    fn skip(&mut self, n: u64) -> Result<(), ()> {
        self.ensure(n)?;
        if n == 0 {
            return Ok(());
        }
        if n <= 4096 {
            let mut remaining = n;
            let mut scratch = [0u8; 4096];
            while remaining > 0 {
                let chunk = remaining.min(scratch.len() as u64) as usize;
                self.reader
                    .read_exact(&mut scratch[..chunk])
                    .map_err(|_| ())?;
                remaining -= chunk as u64;
            }
        } else {
            let delta = i64::try_from(n).map_err(|_| ())?;
            self.reader
                .seek(SeekFrom::Current(delta))
                .map_err(|_| ())?;
        }
        self.pos = self.pos.checked_add(n).ok_or(())?;
        Ok(())
    }

    fn read_u8(&mut self) -> Result<u8, ()> {
        let mut b = [0u8; 1];
        self.read_exact(&mut b)?;
        Ok(b[0])
    }

    fn read_u16(&mut self) -> Result<u16, ()> {
        let mut b = [0u8; 2];
        self.read_exact(&mut b)?;
        Ok(u16::from_le_bytes(b))
    }

    fn read_u32(&mut self) -> Result<u32, ()> {
        let mut b = [0u8; 4];
        self.read_exact(&mut b)?;
        Ok(u32::from_le_bytes(b))
    }

    fn read_u64(&mut self) -> Result<u64, ()> {
        let mut b = [0u8; 8];
        self.read_exact(&mut b)?;
        Ok(u64::from_le_bytes(b))
    }

    fn read_i8(&mut self) -> Result<i8, ()> {
        Ok(self.read_u8()? as i8)
    }

    fn read_i16(&mut self) -> Result<i16, ()> {
        Ok(self.read_u16()? as i16)
    }

    fn read_i32(&mut self) -> Result<i32, ()> {
        Ok(self.read_u32()? as i32)
    }

    fn read_i64(&mut self) -> Result<i64, ()> {
        Ok(self.read_u64()? as i64)
    }

    fn read_count(&mut self) -> Result<u64, ()> {
        if self.version == 1 {
            Ok(self.read_u32()? as u64)
        } else {
            self.read_u64()
        }
    }

    fn read_string(&mut self, max_len: usize) -> Result<String, ()> {
        let len = self.read_count()?;
        if len > self.remaining() || len > max_len as u64 {
            return Err(());
        }
        let size = usize::try_from(len).map_err(|_| ())?;
        let mut buf = vec![0u8; size];
        self.read_exact(&mut buf)?;
        String::from_utf8(buf).map_err(|_| ())
    }

    fn read_string_optional(&mut self, max_len: usize) -> Result<Option<String>, ()> {
        let len = self.read_count()?;
        if len > self.remaining() {
            return Err(());
        }
        if len > max_len as u64 {
            self.skip(len)?;
            return Ok(None);
        }
        let size = usize::try_from(len).map_err(|_| ())?;
        let mut buf = vec![0u8; size];
        self.read_exact(&mut buf)?;
        String::from_utf8(buf)
            .map(Some)
            .map_err(|_| ())
    }

    fn skip_string(&mut self, max_len: u64) -> Result<(), ()> {
        let len = self.read_count()?;
        if len > self.remaining() || len > max_len {
            return Err(());
        }
        self.skip(len)
    }

    fn skip_array_body(&mut self, elem_type: u32, len: u64, depth: u8) -> Result<(), ()> {
        if depth >= MAX_ARRAY_DEPTH {
            return Err(());
        }
        match elem_type {
            0 | 1 | 7 => {
                let bytes = len.checked_mul(1).ok_or(())?;
                self.skip(bytes)
            }
            2 | 3 => {
                let bytes = len.checked_mul(2).ok_or(())?;
                self.skip(bytes)
            }
            4 | 5 | 6 => {
                let bytes = len.checked_mul(4).ok_or(())?;
                self.skip(bytes)
            }
            10 | 11 | 12 => {
                let bytes = len.checked_mul(8).ok_or(())?;
                self.skip(bytes)
            }
            8 => {
                let prefix = if self.version == 1 { 4u64 } else { 8u64 };
                if len > self.remaining() / prefix {
                    return Err(());
                }
                for _ in 0..len {
                    self.skip_string(MAX_STRING_LEN)?;
                }
                Ok(())
            }
            9 => {
                let min_head = if self.version == 1 { 8u64 } else { 12u64 };
                if len > self.remaining() / min_head {
                    return Err(());
                }
                for _ in 0..len {
                    let nested_type = self.read_u32()?;
                    if !(0..=12).contains(&nested_type) || nested_type == 9 {
                        return Err(());
                    }
                    let nested_len = self.read_count()?;
                    self.skip_array_body(nested_type, nested_len, depth + 1)?;
                }
                Ok(())
            }
            _ => Err(()),
        }
    }

    fn skip_value(&mut self, value_type: u32, depth: u8) -> Result<(), ()> {
        match value_type {
            0 | 1 | 7 => self.skip(1),
            2 | 3 => self.skip(2),
            4 | 5 | 6 => self.skip(4),
            8 => self.skip_string(MAX_STRING_LEN),
            9 => {
                if depth >= MAX_ARRAY_DEPTH {
                    return Err(());
                }
                let elem_type = self.read_u32()?;
                if !(0..=12).contains(&elem_type) {
                    return Err(());
                }
                let len = self.read_count()?;
                self.skip_array_body(elem_type, len, depth + 1)
            }
            10 | 11 | 12 => self.skip(8),
            _ => Err(()),
        }
    }

    fn read_unsigned_scalar(&mut self, value_type: u32) -> Result<Option<u64>, ()> {
        let value = match value_type {
            0 => self.read_u8()? as u64,
            1 => {
                let v = self.read_i8()?;
                if v < 0 { return Ok(None); }
                v as u64
            }
            2 => self.read_u16()? as u64,
            3 => {
                let v = self.read_i16()?;
                if v < 0 { return Ok(None); }
                v as u64
            }
            4 => self.read_u32()? as u64,
            5 => {
                let v = self.read_i32()?;
                if v < 0 { return Ok(None); }
                v as u64
            }
            7 => self.read_u8()? as u64,
            10 => self.read_u64()?,
            11 => {
                let v = self.read_i64()?;
                if v < 0 { return Ok(None); }
                v as u64
            }
            _ => {
                self.skip_value(value_type, 0)?;
                return Ok(None);
            }
        };
        Ok(Some(value))
    }

    fn read_unsigned_value_or_array(&mut self, value_type: u32) -> Result<Option<u64>, ()> {
        if value_type != 9 {
            return self.read_unsigned_scalar(value_type);
        }
        let elem_type = self.read_u32()?;
        if !(0..=12).contains(&elem_type) {
            return Err(());
        }
        let len = self.read_count()?;
        let is_integer = matches!(elem_type, 0 | 1 | 2 | 3 | 4 | 5 | 7 | 10 | 11);
        if !is_integer {
            self.skip_array_body(elem_type, len, 1)?;
            return Ok(None);
        }
        if len > 1_000_000 || len > self.remaining() {
            return Err(());
        }
        let mut best: Option<u64> = None;
        for _ in 0..len {
            if let Some(v) = self.read_unsigned_scalar(elem_type)? {
                best = Some(match best {
                    Some(prev) => prev.max(v),
                    None => v,
                });
            }
        }
        Ok(best)
    }
}

fn quantization_from_file_type(value: u64) -> Option<String> {
    let name = match value {
        0 => "F32",
        1 => "F16",
        2 => "Q4_0",
        3 => "Q4_1",
        7 => "Q8_0",
        8 => "Q5_0",
        9 => "Q5_1",
        10 => "Q2_K",
        11 => "Q3_K_S",
        12 => "Q3_K_M",
        13 => "Q3_K_L",
        14 => "Q4_K_S",
        15 => "Q4_K_M",
        16 => "Q5_K_S",
        17 => "Q5_K_M",
        18 => "Q6_K",
        19 => "IQ2_XXS",
        20 => "IQ2_XS",
        21 => "Q2_K_S",
        22 => "IQ3_XS",
        23 => "IQ3_XXS",
        24 => "IQ1_S",
        25 => "IQ4_NL",
        26 => "IQ3_S",
        27 => "IQ3_M",
        28 => "IQ2_S",
        29 => "IQ2_M",
        30 => "IQ4_XS",
        31 => "IQ1_M",
        32 => "BF16",
        36 => "TQ1_0",
        37 => "TQ2_0",
        38 => "MXFP4_MOE",
        39 => "NVFP4",
        40 => "Q1_0",
        41 => "Q2_0",
        42 => "F8_E4M3",
        143 => "PTQ1_0",
        _ => return None,
    };
    Some(name.to_string())
}

fn is_arch_field_key(key: &str) -> Option<&'static str> {
    if key.ends_with(".context_length") {
        Some("context_length")
    } else if key.ends_with(".block_count") {
        Some("block_count")
    } else if key.ends_with(".embedding_length") {
        Some("embedding_length")
    } else if key.ends_with(".attention.head_count_kv") {
        Some("attention.head_count_kv")
    } else if key.ends_with(".attention.head_count") {
        Some("attention.head_count")
    } else {
        None
    }
}

fn parse_gguf(path: &Path) -> Result<GgufMetadata, ()> {
    let file = File::open(path).map_err(|_| ())?;
    let file_size = file.metadata().map_err(|_| ())?.len();
    if file_size < 16 {
        return Err(());
    }
    let mut cur = Cursor::new(file, file_size, 0);
    let mut magic = [0u8; 4];
    cur.read_exact(&mut magic)?;
    if magic != GGUF_MAGIC {
        return Err(());
    }
    let version = cur.read_u32()?;
    if !(1..=3).contains(&version) {
        return Err(());
    }
    cur.version = version;
    let _tensor_count = cur.read_count()?;
    let kv_count = cur.read_count()?;
    if kv_count > MAX_KV_COUNT || kv_count > file_size / 12 + 1 {
        return Err(());
    }

    let mut model_name: Option<String> = None;
    let mut architecture: Option<String> = None;
    let mut quantization: Option<String> = None;
    let mut tokenizer_type: Option<String> = None;
    let mut has_chat_template = false;
    let mut numeric_fields: HashMap<String, u64> = HashMap::new();

    for _ in 0..kv_count {
        let key = cur.read_string(65535)?;
        let value_type = cur.read_u32()?;
        if !(0..=12).contains(&value_type) {
            return Err(());
        }
        match key.as_str() {
            "general.architecture" if value_type == 8 => {
                architecture = cur.read_string_optional(512)?;
            }
            "general.name" if value_type == 8 => {
                model_name = cur.read_string_optional(1024)?;
            }
            "general.file_type" => {
                let v = cur.read_unsigned_value_or_array(value_type)?;
                quantization = v.and_then(quantization_from_file_type);
            }
            "tokenizer.ggml.model" if value_type == 8 => {
                tokenizer_type = cur.read_string_optional(512)?;
            }
            "tokenizer.chat_template" => {
                if value_type == 8 {
                    let len = cur.read_count()?;
                    if len > cur.remaining() || len > MAX_STRING_LEN {
                        return Err(());
                    }
                    has_chat_template = len > 0;
                    cur.skip(len)?;
                } else {
                    cur.skip_value(value_type, 0)?;
                }
            }
            other => {
                if let Some(field) = is_arch_field_key(other) {
                    let v = cur.read_unsigned_value_or_array(value_type)?;
                    if let Some(n) = v {
                        numeric_fields.insert(format!("{field}\0{other}"), n);
                    }
                } else {
                    cur.skip_value(value_type, 0)?;
                }
            }
        }
    }

    let arch = architecture.clone();
    let take = |suffix: &str| -> Option<u64> {
        let prefix = arch.as_deref()?;
        let key = format!("{prefix}.{suffix}");
        for (k, v) in numeric_fields.iter() {
            if let Some((field, name)) = k.split_once('\0') {
                if field == suffix && name == key {
                    return Some(*v);
                }
            }
        }
        for scope in ["encoder", "decoder"] {
            let nested = format!("{prefix}.{scope}.{suffix}");
            for (k, v) in numeric_fields.iter() {
                if let Some((field, name)) = k.split_once('\0') {
                    if field == suffix && name == nested {
                        return Some(*v);
                    }
                }
            }
        }
        None
    };

    let context_length = take("context_length");
    let block_count = take("block_count").and_then(|v| u32::try_from(v).ok());
    let embedding_length = take("embedding_length").and_then(|v| u32::try_from(v).ok());
    let head_count = take("attention.head_count").and_then(|v| u32::try_from(v).ok());
    let head_count_kv = take("attention.head_count_kv").and_then(|v| u32::try_from(v).ok());

    Ok(GgufMetadata {
        model_name,
        architecture,
        quantization,
        context_length,
        block_count,
        embedding_length,
        head_count,
        head_count_kv,
        tokenizer_type,
        has_chat_template,
        file_size,
        gguf_version: version,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_path(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir().join(format!("sow_gguf_test_{}_{}_{}.gguf", std::process::id(), nanos, name))
    }

    fn push_str(buf: &mut Vec<u8>, s: &str, version: u32) {
        if version == 1 {
            buf.extend_from_slice(&(s.len() as u32).to_le_bytes());
        } else {
            buf.extend_from_slice(&(s.len() as u64).to_le_bytes());
        }
        buf.extend_from_slice(s.as_bytes());
    }

    fn kv_string(buf: &mut Vec<u8>, key: &str, value: &str, version: u32) {
        push_str(buf, key, version);
        buf.extend_from_slice(&8u32.to_le_bytes());
        push_str(buf, value, version);
    }

    fn kv_u32(buf: &mut Vec<u8>, key: &str, value: u32, version: u32) {
        push_str(buf, key, version);
        buf.extend_from_slice(&4u32.to_le_bytes());
        buf.extend_from_slice(&value.to_le_bytes());
    }

    fn kv_u64(buf: &mut Vec<u8>, key: &str, value: u64, version: u32) {
        push_str(buf, key, version);
        buf.extend_from_slice(&10u32.to_le_bytes());
        buf.extend_from_slice(&value.to_le_bytes());
    }

    fn write_minimal_gguf(version: u32, include_template: bool) -> Vec<u8> {
        let mut out = Vec::new();
        out.extend_from_slice(&GGUF_MAGIC);
        out.extend_from_slice(&version.to_le_bytes());
        if version == 1 {
            out.extend_from_slice(&0u32.to_le_bytes());
            let kv_count: u32 = if include_template { 11 } else { 10 };
            out.extend_from_slice(&kv_count.to_le_bytes());
        } else {
            out.extend_from_slice(&0u64.to_le_bytes());
            let kv_count: u64 = if include_template { 11 } else { 10 };
            out.extend_from_slice(&kv_count.to_le_bytes());
        }
        kv_string(&mut out, "general.architecture", "llama", version);
        kv_string(&mut out, "general.name", "Test Model", version);
        kv_u32(&mut out, "general.file_type", 15, version);
        kv_u64(&mut out, "llama.context_length", 131072, version);
        kv_u32(&mut out, "llama.block_count", 32, version);
        kv_u32(&mut out, "llama.embedding_length", 4096, version);
        kv_u32(&mut out, "llama.attention.head_count", 32, version);
        kv_u32(&mut out, "llama.attention.head_count_kv", 8, version);
        kv_string(&mut out, "tokenizer.ggml.model", "gpt2", version);
        push_str(&mut out, "tokenizer.ggml.tokens", version);
        out.extend_from_slice(&9u32.to_le_bytes());
        out.extend_from_slice(&8u32.to_le_bytes());
        if version == 1 {
            out.extend_from_slice(&3u32.to_le_bytes());
        } else {
            out.extend_from_slice(&3u64.to_le_bytes());
        }
        for tok in ["hello", "world", "!"] {
            push_str(&mut out, tok, version);
        }
        if include_template {
            kv_string(&mut out, "tokenizer.chat_template", "{{ messages }}", version);
        }
        out
    }

    #[test]
    fn reads_complete_metadata_and_skips_vocab_array() {
        let path = temp_path("complete");
        let bytes = write_minimal_gguf(3, true);
        std::fs::File::create(&path).unwrap().write_all(&bytes).unwrap();
        let meta = read_metadata_cached(&path).expect("metadata should parse");
        assert_eq!(meta.gguf_version, 3);
        assert_eq!(meta.file_size, bytes.len() as u64);
        assert_eq!(meta.model_name.as_deref(), Some("Test Model"));
        assert_eq!(meta.architecture.as_deref(), Some("llama"));
        assert_eq!(meta.quantization.as_deref(), Some("Q4_K_M"));
        assert_eq!(meta.context_length, Some(131072));
        assert_eq!(meta.block_count, Some(32));
        assert_eq!(meta.embedding_length, Some(4096));
        assert_eq!(meta.head_count, Some(32));
        assert_eq!(meta.head_count_kv, Some(8));
        assert_eq!(meta.tokenizer_type.as_deref(), Some("gpt2"));
        assert!(meta.has_chat_template);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn reads_incomplete_metadata_without_optional_fields() {
        let path = temp_path("incomplete");
        let bytes = write_minimal_gguf(3, false);
        std::fs::File::create(&path).unwrap().write_all(&bytes).unwrap();
        let meta = read_metadata_cached(&path).expect("metadata should parse");
        assert!(!meta.has_chat_template);
        assert_eq!(meta.context_length, Some(131072));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn supports_v1_count_width() {
        let path = temp_path("v1");
        let bytes = write_minimal_gguf(1, true);
        std::fs::File::create(&path).unwrap().write_all(&bytes).unwrap();
        let meta = read_metadata_cached(&path).expect("v1 metadata should parse");
        assert_eq!(meta.gguf_version, 1);
        assert_eq!(meta.block_count, Some(32));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn rejects_corrupt_and_truncated_files_safely() {
        let path = temp_path("corrupt");
        std::fs::File::create(&path).unwrap().write_all(b"not a gguf file at all").unwrap();
        assert!(read_metadata_cached(&path).is_none());

        let mut bytes = write_minimal_gguf(3, true);
        bytes.truncate(bytes.len() / 2);
        std::fs::File::create(&path).unwrap().write_all(&bytes).unwrap();
        assert!(read_metadata_cached(&path).is_none());

        let mut huge_len = Vec::new();
        huge_len.extend_from_slice(&GGUF_MAGIC);
        huge_len.extend_from_slice(&3u32.to_le_bytes());
        huge_len.extend_from_slice(&0u64.to_le_bytes());
        huge_len.extend_from_slice(&1u64.to_le_bytes());
        huge_len.extend_from_slice(&u64::MAX.to_le_bytes());
        huge_len.extend_from_slice(&8u32.to_le_bytes());
        std::fs::File::create(&path).unwrap().write_all(&huge_len).unwrap();
        assert!(read_metadata_cached(&path).is_none());

        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn maps_llama_ftype_quantization_table() {
        let expected = [
            (0, Some("F32")),
            (1, Some("F16")),
            (2, Some("Q4_0")),
            (3, Some("Q4_1")),
            (7, Some("Q8_0")),
            (8, Some("Q5_0")),
            (9, Some("Q5_1")),
            (10, Some("Q2_K")),
            (11, Some("Q3_K_S")),
            (12, Some("Q3_K_M")),
            (13, Some("Q3_K_L")),
            (14, Some("Q4_K_S")),
            (15, Some("Q4_K_M")),
            (16, Some("Q5_K_S")),
            (17, Some("Q5_K_M")),
            (18, Some("Q6_K")),
            (19, Some("IQ2_XXS")),
            (20, Some("IQ2_XS")),
            (21, Some("Q2_K_S")),
            (22, Some("IQ3_XS")),
            (23, Some("IQ3_XXS")),
            (24, Some("IQ1_S")),
            (25, Some("IQ4_NL")),
            (26, Some("IQ3_S")),
            (27, Some("IQ3_M")),
            (28, Some("IQ2_S")),
            (29, Some("IQ2_M")),
            (30, Some("IQ4_XS")),
            (31, Some("IQ1_M")),
            (32, Some("BF16")),
            (36, Some("TQ1_0")),
            (37, Some("TQ2_0")),
            (38, Some("MXFP4_MOE")),
            (39, Some("NVFP4")),
            (40, Some("Q1_0")),
            (41, Some("Q2_0")),
            (42, Some("F8_E4M3")),
            (143, Some("PTQ1_0")),
            (4, None),
            (6, None),
            (35, None),
            (999, None),
        ];
        for (value, name) in expected {
            assert_eq!(quantization_from_file_type(value).as_deref(), name, "ftype {}", value);
        }
    }

    #[test]
    fn cache_refreshes_when_file_changes() {
        let path = temp_path("cache");
        let bytes = write_minimal_gguf(3, true);
        std::fs::File::create(&path).unwrap().write_all(&bytes).unwrap();
        let first = read_metadata_cached(&path).unwrap();
        assert_eq!(first.context_length, Some(131072));
        let mut changed = Vec::new();
        changed.extend_from_slice(&GGUF_MAGIC);
        changed.extend_from_slice(&3u32.to_le_bytes());
        changed.extend_from_slice(&0u64.to_le_bytes());
        changed.extend_from_slice(&2u64.to_le_bytes());
        kv_string(&mut changed, "general.architecture", "qwen2", 3);
        kv_u64(&mut changed, "qwen2.context_length", 32768, 3);
        std::thread::sleep(std::time::Duration::from_millis(10));
        std::fs::File::create(&path).unwrap().write_all(&changed).unwrap();
        let second = read_metadata_cached(&path).unwrap();
        assert_eq!(second.architecture.as_deref(), Some("qwen2"));
        assert_eq!(second.context_length, Some(32768));
        assert_eq!(second.file_size, changed.len() as u64);
        let _ = std::fs::remove_file(&path);
    }
}
