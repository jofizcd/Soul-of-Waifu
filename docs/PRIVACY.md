# Privacy Policy — Soul of Waifu

**Effective date:** 2 December 2026
**Contact:** soulofwaifu@protonmail.com
**Repository:** https://github.com/jofizcd/Soul-of-Waifu

This document describes how Soul of Waifu ("SoW", "the Software") handles data. It is a
plain-language description of the current product behavior; it is not legal advice and does
not replace the terms of third-party services that you choose to use.

## 1. Summary

- The Author operates **no telemetry, analytics, advertising, or crash-reporting servers**.
- The Author does **not** receive your conversations, characters, memory files, logs, or API
  keys.
- SoW stores its data **locally** on your device.
- Data leaves your device only when **you** configure or trigger a third-party service, such
  as a cloud LLM provider, model download, Soul Hub (Gateway / Chub AI / Botbooru), Discord,
  cloud TTS, translation, web search, or an external image-generation endpoint.
- The Companion's **Context awareness** feature reads the active window title and idle time
  locally; it is not sent to the Author.

## 2. Data stored locally

Depending on which features you use, SoW may store the following on your device:

| Data | Typical location | Purpose |
|---|---|---|
| Settings | `app/configuration/settings.json` | Application preferences |
| API keys and provider credentials | `app/configuration/api.json` | Authentication to providers you configure |
| Character index and character shards | `app/configuration/characters.json`, `app/configuration/characters/` | Characters, chats, messages, variables |
| UI state and working data | `app/data/` | Interface state, memory, scenes, attachments, caches |
| Models and voice packs | `app/models/`, `app/utils/` | Local TTS/STT and content-pack models |
| Cache | `app/cache/` | Avatars and generated media |
| Logs | `logs/` | Diagnostics and support |
| Backups | `Backups/` | `.sowpack` exports and safety snapshots |
| Consent record | `app/configuration/consent.json` | Proof that you accepted the EULA and confirmed 18+ |

The exact location depends on whether SoW runs in portable mode or uses the operating system's
application-data directory:
- **Portable mode (including the Windows installer):** Official Windows builds—both standalone
  archives and installations created by the NSIS installer—place a `.sow-portable` marker next to
  the executable, keeping all local data (`app/`, `app-data/`, `logs/`, `Backups/`) inside the
  application folder so it can be moved (for example, to a USB drive) as a self-contained setup.
- **OS application-data mode:** Read-only system installations without a `.sow-portable` marker
  (such as Linux system packages, unconfigured AppImage builds, or macOS `.app` bundles) and
  unconfigured source/dev builds store data in the operating system's standard application-data
  directory (unless overridden with `SOW_DATA_ROOT` or `SOW_PORTABLE=1`).

API keys are stored locally and are used only to authenticate requests to the providers you
configure. They are not sent to the Author. Do not share your `api.json`, logs, or `.sowpack`
files with third parties unless you have reviewed and redacted them.

## 3. Local context and Companion features

The Companion can use local context to react to your activity:

- **Context awareness:** the active window title and idle time may be read locally.
- **Vision and screenshots:** screenshots are captured only through features or tools that
  you enable or invoke, subject to the permissions you configure.
- **Clipboard, application control, media control, file operations:** used only through
  tools that you enable or approve.

These signals are processed locally by the Companion runtime. They are not sent to the
Author. You can disable Context awareness in the Companion settings.

## 4. Third-party services and data flows

SoW does not proxy your data through Author-operated servers. When you use a third-party
service, your device communicates with that service directly. Depending on your configuration,
this may include:

- **Cloud LLM providers** (for example OpenAI, Anthropic, Google, OpenRouter, DeepSeek, Grok,
  Mistral, Qwen, Z.AI, Player2): prompts, conversation context, attachments, and model
  parameters are sent to the provider you select. The provider's terms and privacy policy
  apply.
- **Local LLM engines** (llama.cpp): prompts remain on your device unless you configure a
  remote endpoint.
- **Model and content downloads** (for example Hugging Face, GitHub Releases): the requested
  model or pack, your IP address, and standard HTTP metadata are visible to the host.
- **Soul Hub (Gateway & Community Catalogs):** requests to GitHub-hosted Soul registries,
  Chub AI, and Botbooru are made directly from your device when you browse or download cards,
  lorebooks, or scenes.
- **Discord:** the Discord bot and Rich Presence features connect to Discord under Discord's
  terms. Messages and presence data are handled by Discord.
- **TTS/STT engines:** local **sherpa-onnx** models (**Supertonic**, **Kokoro**, **Piper**,
  **Zipformer RU**, **Whisper Base**, **Silero VAD**) run completely offline on your device.
  When you select **Edge-TTS**, a **Custom** OpenAI-compatible TTS endpoint, or an external
  **AllTalk-Server**, text is sent to the configured service.
- **Translation, web search, HTTP browsing, MCP servers, and image generation:** text, queries,
  visited URLs, MCP calls, or prompts are sent only to the service you configure or trigger
  (such as Google Translate, DuckDuckGo/SearXNG, external MCP endpoints, or **Automatic1111**
  / **ComfyUI** — local by default unless you specify a remote server URL).
- **Updates:** the updater checks the configured GitHub Releases endpoint.
- **Web Bridge:** if enabled, SoW runs a local network server for browser access. It is
  intended for your local network; do not expose it to the public internet without additional
  protection.

The Author does not control these third parties and is not responsible for their retention,
billing, availability, or privacy practices. Review their terms before sending sensitive
data.

## 5. Logs and support reports

SoW writes local logs for diagnostics. Logs may contain character names, file paths, model
names, and error details; they do not contain full chat text by design, but you should inspect
them before sharing. The in-app support report is assembled locally and copied to your
clipboard; it is not sent automatically. It redacts character names and absolute paths
according to the current implementation. You decide whether to paste it into a GitHub issue.

## 6. Retention and deletion

Local data remains on your device until you delete it. You can delete individual characters,
chats, attachments, models, or backups in the app. Uninstalling SoW or deleting the portable
folder removes the local data stored in that folder, including characters, settings, logs, and
backups. Data held by third-party providers is governed by their retention policies; contact
the provider to delete it.

## 7. Children and age

SoW is intended for people aged 18 or older who have the legal capacity to accept the EULA
under applicable law. The Author does not knowingly collect data from children. The app
asks you to confirm your eligibility before use.

## 8. Security

Data is stored on your device under your operating-system account. You are responsible for
disk encryption, backups, access control, and protecting your API keys. No method of storage
or transmission is perfectly secure.

## 9. Changes

This policy may be updated as the Software changes. The current version is published in the
official repository. Material changes will be reflected in the repository and, where
appropriate, in the app's consent flow.

## 10. Contact

Privacy questions: soulofwaifu@protonmail.com
Issues: https://github.com/jofizcd/Soul-of-Waifu/issues
