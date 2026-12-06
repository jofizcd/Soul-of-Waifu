# Contributing & Community Guidelines
Thank you for your interest in **Soul of Waifu (SoW)**!
This document outlines how this project is maintained, why external code contributions 
are not accepted, and how you can actively participate through bug reports, feature 
discussions, and community content creation.
---
## 1. Project Governance: The Single-Author Model
Soul of Waifu is an author-driven, single-maintainer engineering project designed, 
written, and maintained exclusively by **Jofi (@jofizcd)**.
The source code is publicly accessible under the **Soul of Waifu End-User License Agreement
(EULA / SoW-SAL 1.0)** for security audits, personal learning, and transparency.
**This is not an open-source project.**
### Why Pull Requests (PRs) Are Not Accepted
To maintain strict architectural consistency, low memory overhead (Rust / Tauri 2 / Svelte 5), 
and release stability without corporate overhead, **this repository does not accept external Pull Requests (PRs), unsolicited code modifications, or branch merges.**
* Any Pull Request submitted to this repository will be closed without technical review.
* This policy is not personal: managing external code contributions requires complex Contributor 
  License Agreements (CLAs) and review capacity that a solo developer cannot sustain.
---
## 2. How You Can Contribute
While the core codebase is maintained by a single author, community participation is vital to 
the growth of the Soul of Waifu ecosystem. You can contribute in four meaningful ways:
### A. Reporting Bugs (GitHub Issues)
Finding edge cases, hardware-specific crashes, and regressions helps make the app stable. 
See the reporting instructions below.
### B. Creating User-Generated Content (UGC) & Community Posts
The Soul of Waifu platform thrives on creative content and community feedback. You can build and share:
* **Character Cards**;
* **Soul Stage Scenes & Lorebooks**;
* **SoW Live Character Models** built in SoW Live Studio for the Soul of Waifu ecosystem so users can share custom avatars everywhere.

Share your creations directly through the **Soul Hub** in-app catalog, on the official subreddit **r/SoulOfWaifuAI**, or in the Discord server [**Way to Jofistar**](https://discord.com/invite/6vFtQGVfxM). 
On Reddit, users are also welcome to publish guides and tutorials, personal impressions and showcases, user-generated content, issue/problem reports, and feature suggestions for improving the program.
No code pull requests are needed to publish content!
### C. Ideation & Feature Suggestions
If you have creative ideas for mechanics, UI improvements, or prompt templates:
* Post in **GitHub Discussions**;
* Share concepts on the official subreddit: **r/SoulOfWaifuAI**;
* Discuss them with fellow roleplayers in our Discord server and Telegram channel.
The author actively reads community feedback, though implementation remains at the author's sole discretion.
### D. Security Vulnerability Disclosures
If you discover a security vulnerability (such as a sandbox escape, tool permissions bypass, or Web Bridge leak), 
**do not open a public issue**. Follow the private reporting process outlined in `SECURITY.md`.
---
## 3. How to Report a Bug (Issue Guidelines)
Before opening a bug report, please verify the following:
1. **You are using an Official Release:** The issue must be reproducible on an official binary 
   downloaded from GitHub Releases, itch.io, the Discord server "Way to Jofistar", or the official Telegram channel. Custom builds from source 
   are supported only if the issue reproduces identically on official builds.
2. **You are on the Latest Version:** Ensure your application is updated to the latest available release.
3. **No Duplicate Issues:** Check both open and closed GitHub Issues to confirm the bug hasn't already been reported.
### What to Include in Your Report:
* **System Environment:** OS version, CPU, GPU model, and driver version.
* **LLM Engine:** Local backend (llama.cpp build / Vulkan / CUDA / CPU) or Cloud Provider.
* **Clear Steps to Reproduce:** Exact sequence of user actions leading to the bug.
* **Expected vs. Actual Behavior:** What should have happened versus what actually occurred.
* **Application Logs:** the fastest way is the in-app button — **Settings -> Updates & Support ->
  "Build report"**: it collects the version, the system and the last log lines into one block with
  character names and absolute paths already redacted. Preview it, copy it, paste it into the issue.
  Raw `sow_*.log` files live in the `logs/` folder next to the program.
> ⚠️ **PRIVACY WARNING:** Raw log files contain character names, file paths and system details
> (no chat message text, but still personal). Prefer the redacted in-app report.
> If you attach raw logs, inspect them first and remove private API keys or personal credentials
> before attaching them to a public issue!
*Issues without actionable reproduction steps, missing logs, or argumentative rants will be closed.*
---
## 4. Community Channels & Support
Join our official community platforms to connect with other users, share character cards, and get help:
* **Official Subreddit:** [r/SoulOfWaifuAI](https://www.reddit.com/r/SoulOfWaifuAI) (English-first community showcase & news)
* **Discord Community:** [Discord Server](https://discord.com/invite/6vFtQGVfxM)
* **Telegram Channel:** [t.me/waytojofistar](https://t.me/waytojofistar)
* **Official Repository:** [https://github.com/jofizcd/Soul-of-Waifu](https://github.com/jofizcd/Soul-of-Waifu)
### Supporting Development
Soul of Waifu is developed independently without venture capital or intrusive cloud subscriptions. 
If you enjoy the software and wish to support its ongoing development, voluntary sponsorships 
are available via **Boosty** and **Donation Alerts**. 
Links are available in the main `README.md`.
*Voluntary financial support is a gift and does not confer code review rights, ownership, or special control over the project's roadmap.*