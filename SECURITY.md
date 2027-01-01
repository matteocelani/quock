# Security Policy

Quock is a solo-maintained, unofficial client for [Ollama Cloud](https://ollama.com). It ships to the App Store, the Mac App Store and Google Play, so security reports are taken seriously.

## Scope

In scope: the **Quock app** and how it talks to Ollama Cloud — the request-signing path, the device keypair, local data handling, and on a Mac how Quock talks to the Ollama installed there.

The security boundary is the **Ed25519 device keypair**: it's generated on first launch, lives only in `expo-secure-store`, and signs every API request (no passwords, tokens, OAuth, or cookies). Conversations are stored locally on the device; only the message in flight reaches the cloud.

On a Mac with Ollama installed, Quock calls that Ollama on the same Mac (`http://127.0.0.1:11434`, or the address you set, never another machine) and does not sign those calls: Ollama signs its own cloud requests with its own account. Quock never reads Ollama's keys or files. Without Ollama, the keypair above is used.

Out of scope: Ollama, Inc.'s servers, accounts, or the Ollama app and runtime, on a Mac too (report those to [ollama/ollama](https://github.com/ollama/ollama)); third-party dependencies (report upstream); cosmetic UI issues and documentation typos.

## Reporting a vulnerability

**Please report privately — do not open a public issue.**

- Preferred: GitHub's **"Report a vulnerability"** (the repository's *Security* tab → *Advisories*).
- Or email the maintainer (address is in the git history / GitHub profile).

Include what you can: affected version, platform (iOS, iPadOS, macOS or Android), steps to reproduce, and impact.

As a one-person project, triage is best-effort — expect an acknowledgement within a few days. Once a fix ships, credit is given in the release notes unless you prefer otherwise.
