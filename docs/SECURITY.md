# Security Policy
Soul of Waifu (SoW) integrates autonomous artificial intelligence capabilities with local 
operating system features—including screen capture, clipboard inspection, application controls, 
file operations, and a local network server (Web Bridge). 
Because the software interacts directly with host operating system APIs, security vulnerabilities 
are treated with high priority.
---
## 1. Supported Versions
Security updates, patches, and advisories are provided **strictly for the latest official release**.
| Version | Supported          | Notes                                     |
| :------ | :----------------- | :---------------------------------------- |
| 3.0.x   | ✅                 | Active release branch                     |
| < 3.0.0 | ❌                 | Deprecated (Python/PyQt legacy codebase)  |
Users are strongly advised to run only official release builds from verified project channels 
(GitHub Releases, itch.io, the Discord server ["Way to Jofistar"](https://discord.com/invite/6vFtQGVfxM),
or the official Telegram channel) and to keep the application updated.
---
## 2. Reporting a Vulnerability
**DO NOT report security vulnerabilities via public GitHub Issues, pull requests, or public community channels.**
Public disclosure places all active users at risk before a protective patch can be engineered and distributed.
### The Private Disclosure Channel
Security disclosures must be submitted exclusively through **GitHub Private Vulnerability Reporting**:
1. Navigate to the official repository: [https://github.com/jofizcd/Soul-of-Waifu](https://github.com/jofizcd/Soul-of-Waifu)
2. Click on the **Security** tab located under the repository name.
3. In the left navigation menu, click **Advisories** (or **Report a vulnerability**).
4. Click the green **"Report a vulnerability"** button.
5. Fill out the private disclosure form with full technical details.
This opens a confidential, cryptographically secure direct communication thread visible only to you and the author.
---
## 3. What to Include in Your Report
To help me investigate, verify, and resolve the issue quickly, please provide:
- **Vulnerability Category:** (e.g., Sandbox Escape, Path Traversal, Web Bridge Authentication Bypass, Tool Calling Permission Escalation, Prompt Injection leading to unapproved code execution).
- **Affected Version:** Exact application build number and environment (OS version, GPU architecture).
- **Step-by-Step Proof of Concept (PoC):** Minimal reproducible steps, scripts, or malicious character card samples showing the exploit.
- **Impact Assessment:** What an attacker or malicious prompt can achieve (e.g., arbitrary file write, exfiltration of stored API keys, unauthorized LAN interaction).
---
## 4. In-Scope Security Areas
I particularly welcome audit findings and reports concerning:
* **Tool Calling & Permission Sandboxing:** Bypassing the approval dialog (`requiresApproval`) to execute desktop tools (`take_screenshot`, `app_control`, `gui_action`, `read_clipboard`) without user consent.
* **Tauri IPC & Storage Boundaries:** Arbitrary filesystem read/write vulnerabilities outside the application's designated `app/data/` or sandbox folders.
* **Web Bridge Network Security:** Authentication token leaks, remote code execution via local WebSockets, DNS-Rebinding attacks, or LAN-based command injection.
* **Prompt Injection Defense:** Scenarios where untrusted external content (e.g., imported cards or web-scraped data) bypasses system guardrails to invoke dangerous OS actions.
* **Credential Protection:** Unauthorized exfiltration of stored cloud API keys (OpenAI, Anthropic, OpenRouter, etc.) through logs or exported backup archives (`.sowpack`).
---
## 5. Out of Scope
The following are **NOT** considered actionable vulnerabilities:
- Theoretical vulnerabilities requiring physical access or full administrative/root compromise of the host operating system.
- Standard linguistic hallucinations or conversational errors made by local or cloud language models that do not trigger system-level actions.
- Performance degradation or Denial of Service (DoS) caused by loading GGUF models that exceed the host machine's physical RAM/VRAM capacity.
- Outages, rate limits, or billing disputes involving third-party cloud inference providers.
---
## 6. Coordinated Disclosure & Response Policy
- **Single-Author Capacity:** Soul of Waifu is maintained by an independent solo developer. Reports are reviewed on a best-effort basis as swiftly as personal capacity allows.
- **Responsible Disclosure Window:** We ask security researchers to allow a reasonable coordinated disclosure window (typically 30 to 60 days from initial confirmation) to engineer, test, and release a patch before publishing details or PoCs.
- **No Bug Bounty Program:** Soul of Waifu is a source-available freeware project. **There is no monetary compensation or cash bounty program.** 
- **Attribution & Recognition:** If you discover a verified vulnerability and coordinate responsible disclosure, you will be publicly credited and thanked in the official release notes and GitHub Security Advisory (unless you request to remain anonymous).