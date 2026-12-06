# Third-Party Licenses — Soul of Waifu v3.0.0

Soul of Waifu is source-available under the **Soul of Waifu End-User License Agreement
(EULA / SoW-SAL 1.0)**. The EULA is the single binding document for the source code and the
official binaries; `LICENSE.md` is only a pointer. The components below are **not** covered by
the EULA and remain under their own terms.

Official binaries ship the applicable texts in `licenses/`. If you compile from source for
personal use, you must still comply with these licenses.

## 1. Bundled with official binaries

| Component | Version | Purpose | License | In source repo | Obligations / notes |
|---|---|---|---|---|---|
| llama.cpp / ggml (`backend/cpu/*`, `backend/vulkan/*`; CUDA via updater) | b10268 | Local LLM server | MIT | No (downloaded/staged) | MIT text + `The ggml authors` attribution; state changes if patched |
| CUDA runtime DLLs (`cudart64_12`, `cublas64_12`, `cublasLt64_12`) | CUDA 12.x | GPU acceleration | NVIDIA CUDA EULA (proprietary) | No | Ship only inside the app with `licenses/CUDA-NOTICE.txt`; otherwise download on click |
| ONNX Runtime | vendored with sherpa-onnx 1.13.8 | STT/TTS/embeddings | MIT | No (native link) | `licenses/onnxruntime-MIT.txt` |
| MediaPipe Face Landmarker (`@mediapipe/tasks-vision`, `face_landmarker.task`) | 1.2.2 | Face landmarks for SoW Live autorig | Apache-2.0 | Yes (`public/vendor/mediapipe`) | Apache-2.0 text + `Google LLC` notice; model card terms |
| sherpa-onnx / `sherpa-onnx-sys` | 1.13.8 | STT/TTS engine | Apache-2.0 | No (native link) | `licenses/sherpa-onnx-Apache-2.0.txt` |
| `ort` / `ort-sys` | 2.0.0-rc.13 | ONNX inference | MIT OR Apache-2.0 | Cargo dependency | Texts in `licenses/THIRD-PARTY-RUST.json` |
| Tauri + plugins | tauri 2.12.2 and matching plugins | App shell, FS/shell/dialog/http/open/updates | MIT OR Apache-2.0 | Cargo/npm dependencies | Texts in `licenses/tauri-*` and `THIRD-PARTY-RUST.json` |
| Rust dependency graph (tokio, reqwest, zip, tar, bzip2, serde, chrono, uuid, regex, png, tiktoken-rs, tokenizers, rodio, cpal, arboard, sysinfo, enigo, xcap, futures, tungstenite, native-tls, windows) | `Cargo.lock` | Async, HTTP, archives, audio, input, system info | Permissive; see generated JSON | Cargo dependencies | `licenses/THIRD-PARTY-RUST.json` + `licenses/THIRD-PARTY-RUST.txt`; keep MPL/LGPL components unmodified and attributed |
| multilingual-e5-base-ONNX | uint8 ONNX (~272 MB) | Memory embeddings | MIT (`intfloat/multilingual-e5-base`, HF commit `d128750597153bb5987e10b1c3493a34e5a4502a`) | No (content pack) | MIT attribution; record the ONNX conversion commit |
| bge-reranker-base-ONNX | uint8 ONNX (~273 MB) | Reranking | MIT (`BAAI/bge-reranker-base`, HF commit `2cfc18c9415c912f9d8155881c133215df768a70`) | No (content pack) | MIT attribution; record the ONNX conversion commit |
| GoEmotions detector (`AnasAlokla/multilingual_go_emotions`) | uint8 ONNX (~175 MB) | Emotion detection | MIT (HF model card license, verified 2026-12-02; commit `2c456bea7cb86acf0961ade99497b92939113d45`) | No (content pack) | MIT attribution; keep the HF model card reference |
| three | 0.177.0 | VRM rendering | MIT | npm dependency | `licenses/three-MIT.txt` |
| @pixiv/three-vrm | 3.4.1 | VRM avatars | MIT | npm dependency | `licenses/three-vrm-MIT.txt` |
| mammoth | 1.12.3 | DOCX attachments | BSD-2-Clause | npm dependency | `licenses/mammoth-BSD-2-Clause.txt` |
| pdfjs-dist | 6.3.289 | PDF attachments | Apache-2.0 | npm dependency | `licenses/pdfjs-Apache-2.0.txt` |
| @webtoon/psd | 0.4.0 | PSD import in SoW Live Studio | MIT | npm dependency | `licenses/webtoon-psd-MIT.txt` |
| lucide-svelte | 0.475.0 | UI icons | ISC | npm dependency | `licenses/lucide-ISC.txt` |
| Svelte, Vite, Tailwind | `package.json` devDeps | Build-time only | MIT | npm devDependencies | Not shipped at runtime; see dev summary |
| Inter + JetBrains Mono | self-hosted WOFF2 | UI fonts | SIL OFL 1.1 | Yes (`public/fonts`) | `licenses/Inter-OFL.txt`, `licenses/JetBrainsMono-OFL.txt` |
| VRM `Anime Girl.vrm`, `Anime Man.vrm` | pixiv Avatar Samples Y/Z | Default companion avatars | VRM Public License 1.0, `allowRedistribution: true` | Yes (`assets/emotions/vrm`) | Keep embedded VRM metadata; no paid standalone redistribution; no pixiv endorsement claim; see `licenses/VRM-Public-License-1.0.txt` |
| SoW Live expression presets (`*.sowexp.json`) | 28 files | Companion expressions | EULA / SoW-SAL 1.0 (original app data) | Yes (`public/vendor/sowlive`) | No third-party content inside |
| Mixamo facial animations (FBX) | official binary asset | VRM facial expressions in official binaries | Adobe Mixamo terms | **No** (excluded from public repo by `.gitignore`) | Official binaries only; raw `.fbx` files are not included in the public source repository and must not be redistributed; see `licenses/Mixamo-Adobe-Notice.txt` |
| Provider names/logos | OpenAI, Anthropic, Google, DeepSeek, Mistral, Qwen, Grok, OpenRouter, Player2, Z.AI | Provider identification in UI | Trademarks of their owners | Yes (`public/icons`) | Identification only; no endorsement; see `licenses/Provider-Trademarks.txt` |
| Bundled visual/audio assets (backgrounds, 11 ambient MP3 tracks, Emoji) | current app assets | UI/ambience/emotions | Provided with the Software under the EULA; no separate third-party claim | Yes (`assets/`) | Do not claim authorship of third-party material; preserve any embedded notices/provenance |
| `windows` crate | 0.61.3 direct (+ 0.62.2 transitive) | Window focus for `app_control` | MIT OR Apache-2.0 | Cargo dependency | Texts in generated JSON |

## 2. Downloaded by the user on explicit action (not bundled, not auto-downloaded)

These are fetched only after the user presses Download. They remain under their authors'
licenses; the UI should show author, license, link, and, where required, consent.

| Component | Source | License / status | Note |
|---|---|---|---|
| GGUF chat models | Hugging Face per model | Per-model `cardData.license` | License and README displayed before download |
| TTS packs (Supertonic, Kokoro, Piper voices) | `k2-fsa/sherpa-onnx` releases | supertonic-3 weights: OpenRAIL-M; kokoro: Apache-2.0; Piper voices: per-voice MODEL_CARD | See each voice model card for terms |
| espeak-ng-data | Piper `lessac` archive | **GPL-3.0** | Download-on-click only (not bundled) |
| STT packs (zipformer-ru, whisper-base) + silero-vad | `k2-fsa/sherpa-onnx` releases | Apache-2.0 / MIT / MIT | Runtime exposes `SILERO_VAD_LICENSE == MIT` |
| llama.cpp engine updates | `ggml-org/llama.cpp` releases | MIT + NVIDIA CUDA EULA for CUDA runtime | Downloaded only on explicit user action |
| Soul Gateway registries + Chub/Botbooru/Risu cards | GitHub raw / provider APIs | Per-card UGC licenses (not checked) | Card license shown where available; user is responsible |
| Cloud TTS/STT/translate/search | Edge-TTS, ElevenLabs, Google Translate, DuckDuckGo/SearXNG | Provider terms | Edge-TTS is unofficial/experimental and optional |

## 3. Notices

- llama.cpp / ggml: Copyright (c) The ggml authors. MIT — `licenses/llama.cpp-MIT.txt`.
- ONNX Runtime: Copyright (c) Microsoft. MIT — `licenses/onnxruntime-MIT.txt`.
- sherpa-onnx: Copyright (c) k2-fsa. Apache-2.0 — `licenses/sherpa-onnx-Apache-2.0.txt`.
- Tauri, Tokio, and other Rust crates: see `licenses/THIRD-PARTY-RUST.json` and
  `licenses/THIRD-PARTY-RUST.txt`.
- npm packages: see `licenses/THIRD-PARTY-NPM.json`; dev-only packages are summarized in
  `licenses/THIRD-PARTY-NPM-DEV.txt`.
- Bundled AI models (e5, bge, GoEmotions): MIT — `licenses/AI-MODELS-MIT.txt`.
- Fonts: Inter / JetBrains Mono — SIL OFL 1.1 — `licenses/Inter-OFL.txt`,
  `licenses/JetBrainsMono-OFL.txt`.
- VRM avatars: VRM Public License 1.0 — `licenses/VRM-Public-License-1.0.txt` and the
  embedded metadata in each `.vrm`.
- Mixamo: official binaries only; see `licenses/Mixamo-Adobe-Notice.txt`. No raw FBX in the
  public source repository.
- Provider names and logos: trademarks of their owners; see `licenses/Provider-Trademarks.txt`.
- Models, voices, character cards, and lorebooks: licensed by their respective authors; you
  are responsible for complying with their terms (see EULA §8).
