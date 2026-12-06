# licenses/ — Soul of Waifu v3.0.0

This folder ships with the official binaries and documents the third-party components used by
the project. The project itself is covered by [`../docs/EULA.txt`](../docs/EULA.txt)
(EULA / SoW-SAL 1.0); `LICENSE.md` is only a pointer.

## Generated manifests

- `THIRD-PARTY-NPM.json` — 19 production/npm runtime entries, generated 2026-12-02 with
  `npx license-checker --production --json --out licenses/THIRD-PARTY-NPM.json`.
- `THIRD-PARTY-NPM-DEV.txt` — 11 build-time devDependencies, generated with
  `npx license-checker --development`; these are not shipped in the runtime bundle.
- `THIRD-PARTY-RUST.json` — 762 crates including the root crate, generated 2026-12-02 with
  `cargo about generate --format json --locked -o ../licenses/THIRD-PARTY-RUST.json`.
- `THIRD-PARTY-RUST.txt` — human-readable summary of the Rust graph, license counts, MPL
  components, and the root-crate note.

The root crate `Soul-of-Waifu` uses `license-file = "../docs/EULA.txt"`; `cargo about` marks
it as `Unknown` because Cargo metadata has no SPDX license expression. Treat it as covered by
the EULA, not as a third-party component.

## Verbatim texts

- `*-MIT.txt`, `*-ISC.txt`, `*-BSD-*.txt`, `*-Apache*` — verbatim upstream texts.
- `Inter-OFL.txt`, `JetBrainsMono-OFL.txt` — font licenses.
- `AI-MODELS-MIT.txt` — MIT notice for the bundled e5, bge, and GoEmotions models.
- `VRM-Public-License-1.0.txt` — VRM avatar license notice and link.
- `Mixamo-Adobe-Notice.txt` — official-binary-only Mixamo notice.
- `Provider-Trademarks.txt` — provider name/logo trademark notice.
- `CUDA-NOTICE.txt` — NVIDIA CUDA redistributable notice.
- `llama.cpp-MIT.txt`, `onnxruntime-MIT.txt`, `sherpa-onnx-Apache-2.0.txt` — bundled
  runtime texts.

## Notes

- MPL/LGPL components are kept unmodified with their notices preserved.
- `espeak-ng-data` (GPL-3.0) is not bundled and is downloaded only on explicit user action.
- Raw Mixamo FBX files are **not** included in the public source repository; they ship only
  in official release binaries and are not raw-redistributable.
