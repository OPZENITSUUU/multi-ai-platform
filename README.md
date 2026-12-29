# Multi-AI Platform

Multi-provider AI platform — chat, coding workspace aur agent orchestration jahan agents
**automatically handoff** karte hain next provider ko jab ek provider context limit, quota,
billing error ya outage hit kare — DB checkpoint se resume karke bina work repeat kiye.

Is repo me do hise hain:

| Folder | Kya hai |
|---|---|
| `android-app/` | Native Android app — Kotlin + Jetpack Compose + Material 3 (`com.multiai.platform`, minSdk 26 / Android 8+, compile/target SDK 35) |
| `backend/` | Node/Express backend + web client (port 8080) — auth, providers, orchestrator, GitHub client, encrypted vault |

## Features

- **Multi-provider chat** — OpenAI, Anthropic, Google, DeepSeek, Groq, Mistral, xAI,
  OpenRouter, Together, Fireworks, Cohere, Ollama, ya koi bhi OpenAI-compatible endpoint.
- **Apni API keys add karo** — *Providers & Keys* me key add karo aur **account ka naam**
  set karo (jaise "Mera OpenAI", "Work Anthropic"). Keys server vault me AES-256-GCM
  encrypted store hoti hain.
- **Auto handoff orchestration** — Planner → Coding → Testing loop DB checkpoints ke sath;
  priority-based account selection, exponential-backoff retries, restart recovery.
- **Native Android app** — 30 screens, 5-tab navigation, phone-first layout, keyboard-aware
  chat, signed release + debug builds, in-app update approval flow.
- **Billing note** — Jo AI spend hota hai uska bill **provider ko** jata hai (tumhari apni
  API keys = tumhara provider bill). App per-dollar koi fee nahi leti. Built-in Manus AI
  platform side se covered/configured hai.

## Backend chalao

```bash
cd backend
npm install
PORT=8080 npm start
# open http://localhost:8080 — pehla account admin ban jata hai
```

Docker:

```bash
cd backend
docker build -t multi-ai-backend .
docker run -p 8080:8080 -v multi-ai-data:/app/data multi-ai-backend
```

Backend env (`OPENAI_API_BASE` / `OPENAI_API_KEY`) se built-in Manus LLM provider kaam karta
hai. Production me `VAULT_KEY` set karo (warna `data/.vault-key` auto-generate hoga).

Android app me sign-in/sign-up se pehle **Server settings** me apne reachable backend ka origin save/test karo (for example `https://your-server.example`, without `/api`). On a phone, `localhost` means the phone itself; for a local server use its LAN IP, such as `http://192.168.1.10:8080` on the same Wi-Fi.

## Android app build karo

```bash
cd android-app
./gradlew assembleDebug      # debug APK
./gradlew assembleRelease    # signed release APK
```

Release signing ke liye `keystore.properties` banao (gitignored — repo me nahi jata):

```properties
storeFile=/path/to/release.jks
storePassword=***
keyAlias=multiai
keyPassword=***
```

Ya env vars use karo: `KEYSTORE_PASSWORD` / `KEY_PASSWORD`.

APK outputs:

- `app/build/outputs/apk/debug/app-debug.apk`
- `app/build/outputs/apk/release/app-release.apk`

## Version

- Android `1.2.2` (versionCode 7) — server URL setup, auth connection diagnostics, and login/signup fixes.
- Backend `1.0.0`.

## Tests

```bash
cd backend && npm test
```
