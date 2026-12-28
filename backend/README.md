# Multi-AI Platform

Production-ready multi-provider AI chat, coding workspace and agent orchestration platform.
Users connect multiple AI providers/accounts, chat with any model, and run orchestrated tasks
where agents **automatically hand off** to the next provider when one hits a context limit,
quota, billing error or outage — resuming from a database checkpoint without repeating work.

## Run
```bash
npm install
PORT=8080 npm start
# open http://localhost:8080 — first account becomes admin
```
Works out of the box with the built-in Manus LLM provider (server env `OPENAI_API_BASE` /
`OPENAI_API_KEY`). Add your own keys in **Providers & Keys** for OpenAI, Anthropic, Google,
DeepSeek, Groq, Mistral, xAI, OpenRouter, Together, Fireworks, Cohere, Ollama or any
OpenAI-compatible endpoint.

## Architecture
- `server/index.js` — Express API: auth (Argon2id + httpOnly sessions + CSRF), chat with failover,
  projects/workspace, tasks, GitHub, connectors, updates, admin/audit. Security headers, strict CORS,
  rate limiting, SSRF guard, gzip compression, static caching.
- `server/providers.js` — adapter per provider (OpenAI-compatible generic + Anthropic/Google/Cohere),
  model discovery, connection tests, error classification (rate_limit/auth/billing/context/transient).
- `server/orchestrator.js` — Planner→Coding→Testing… loop with DB checkpoints, structured handoffs,
  budget/token guards, exponential-backoff retries, priority-based account selection, restart recovery.
- `server/connectors.js` — GitHub REST client (repos/files/branches/PRs/issues/commits/Actions) +
  26-service catalog with honest capability flags.
- `server/crypto.js` — AES-256-GCM credential vault (master key in `data/.vault-key`, set `VAULT_KEY` in prod).
- `server/db.js` — SQLite (WAL) schema + migrations for users, providers, conversations, projects,
  tasks, checkpoints, handoffs, runs, usage, connectors, releases, audit. Indexes on hot paths.
- `public/` — PWA dashboard (dark/light, responsive sidebar, skeleton loaders, optimistic chat,
  debounced search, task monitor, update popup with Download & Update / Later).

## Key env vars
`PORT`, `VAULT_KEY` (64-hex or base64 32-byte; strongly recommended in production), `JWT_SECRET`,
`CORS_ORIGIN`, `ALLOW_LOCAL_PROVIDERS=1` (only if you intentionally use localhost Ollama),
`DB_PATH`, `NODE_ENV=production` (secure cookies).

## Tests
`npm test` — vault, provider catalog, error classification, SSRF guard, cost model.

## Honest scope notes
- GitHub is fully implemented. Other connectors verify tokens where a simple live check exists
  (Slack/Notion/Figma/Linear) and otherwise stay “untested” until their API client ships — no fake states.
- Code execution is static-check only; untrusted code is never run on the server. Use GitHub Actions/sandboxes.
- Updates use the web/PWA model (verified release + service-worker activation on reload), not silent installs.
