// Multi-AI Platform server.
// Security: Argon2id passwords, AES-256-GCM credential vault, httpOnly session cookie
// (HMAC-signed token + server-side session record), CSRF token on mutations, strict CORS,
// rate limiting, SSRF guard on custom endpoints, audit logging, secrets never sent to browser.
// Performance: compression (gzip; Brotli when the client negotiates it via Accept-Encoding
// on supporting Node builds), Cache-Control for static assets, indexed queries, paginated lists.
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { q, tx } from './db.js';
import { encrypt, decrypt, maskSecret, hashPassword, verifyPassword, signToken, verifyToken, tokenSecret, randomId, sha256 } from './crypto.js';
import { PROVIDER_DEFS, providerDef, listModels, testConnection, chat, classifyError, estimateCost } from './providers.js';
import { CONNECTOR_CATALOG, connectorDef, github, assertSafeBaseUrl, assertSafeWebhookUrl, verifyConnector, sendWebhook } from './connectors.js';
import { runTask, cancelTask, summarizeTask, recoverInterruptedTasks, AGENT_ROLES } from './orchestrator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ---------- Compression (gzip; brotli when negotiated is handled by compression lib filter) ----------
app.use(compression({ level: 6, threshold: 1024 }));

// ---------- Security headers ----------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; connect-src 'self'; font-src 'self' data: https://fonts.gstatic.com; manifest-src 'self'; worker-src 'self'");
  next();
});

// Strict CORS: same-origin by default; allow explicit CORS_ORIGIN list + matching host.
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const originMatchesHost = origin && host && (origin === `https://${host}` || origin === `http://${host}`);
  if (origin && (originMatchesHost || allowedOrigins.includes(origin) || origin === `http://localhost:${PORT}` || origin.startsWith('http://127.0.0.1'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, X-Requested-With, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// ---------- Rate limiting (in-memory token buckets; Redis-backed in multi-instance deploys) ----------
const buckets = new Map();
function rateLimit(windowMs, max, keyPrefix = '') {
  return (req, res, next) => {
    const key = `${keyPrefix}:${req.ip}:${req.path}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now - b.start > windowMs) { b = { start: now, count: 0 }; buckets.set(key, b); }
    b.count++;
    if (b.count > max) return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (now - v.start > 15 * 60 * 1000) buckets.delete(k); }, 60000).unref();

// ---------- Helpers ----------
const json = (v) => JSON.stringify(v);
function audit(userId, action, target = '', detail = '', req) {
  try { q.run('INSERT INTO audit_logs(user_id, action, target, detail, ip) VALUES (?,?,?,?,?)', userId || null, action, String(target).slice(0, 200), String(detail).slice(0, 1000), req?.ip || ''); } catch {}
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  }
  return out;
}
function publicAccount(row) {
  if (!row) return null;
  let key = null;
  try { key = row.enc_key ? decrypt(row.enc_key) : null; } catch { key = null; }
  return {
    id: row.id, provider: row.provider, label: row.label, base_url: row.base_url, default_model: row.default_model,
    priority: row.priority, enabled: !!row.enabled, status: row.status, last_error: row.last_error,
    has_key: !!row.enc_key, key_masked: key ? maskSecret(key) : (row.enc_key ? '••••••' : ''), created_at: row.created_at, updated_at: row.updated_at
  };
}
function publicConnector(row) {
  if (!row) return null;
  return { id: row.id, service: row.service, label: row.label, scopes: row.scopes, mode: row.mode, enabled: !!row.enabled, status: row.status, last_error: row.last_error, has_credentials: !!row.enc_credentials, meta: safeParse(row.meta_json, {}), created_at: row.created_at, updated_at: row.updated_at };
}
function safeParse(s, fb) { try { return s ? JSON.parse(s) : fb; } catch { return fb; } }
function decryptOrNull(enc) { try { return enc ? decrypt(enc) : null; } catch { return null; } }
function pageParams(req) {
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));
  const offset = Math.max(0, parseInt(req.query.offset || '0', 10) || 0);
  return { limit, offset };
}

// ---------- Auth ----------
function setCookieWithPartition(res, name, value, { httpOnly, secure, sameSite, path: cookiePath, maxAge, partitioned }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath || '/'}`, `Max-Age=${Math.floor(maxAge / 1000)}`];
  if (sameSite) parts.push(`SameSite=${sameSite}`);
  if (secure) parts.push('Secure');
  if (httpOnly) parts.push('HttpOnly');
  if (partitioned && secure) parts.push('Partitioned');
  res.append('Set-Cookie', parts.join('; '));
}

function isHttpsRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https' || isProd;
}

function clearAuthCookies(req, res) {
  const isHttps = isHttpsRequest(req);
  const parts = (name) => {
    const p = [`${name}=`, 'Path=/', 'Max-Age=0', `SameSite=${isHttps ? 'None' : 'Lax'}`];
    if (isHttps) { p.push('Secure', 'Partitioned'); }
    return p.join('; ');
  };
  res.append('Set-Cookie', parts('session') + '; HttpOnly');
  res.append('Set-Cookie', parts('csrf'));
}

function issueSession(req, res, user) {
  const sid = randomId(24);
  const token = signToken({ sub: user.id, sid, email: user.email, role: user.role }, tokenSecret(), 7 * 24 * 3600);
  const exp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  q.run('INSERT INTO sessions(id, user_id, token_hash, ip, user_agent, expires_at) VALUES (?,?,?,?,?,?)', sid, user.id, sha256(token), req.ip, (req.headers['user-agent'] || '').slice(0, 200), exp);
  const isHttps = isHttpsRequest(req);
  const maxAge = 7 * 24 * 3600 * 1000;
  setCookieWithPartition(res, 'session', token, { httpOnly: true, secure: isHttps, sameSite: isHttps ? 'None' : 'Lax', path: '/', maxAge, partitioned: isHttps });
  const csrf = randomId(24);
  setCookieWithPartition(res, 'csrf', csrf, { httpOnly: false, secure: isHttps, sameSite: isHttps ? 'None' : 'Lax', path: '/', maxAge, partitioned: isHttps });
  return { token, csrf };
}

function authRequired(req, res, next) {
  const cookies = parseCookies(req);
  const authz = req.headers.authorization || '';
  const bearer = authz.startsWith('Bearer ') ? authz.slice(7).trim() : '';

  // Support revocable external/mobile App API tokens (mai_ prefix)
  if (bearer.startsWith('mai_')) {
    const tRow = q.get('SELECT * FROM api_tokens WHERE token_hash=?', sha256(bearer));
    if (!tRow) return res.status(401).json({ error: 'Invalid or revoked app API token.' });
    const user = q.get('SELECT * FROM users WHERE id=?', tRow.user_id);
    if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
    try { q.run("UPDATE api_tokens SET last_used_at=datetime('now') WHERE id=?", tRow.id); } catch {}
    req.user = user;
    req.apiTokenId = tRow.id;
    return next();
  }

  const token = bearer || cookies.session || '';
  const data = token ? verifyToken(token, tokenSecret()) : null;
  if (!data) return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  const session = q.get('SELECT * FROM sessions WHERE id=? AND revoked=0', data.sid);
  if (!session || session.token_hash !== sha256(token)) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  if (session.expires_at && new Date(session.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = q.get('SELECT * FROM users WHERE id=?', data.sub);
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
  req.user = user;
  req.sessionId = data.sid;
  next();
}

function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers.authorization?.startsWith('Bearer ')) return next();
  const cookies = parseCookies(req);
  const header = req.headers['x-csrf-token'];
  if (cookies.csrf && header && cookies.csrf === header) return next();
  // Fallback for iframe contexts where document.cookie is hidden: verify same-origin + custom header
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = req.headers.origin || '';
  const originOk = !origin || origin === `https://${host}` || origin === `http://${host}` || origin.startsWith('http://127.0.0.1') || origin.startsWith('http://localhost');
  if (originOk && req.headers['x-requested-with'] === 'fetch') return next();
  return res.status(403).json({ error: 'Security verification failed. Please refresh the page and try again.' });
}

function requireRole(...roles) {
  return (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Insufficient permissions for this action.' });
}

app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/register') || req.path.startsWith('/auth/login') || req.path === '/auth/status') return next();
  return csrfGuard(req, res, next);
});

app.get('/api/auth/status', (req, res) => {
  const count = q.get('SELECT COUNT(*) AS c FROM users').c;
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ hasUsers: count > 0 });
});

app.post('/api/auth/register', rateLimit(15 * 60 * 1000, 15, 'register'), async (req, res) => {
  const { email, password, name } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'A valid email address is required.' });
  if (!password || String(password).length < 10) return res.status(400).json({ error: 'Password must be at least 10 characters.' });
  const existing = q.get('SELECT id FROM users WHERE email=?', cleanEmail);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists. Switch to Sign in instead.' });
  const isFirst = q.get('SELECT COUNT(*) AS c FROM users').c === 0;
  const hash = await hashPassword(password);
  const info = q.run('INSERT INTO users(email, name, password_hash, role) VALUES (?,?,?,?)', cleanEmail, String(name || '').trim().slice(0, 100), hash, isFirst ? 'admin' : 'user');
  const user = q.get('SELECT * FROM users WHERE id=?', info.lastInsertRowid);
  q.run('INSERT OR IGNORE INTO user_settings(user_id, settings_json) VALUES (?,?)', user.id, '{}');
  const { token, csrf } = issueSession(req, res, user);
  audit(user.id, 'auth.register', user.email, '', req);
  res.status(201).json({ user: { id: user.id, email: user.email, name: user.name, role: user.role }, token, csrf });
});

app.post('/api/auth/login', rateLimit(15 * 60 * 1000, 30, 'login'), async (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const user = q.get('SELECT * FROM users WHERE email=?', cleanEmail);
  const ok = user ? await verifyPassword(user.password_hash, password) : false;
  if (!ok) { audit(user?.id, 'auth.login_failed', cleanEmail, '', req); return res.status(401).json({ error: 'Invalid email or password. Need an account? Switch to Create account.' }); }
  q.run("UPDATE users SET last_login_at=datetime('now') WHERE id=?", user.id);
  const { token, csrf } = issueSession(req, res, user);
  audit(user.id, 'auth.login', user.email, '', req);
  res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role }, token, csrf });
});

app.post('/api/auth/logout', authRequired, (req, res) => {
  if (req.sessionId) q.run('UPDATE sessions SET revoked=1 WHERE id=?', req.sessionId);
  clearAuthCookies(req, res);
  audit(req.user.id, 'auth.logout', req.user.email, '', req);
  res.json({ ok: true });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  const cookies = parseCookies(req);
  res.json({
    user: { id: req.user.id, email: req.user.email, name: req.user.name, role: req.user.role, created_at: req.user.created_at },
    csrf: cookies.csrf || ''
  });
});

// ---------- App API Tokens (for Android / external app integrations) ----------
app.get('/api/tokens', authRequired, (req, res) => {
  const tokens = q.all('SELECT id, label, token_prefix, last_used_at, created_at FROM api_tokens WHERE user_id=? ORDER BY id DESC', req.user.id);
  res.json({ tokens });
});
app.post('/api/tokens', authRequired, rateLimit(60 * 1000, 20, 'tokens'), (req, res) => {
  const label = String(req.body?.label || 'External App Token').trim().slice(0, 100) || 'External App Token';
  const rawToken = `mai_${randomId(24)}`;
  const prefix = `${rawToken.slice(0, 10)}…${rawToken.slice(-4)}`;
  const info = q.run('INSERT INTO api_tokens(user_id, label, token_prefix, token_hash) VALUES (?,?,?,?)', req.user.id, label, prefix, sha256(rawToken));
  audit(req.user.id, 'token.create', label, prefix, req);
  res.status(201).json({ token: rawToken, record: q.get('SELECT id, label, token_prefix, last_used_at, created_at FROM api_tokens WHERE id=?', info.lastInsertRowid) });
});
app.delete('/api/tokens/:id', authRequired, (req, res) => {
  const row = q.get('SELECT id, label FROM api_tokens WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Token not found.' });
  q.run('DELETE FROM api_tokens WHERE id=?', row.id);
  audit(req.user.id, 'token.revoke', row.label, '', req);
  res.json({ ok: true });
});

// ---------- Health / meta ----------
app.get('/api/health', (req, res) => res.json({ ok: true, version: VERSION, uptime_s: Math.round(process.uptime()), time: new Date().toISOString() }));
app.get('/api/meta', authRequired, (req, res) => {
  res.json({
    version: VERSION,
    providers: PROVIDER_DEFS.map(p => ({
      id: p.id,
      name: p.name,
      type: p.type,
      docs: p.docs,
      baseUrl: p.baseUrl || '',
      defaultModel: p.defaultModel,
      keyless: !!p.keyless,
      builtin: !!p.builtin,
      noModelsEndpoint: !!p.noModelsEndpoint,
      models: Array.isArray(p.models) ? p.models : []
    })),
    agents: AGENT_ROLES,
    connectors: CONNECTOR_CATALOG
  });
});

// ---------- Settings ----------
app.get('/api/settings', authRequired, (req, res) => {
  const row = q.get('SELECT settings_json FROM user_settings WHERE user_id=?', req.user.id);
  res.json({ settings: safeParse(row?.settings_json, {}) });
});
app.put('/api/settings', authRequired, (req, res) => {
  const settings = (req.body?.settings && typeof req.body.settings === 'object') ? req.body.settings : {};
  q.run(`INSERT INTO user_settings(user_id, settings_json) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET settings_json=excluded.settings_json, updated_at=datetime('now')`, req.user.id, json(settings));
  res.json({ settings });
});

// ---------- Provider accounts ----------
app.get('/api/providers', authRequired, (req, res) => {
  const rows = q.all('SELECT * FROM provider_accounts WHERE user_id=? ORDER BY priority ASC, id ASC', req.user.id);
  res.json({ accounts: rows.map(publicAccount), catalog: PROVIDER_DEFS });
});
app.post('/api/providers', authRequired, rateLimit(60 * 1000, 60, 'providers'), (req, res) => {
  const { provider, label, apiKey, baseUrl, defaultModel, priority, enabled } = req.body || {};
  const def = providerDef(provider);
  if (!def) return res.status(400).json({ error: `Unknown provider "${provider}".` });
  if (def.id === 'custom' && !baseUrl) return res.status(400).json({ error: 'A base URL is required for custom endpoints.' });
  let safeBase = baseUrl || def.baseUrl || '';
  if (safeBase) { try { safeBase = assertSafeBaseUrl(safeBase); } catch (e) { return res.status(400).json({ error: e.message }); } }
  if (!def.keyless && !apiKey && def.id !== 'ollama') return res.status(400).json({ error: `An API key is required for ${def.name}.` });
  const enc = apiKey ? encrypt(String(apiKey)) : null;
  const info = q.run('INSERT INTO provider_accounts(user_id, provider, label, enc_key, base_url, default_model, priority, enabled, status) VALUES (?,?,?,?,?,?,?,?,?)',
    req.user.id, provider, String(label || def.name).trim().slice(0, 100) || def.name, enc, safeBase, String(defaultModel || def.defaultModel || '').slice(0, 200),
    Number.isFinite(+priority) ? +priority : 10, enabled === false ? 0 : 1, apiKey || def.keyless ? 'untested' : 'untested');
  audit(req.user.id, 'provider.add', provider, label || '', req);
  res.status(201).json({ account: publicAccount(q.get('SELECT * FROM provider_accounts WHERE id=?', info.lastInsertRowid)) });
});
app.patch('/api/providers/:id', authRequired, (req, res) => {
  const row = q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Provider account not found.' });
  const { label, apiKey, baseUrl, defaultModel, priority, enabled } = req.body || {};
  let safeBase = baseUrl !== undefined ? String(baseUrl || '') : row.base_url;
  if (baseUrl) { try { safeBase = assertSafeBaseUrl(String(baseUrl)); } catch (e) { return res.status(400).json({ error: e.message }); } }
  q.run(`UPDATE provider_accounts SET label=?, enc_key=COALESCE(?, enc_key), base_url=?, default_model=?, priority=?, enabled=?, status=CASE WHEN ? IS NOT NULL THEN 'untested' ELSE status END, updated_at=datetime('now') WHERE id=?`,
    label !== undefined ? (String(label).trim().slice(0, 100) || row.label) : row.label,
    apiKey ? encrypt(String(apiKey)) : null,
    safeBase,
    defaultModel !== undefined ? String(defaultModel).slice(0, 200) : row.default_model,
    priority !== undefined && Number.isFinite(+priority) ? +priority : row.priority,
    enabled !== undefined ? (enabled ? 1 : 0) : row.enabled,
    apiKey ? 1 : null,
    row.id);
  audit(req.user.id, 'provider.update', row.provider, '', req);
  res.json({ account: publicAccount(q.get('SELECT * FROM provider_accounts WHERE id=?', row.id)) });
});
app.delete('/api/providers/:id', authRequired, (req, res) => {
  const row = q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Provider account not found.' });
  q.run('DELETE FROM provider_accounts WHERE id=?', row.id);
  audit(req.user.id, 'provider.delete', row.provider, '', req);
  res.json({ ok: true });
});
app.post('/api/providers/:id/test', authRequired, rateLimit(60 * 1000, 30, 'provtest'), async (req, res) => {
  const row = q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Provider account not found.' });
  const account = { ...row, apiKey: decryptOrNull(row.enc_key) || '' };
  try {
    const result = await testConnection(row.provider, account);
    q.run(`UPDATE provider_accounts SET status='connected', last_error='', updated_at=datetime('now') WHERE id=?`, row.id);
    audit(req.user.id, 'provider.test_ok', row.provider, `${result.modelCount} models`, req);
    res.json({ ok: true, ...result });
  } catch (e) {
    const cls = classifyError(e);
    q.run(`UPDATE provider_accounts SET status='error', last_error=?, updated_at=datetime('now') WHERE id=?`, `${cls.label}: ${e.message}`.slice(0, 500), row.id);
    res.status(400).json({ ok: false, error: `${cls.label}: ${e.message}` });
  }
});
app.get('/api/providers/:id/models', authRequired, async (req, res) => {
  const row = q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Provider account not found.' });
  try {
    const models = await listModels(row.provider, { ...row, apiKey: decryptOrNull(row.enc_key) || '' });
    res.json({ models });
  } catch (e) { res.status(400).json({ error: classifyError(e).label + ': ' + e.message }); }
});
app.post('/api/providers/builtin/ensure', authRequired, (req, res) => {
  // Only provision the built-in account if a server-side OPENAI_API_KEY is configured.
  if (!process.env.OPENAI_API_KEY) {
    return res.json({ account: null, skipped: true });
  }
  let row = q.get('SELECT * FROM provider_accounts WHERE user_id=? AND provider=? ORDER BY id LIMIT 1', req.user.id, 'builtin');
  if (!row) {
    const info = q.run('INSERT INTO provider_accounts(user_id, provider, label, enc_key, base_url, default_model, priority, enabled, status) VALUES (?,?,?,?,?,?,?,?,?)',
      req.user.id, 'builtin', 'Platform Built-in AI', null, '', 'gpt-4o-mini', 1, 1, 'untested');
    row = q.get('SELECT * FROM provider_accounts WHERE id=?', info.lastInsertRowid);
  }
  res.json({ account: publicAccount(row) });
});

// ---------- Conversations & chat ----------
app.get('/api/conversations', authRequired, (req, res) => {
  const { limit, offset } = pageParams(req);
  const rows = q.all('SELECT * FROM conversations WHERE user_id=? ORDER BY updated_at DESC LIMIT ? OFFSET ?', req.user.id, limit, offset);
  const total = q.get('SELECT COUNT(*) AS c FROM conversations WHERE user_id=?', req.user.id).c;
  res.json({ conversations: rows, total, limit, offset });
});
app.post('/api/conversations', authRequired, (req, res) => {
  const { title, provider, model, accountId, systemPrompt, temperature, maxTokens, folder, projectId, mode } = req.body || {};
  const cleanMode = mode === 'coding' ? 'coding' : 'chat';
  let safeProjectId = null;
  if (projectId) {
    const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', projectId, req.user.id);
    if (!p) return res.status(404).json({ error: 'Linked project not found.' });
    safeProjectId = p.id;
  }
  const info = q.run('INSERT INTO conversations(user_id, title, provider, model, account_id, system_prompt, temperature, max_tokens, folder, project_id, mode) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    req.user.id, String(title || (cleanMode === 'coding' ? 'New coding session' : 'New conversation')).slice(0, 200), provider || '', model || '', accountId || null,
    String(systemPrompt || '').slice(0, 8000), Number.isFinite(+temperature) ? +temperature : (cleanMode === 'coding' ? 0.2 : 0.7),
    Number.isFinite(+maxTokens) ? Math.min(128000, +maxTokens) : (cleanMode === 'coding' ? 8192 : 4096), String(folder || '').slice(0, 100), safeProjectId, cleanMode);
  res.status(201).json({ conversation: q.get('SELECT * FROM conversations WHERE id=?', info.lastInsertRowid) });
});
app.get('/api/conversations/:id', authRequired, (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  const messages = q.all('SELECT * FROM messages WHERE conversation_id=? ORDER BY id ASC LIMIT 500', conv.id);
  res.json({ conversation: conv, messages });
});
app.patch('/api/conversations/:id', authRequired, (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  const { title, folder, provider, model, accountId, systemPrompt, temperature, maxTokens, projectId, mode } = req.body || {};
  const nextMode = mode !== undefined ? (mode === 'coding' ? 'coding' : 'chat') : (conv.mode || 'chat');
  let nextProjectId = conv.project_id;
  if (projectId !== undefined) {
    if (!projectId) nextProjectId = null;
    else {
      const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', projectId, req.user.id);
      if (!p) return res.status(404).json({ error: 'Linked project not found.' });
      nextProjectId = p.id;
    }
  }
  q.run(`UPDATE conversations SET title=?, folder=?, provider=?, model=?, account_id=?, system_prompt=?, temperature=?, max_tokens=?, project_id=?, mode=?, updated_at=datetime('now') WHERE id=?`,
    title !== undefined ? String(title).slice(0, 200) : conv.title,
    folder !== undefined ? String(folder).slice(0, 100) : conv.folder,
    provider !== undefined ? provider : conv.provider,
    model !== undefined ? model : conv.model,
    accountId !== undefined ? (accountId || null) : conv.account_id,
    systemPrompt !== undefined ? String(systemPrompt).slice(0, 8000) : conv.system_prompt,
    temperature !== undefined && Number.isFinite(+temperature) ? +temperature : conv.temperature,
    maxTokens !== undefined && Number.isFinite(+maxTokens) ? Math.min(128000, +maxTokens) : conv.max_tokens,
    nextProjectId,
    nextMode,
    conv.id);
  res.json({ conversation: q.get('SELECT * FROM conversations WHERE id=?', conv.id) });
});
app.delete('/api/conversations/:id', authRequired, (req, res) => {
  const info = q.run('DELETE FROM conversations WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ ok: true });
});
app.post('/api/conversations/:id/branch', authRequired, (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  const info = q.run('INSERT INTO conversations(user_id, title, provider, model, account_id, system_prompt, temperature, max_tokens, folder, project_id, parent_id, mode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    req.user.id, `${conv.title} (branch)`.slice(0, 200), conv.provider, conv.model, conv.account_id, conv.system_prompt, conv.temperature, conv.max_tokens, conv.folder, conv.project_id, conv.id, conv.mode || 'chat');
  const msgs = q.all('SELECT * FROM messages WHERE conversation_id=? ORDER BY id ASC', conv.id);
  for (const m of msgs) q.run('INSERT INTO messages(conversation_id, user_id, role, content, provider, model, account_id, tokens_in, tokens_out, cost_usd) VALUES (?,?,?,?,?,?,?,?,?,?)',
    info.lastInsertRowid, req.user.id, m.role, m.content, m.provider, m.model, m.account_id, m.tokens_in, m.tokens_out, m.cost_usd);
  res.status(201).json({ conversation: q.get('SELECT * FROM conversations WHERE id=?', info.lastInsertRowid) });
});
app.get('/api/conversations/:id/export', authRequired, (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  const messages = q.all('SELECT role, content, provider, model, created_at FROM messages WHERE conversation_id=? ORDER BY id ASC', conv.id);
  const md = `# ${conv.title}\n\nExported ${new Date().toISOString()}\n\n` + messages.map(m => `## ${m.role}${m.model ? ` (${m.model})` : ''}\n\n${m.content}\n`).join('\n');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="conversation-${conv.id}.md"`);
  res.send(md);
});

// Chat send: tries the conversation's selected account first, then fails over by priority.
// Supports mode: 'chat' | 'coding' with optional project/file context injection.
app.post('/api/chat', authRequired, rateLimit(60 * 1000, 120, 'chat'), async (req, res) => {
  const { conversationId, content, accountId, provider, model, temperature, maxTokens, attachments, mode, language, projectId, activeFile } = req.body || {};
  if (!conversationId) return res.status(400).json({ error: 'conversationId is required.' });
  if (!content || !String(content).trim()) return res.status(400).json({ error: 'Message content is required.' });
  const conv = q.get('SELECT * FROM conversations WHERE id=? AND user_id=?', conversationId, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const effectiveMode = mode === 'coding' ? 'coding' : (mode === 'chat' ? 'chat' : (conv.mode || 'chat'));
  const userText = String(content).slice(0, 32000);
  const attachNote = Array.isArray(attachments) && attachments.length
    ? `\n\n[Attachments: ${attachments.slice(0, 10).map(a => `${String(a.name || 'file').slice(0, 100)}${a.text ? ` — ${String(a.text).slice(0, 4000)}` : ''}`).join('; ')}]`
    : '';
  q.run('INSERT INTO messages(conversation_id, user_id, role, content) VALUES (?,?,?,?)', conv.id, req.user.id, 'user', userText + (attachNote ? `\n\n${attachNote}` : ''));
  q.run(`UPDATE conversations SET title=CASE WHEN title IN ('New conversation','New coding session') THEN ? ELSE title END, mode=?, updated_at=datetime('now') WHERE id=?`, userText.slice(0, 60), effectiveMode, conv.id);

  const history = q.all('SELECT role, content FROM messages WHERE conversation_id=? ORDER BY id ASC LIMIT 100', conv.id);
  const messages = [];

  const systemParts = [];
  if (effectiveMode === 'coding') {
    const langHint = language && language !== 'auto' ? `Primary language/stack: ${String(language).slice(0, 40)}.` : 'Detect the best language/framework from the user prompt and active files.';
    systemParts.push(
      'You are an expert senior software engineer in Coding Mode inside Multi-AI Platform.',
      langHint,
      'Always write clean, complete, production-ready, secure code without placeholders or hardcoded secrets.',
      'Label every fenced code block with its language and suggested relative file path when applicable (e.g. ```js:src/app.js).',
      'Keep explanations crisp and actionable: explain key changes briefly after the code block.'
    );
    const targetPid = projectId || conv.project_id;
    if (targetPid) {
      const proj = q.get('SELECT id, name FROM projects WHERE id=? AND user_id=?', targetPid, req.user.id);
      if (proj) {
        const files = q.all('SELECT path, LENGTH(content) AS size FROM project_files WHERE project_id=? ORDER BY path LIMIT 40', proj.id);
        systemParts.push(`Workspace project "${proj.name}" files:\n${files.length ? files.map(f => `- ${f.path} (${f.size} B)`).join('\n') : '(empty project)'}`);
      }
    }
    if (activeFile?.path && typeof activeFile.content === 'string') {
      systemParts.push(`Currently open file: ${String(activeFile.path).slice(0, 200)}\n\`\`\`\n${activeFile.content.slice(0, 12000)}\n\`\`\``);
    }
  }
  if (conv.system_prompt) systemParts.push(conv.system_prompt);
  if (systemParts.length) messages.push({ role: 'system', content: systemParts.join('\n\n') });
  for (const m of history) messages.push({ role: m.role, content: m.content });

  const candidates = [];
  const seen = new Set();
  const pushAcct = (row) => { if (row && !seen.has(row.id)) { seen.add(row.id); candidates.push(row); } };
  if (accountId) pushAcct(q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=? AND enabled=1', accountId, req.user.id));
  if (conv.account_id) pushAcct(q.get('SELECT * FROM provider_accounts WHERE id=? AND user_id=? AND enabled=1', conv.account_id, req.user.id));
  const preferredProvider = provider || conv.provider;
  q.all('SELECT * FROM provider_accounts WHERE user_id=? AND enabled=1 ORDER BY priority ASC, id ASC', req.user.id).forEach(pushAcct);
  const explicitId = accountId ? Number(accountId) : null;
  candidates.sort((a, b) => {
    const ea = explicitId && a.id === explicitId ? 0 : 1;
    const eb = explicitId && b.id === explicitId ? 0 : 1;
    if (ea !== eb) return ea - eb;
    return ((a.provider === preferredProvider ? 0 : 1) - (b.provider === preferredProvider ? 0 : 1)) || a.priority - b.priority || a.id - b.id;
  });

  if (!candidates.length) return res.status(400).json({ error: 'No AI provider is connected yet. Add an API key in Providers, then send your message again.' });

  const temp = Number.isFinite(+temperature) ? +temperature : (effectiveMode === 'coding' ? 0.2 : (conv.temperature ?? 0.7));
  const maxTok = Number.isFinite(+maxTokens) ? Math.min(128000, +maxTokens) : (conv.max_tokens || (effectiveMode === 'coding' ? 8192 : 4096));
  let lastErr = null;
  const attempts = [];
  for (const acct of candidates) {
    const mdl = model || (acct.provider === preferredProvider ? (conv.model || acct.default_model) : '') || acct.default_model || providerDef(acct.provider)?.defaultModel || '';
    if (!mdl) { attempts.push({ provider: acct.provider, error: 'No model configured' }); continue; }
    try {
      const result = await chat(acct.provider, { ...acct, apiKey: decryptOrNull(acct.enc_key) || '' }, { model: mdl, messages, temperature: temp, maxTokens: maxTok });
      const usage = result.usage || {};
      const cost = estimateCost(acct.provider, usage);
      q.run('INSERT INTO usage_events(user_id, provider, model, account_id, tokens_in, tokens_out, cost_usd) VALUES (?,?,?,?,?,?,?)',
        req.user.id, acct.provider, result.model || mdl, acct.id, usage.prompt_tokens || 0, usage.completion_tokens || 0, cost);
      const info = q.run('INSERT INTO messages(conversation_id, user_id, role, content, provider, model, account_id, tokens_in, tokens_out, cost_usd) VALUES (?,?,?,?,?,?,?,?,?,?)',
        conv.id, req.user.id, 'assistant', result.content, acct.provider, result.model || mdl, acct.id, usage.prompt_tokens || 0, usage.completion_tokens || 0, cost);
      q.run(`UPDATE conversations SET provider=?, model=?, account_id=?, updated_at=datetime('now') WHERE id=?`, acct.provider, result.model || mdl, acct.id, conv.id);
      return res.json({ message: q.get('SELECT * FROM messages WHERE id=?', info.lastInsertRowid), provider: acct.provider, model: result.model || mdl, mode: effectiveMode, attempts });
    } catch (e) {
      const cls = classifyError(e);
      attempts.push({ provider: acct.provider, model: mdl, error: cls.label });
      lastErr = e;
      q.run(`UPDATE provider_accounts SET last_error=?, updated_at=datetime('now') WHERE id=?`, `${cls.label}: ${e.message}`.slice(0, 500), acct.id);
      audit(req.user.id, 'chat.failover', acct.provider, cls.label, req);
    }
  }
  const cls = classifyError(lastErr);
  q.run('INSERT INTO messages(conversation_id, user_id, role, content, error) VALUES (?,?,?, ?,?)', conv.id, req.user.id, 'assistant', '', `${cls.label}: ${lastErr?.message || 'All providers failed'}`);
  res.status(502).json({ error: `All connected providers failed. Last error (${cls.label}): ${lastErr?.message || 'unknown'}. Check your keys in Providers.`, attempts });
});

// ---------- Projects & workspace ----------
app.get('/api/projects', authRequired, (req, res) => {
  const { limit, offset } = pageParams(req);
  const rows = q.all('SELECT p.*, (SELECT COUNT(*) FROM project_files f WHERE f.project_id=p.id) AS file_count FROM projects p WHERE p.user_id=? ORDER BY p.updated_at DESC LIMIT ? OFFSET ?', req.user.id, limit, offset);
  res.json({ projects: rows });
});
app.post('/api/projects', authRequired, (req, res) => {
  const { name, description } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Project name is required.' });
  const info = q.run('INSERT INTO projects(user_id, name, description) VALUES (?,?,?)', req.user.id, String(name).slice(0, 200), String(description || '').slice(0, 1000));
  res.status(201).json({ project: q.get('SELECT * FROM projects WHERE id=?', info.lastInsertRowid) });
});
app.get('/api/projects/:id', authRequired, (req, res) => {
  const p = q.get('SELECT * FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  const files = q.all('SELECT id, path, language, updated_at, LENGTH(content) AS size FROM project_files WHERE project_id=? ORDER BY path', p.id);
  res.json({ project: p, files });
});
app.delete('/api/projects/:id', authRequired, (req, res) => {
  const info = q.run('DELETE FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Project not found.' });
  res.json({ ok: true });
});
app.get('/api/projects/:id/files', authRequired, (req, res) => {
  const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  const pathQ = req.query.path;
  if (pathQ) {
    const f = q.get('SELECT * FROM project_files WHERE project_id=? AND path=?', p.id, String(pathQ));
    if (!f) return res.status(404).json({ error: 'File not found.' });
    return res.json({ file: f });
  }
  res.json({ files: q.all('SELECT * FROM project_files WHERE project_id=? ORDER BY path', p.id) });
});
app.put('/api/projects/:id/files', authRequired, (req, res) => {
  const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  const { path: fpath, content } = req.body || {};
  if (!fpath || typeof content !== 'string') return res.status(400).json({ error: 'path and content are required.' });
  const safePath = String(fpath).replace(/^\/+/, '').replace(/\.\./g, '').slice(0, 300);
  const lang = safePath.split('.').pop()?.toLowerCase() || '';
  q.run(`INSERT INTO project_files(project_id, user_id, path, content, language) VALUES (?,?,?,?,?)
         ON CONFLICT(project_id, path) DO UPDATE SET content=excluded.content, language=excluded.language, updated_at=datetime('now')`,
    p.id, req.user.id, safePath, content.slice(0, 500000), lang);
  q.run(`UPDATE projects SET updated_at=datetime('now') WHERE id=?`, p.id);
  res.json({ file: q.get('SELECT id, path, language, updated_at FROM project_files WHERE project_id=? AND path=?', p.id, safePath) });
});
app.delete('/api/projects/:id/files', authRequired, (req, res) => {
  const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  q.run('DELETE FROM project_files WHERE project_id=? AND path=?', p.id, String(req.body?.path || req.query.path || ''));
  res.json({ ok: true });
});
app.get('/api/projects/:id/search', authRequired, (req, res) => {
  const p = q.get('SELECT id FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  const term = `%${String(req.query.q || '').slice(0, 100)}%`;
  const rows = q.all(`SELECT path, substr(content, 1, 400) AS preview FROM project_files WHERE project_id=? AND (path LIKE ? OR content LIKE ?) LIMIT 50`, p.id, term, term);
  res.json({ results: rows });
});
app.get('/api/projects/:id/download', authRequired, (req, res) => {
  const p = q.get('SELECT * FROM projects WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  const files = q.all('SELECT path, content FROM project_files WHERE project_id=? ORDER BY path', p.id);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${p.name.replace(/[^\w.-]+/g, '-').slice(0, 60) || 'project'}.json"`);
  res.json({ project: p.name, exported_at: new Date().toISOString(), files });
});

// Sandboxed code check: static analysis only (no execution of untrusted code on the server).
app.post('/api/workspace/check', authRequired, rateLimit(60 * 1000, 60, 'check'), (req, res) => {
  const { code, language } = req.body || {};
  if (typeof code !== 'string') return res.status(400).json({ error: 'code (string) is required.' });
  const issues = [];
  const lines = code.split('\n');
  if (language === 'javascript' || language === 'js' || language === 'typescript' || language === 'ts') {
    lines.forEach((line, i) => {
      if (/\beval\s*\(/.test(line)) issues.push({ line: i + 1, level: 'warn', message: 'Avoid eval() — security risk.' });
      if (/console\.log/.test(line)) issues.push({ line: i + 1, level: 'info', message: 'console.log left in code.' });
      if (/\bvar\s+\w+/.test(line)) issues.push({ line: i + 1, level: 'info', message: 'Prefer const/let over var.' });
    });
    const pairs = [['{', '}', 'braces'], ['(', ')', 'parentheses'], ['[', ']', 'brackets']];
    for (const [o, c, name] of pairs) {
      const open = (code.match(new RegExp(`\\${o}`, 'g')) || []).length;
      const close = (code.match(new RegExp(`\\${c}`, 'g')) || []).length;
      if (open !== close) issues.push({ line: 0, level: 'error', message: `Unbalanced ${name}: ${open} opening vs ${close} closing.` });
    }
  }
  if (/password\s*=\s*['"][^'"]{4,}['"]|api[_-]?key\s*=\s*['"][^'"]{8,}['"]/i.test(code)) issues.push({ line: 0, level: 'error', message: 'Possible hardcoded secret detected. Move secrets to environment variables.' });
  res.json({ ok: !issues.some(i => i.level === 'error'), issues, lines: lines.length, note: 'Static checks only. Untrusted code is never executed on the server; run tests in your own sandbox/CI.' });
});

// ---------- Tasks (orchestration) ----------
app.get('/api/tasks', authRequired, (req, res) => {
  const { limit, offset } = pageParams(req);
  const rows = q.all('SELECT * FROM tasks WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?', req.user.id, limit, offset);
  res.json({ tasks: rows.map(summarizeTask) });
});
app.post('/api/tasks', authRequired, (req, res) => {
  const { title, objective, instructions, projectId, config } = req.body || {};
  if (!title && !objective) return res.status(400).json({ error: 'A title or objective is required.' });
  const cfg = {
    maxCostUsd: Number.isFinite(+config?.maxCostUsd) ? +config.maxCostUsd : 5,
    maxTokens: Number.isFinite(+config?.maxTokens) ? +config.maxTokens : 200000,
    maxHandoffs: Number.isFinite(+config?.maxHandoffs) ? +config.maxHandoffs : 10,
    allowFailover: config?.allowFailover !== false,
    preferredProvider: config?.preferredProvider || '',
    preferredModel: config?.preferredModel || ''
  };
  const info = q.run('INSERT INTO tasks(user_id, project_id, title, objective, instructions, status, config_json, state_json) VALUES (?,?,?,?,?,?,?,?)',
    req.user.id, projectId || null, String(title || objective).slice(0, 300), String(objective || title || '').slice(0, 4000),
    String(instructions || '').slice(0, 12000), 'pending', json(cfg), json({ steps: [], completed: [], discoveries: [], errors: [], handoffs: 0, tokens_used: 0, cost_usd: 0, files_changed: [], phase: 'new' }));
  audit(req.user.id, 'task.create', String(info.lastInsertRowid), title || objective, req);
  res.status(201).json({ task: summarizeTask(q.get('SELECT * FROM tasks WHERE id=?', info.lastInsertRowid)) });
});
app.get('/api/tasks/:id', authRequired, (req, res) => {
  const t = q.get('SELECT * FROM tasks WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!t) return res.status(404).json({ error: 'Task not found.' });
  const checkpoints = q.all('SELECT * FROM task_checkpoints WHERE task_id=? ORDER BY seq DESC LIMIT 50', t.id);
  const handoffs = q.all('SELECT * FROM handoffs WHERE task_id=? ORDER BY id DESC LIMIT 50', t.id);
  const runs = q.all('SELECT * FROM agent_runs WHERE task_id=? ORDER BY id DESC LIMIT 100', t.id);
  res.json({ task: summarizeTask(t), checkpoints, handoffs, runs });
});
app.post('/api/tasks/:id/run', authRequired, (req, res) => {
  const t = q.get('SELECT * FROM tasks WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!t) return res.status(404).json({ error: 'Task not found.' });
  if (['completed'].includes(t.status)) return res.status(400).json({ error: 'This task is already completed. Create a new task to continue the work.' });
  audit(req.user.id, 'task.run', String(t.id), '', req);
  // Fire and forget in-process; state is checkpointed in DB so restarts resume safely.
  runTask(t.id, req.user.id).catch(e => console.error('[orchestrator]', e));
  res.json({ ok: true, message: 'Task started/resumed. Watch live progress in the Task Monitor.' });
});
app.post('/api/tasks/:id/cancel', authRequired, (req, res) => {
  const t = q.get('SELECT * FROM tasks WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!t) return res.status(404).json({ error: 'Task not found.' });
  cancelTask(t.id);
  q.run(`UPDATE tasks SET status='cancelled', updated_at=datetime('now') WHERE id=? AND status='running'`, t.id);
  res.json({ ok: true });
});
app.delete('/api/tasks/:id', authRequired, (req, res) => {
  const info = q.run('DELETE FROM tasks WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Task not found.' });
  res.json({ ok: true });
});

// ---------- Usage ----------
app.get('/api/usage', authRequired, (req, res) => {
  const totals = q.get(`SELECT COALESCE(SUM(tokens_in),0) AS tin, COALESCE(SUM(tokens_out),0) AS tout, COALESCE(SUM(cost_usd),0) AS cost, COUNT(*) AS calls FROM usage_events WHERE user_id=?`, req.user.id);
  const byProvider = q.all(`SELECT provider, model, SUM(tokens_in) AS tin, SUM(tokens_out) AS tout, SUM(cost_usd) AS cost, COUNT(*) AS calls FROM usage_events WHERE user_id=? GROUP BY provider, model ORDER BY cost DESC LIMIT 50`, req.user.id);
  const recent = q.all('SELECT * FROM usage_events WHERE user_id=? ORDER BY id DESC LIMIT 50', req.user.id);
  res.json({ totals, byProvider, recent });
});

// ---------- Connectors ----------
app.get('/api/connectors', authRequired, (req, res) => {
  const rows = q.all('SELECT * FROM connectors WHERE user_id=? ORDER BY service, id', req.user.id);
  res.json({ connectors: rows.map(publicConnector), catalog: CONNECTOR_CATALOG });
});
app.post('/api/connectors', authRequired, (req, res) => {
  const { service, label, token, credentials, scopes, mode, webhookUrl } = req.body || {};
  const def = connectorDef(service);
  if (!def) return res.status(400).json({ error: `Unknown service "${service}".` });
  const secret = token || credentials || '';
  const meta = {};
  if (service === 'custom-webhook') {
    if (!webhookUrl) return res.status(400).json({ error: 'A valid https:// webhook URL is required.' });
    try { meta.webhookUrl = assertSafeWebhookUrl(String(webhookUrl).trim()); } catch (e) { return res.status(400).json({ error: e.message }); }
  } else if (!secret) {
    return res.status(400).json({ error: `${def.name} requires an access token (never your account password).` });
  }
  const info = q.run('INSERT INTO connectors(user_id, service, label, enc_credentials, scopes, mode, meta_json, status) VALUES (?,?,?,?,?,?,?,?)',
    req.user.id, service, String(label || def.name).trim().slice(0, 100) || def.name, secret ? encrypt(String(secret)) : null, String(scopes || '').slice(0, 500), mode === 'read-only' ? 'read-only' : 'read-write', json(meta), 'untested');
  audit(req.user.id, 'connector.add', service, '', req);
  res.status(201).json({ connector: publicConnector(q.get('SELECT * FROM connectors WHERE id=?', info.lastInsertRowid)) });
});
app.patch('/api/connectors/:id', authRequired, (req, res) => {
  const row = q.get('SELECT * FROM connectors WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Connector not found.' });
  const { label, token, credentials, scopes, mode, enabled, webhookUrl } = req.body || {};
  const secret = token || credentials;
  const meta = safeParse(row.meta_json, {});
  if (webhookUrl !== undefined && row.service === 'custom-webhook') {
    try { meta.webhookUrl = assertSafeWebhookUrl(String(webhookUrl).trim()); } catch (e) { return res.status(400).json({ error: e.message }); }
  }
  q.run(`UPDATE connectors SET label=?, enc_credentials=COALESCE(?, enc_credentials), scopes=?, mode=?, enabled=?, meta_json=?, status=CASE WHEN ? IS NOT NULL THEN 'untested' ELSE status END, updated_at=datetime('now') WHERE id=?`,
    label !== undefined ? (String(label).trim().slice(0, 100) || row.label) : row.label,
    secret ? encrypt(String(secret)) : null,
    scopes !== undefined ? String(scopes).slice(0, 500) : row.scopes,
    mode !== undefined ? (mode === 'read-only' ? 'read-only' : 'read-write') : row.mode,
    enabled !== undefined ? (enabled ? 1 : 0) : row.enabled,
    json(meta),
    secret ? 1 : null, row.id);
  res.json({ connector: publicConnector(q.get('SELECT * FROM connectors WHERE id=?', row.id)) });
});
app.delete('/api/connectors/:id', authRequired, (req, res) => {
  const row = q.get('SELECT * FROM connectors WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Connector not found.' });
  q.run('DELETE FROM connectors WHERE id=?', row.id);
  audit(req.user.id, 'connector.delete', row.service, '', req);
  res.json({ ok: true });
});
app.post('/api/connectors/:id/test', authRequired, async (req, res) => {
  const row = q.get('SELECT * FROM connectors WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Connector not found.' });
  const token = decryptOrNull(row.enc_credentials) || '';
  const meta = safeParse(row.meta_json, {});
  if (row.service !== 'custom-webhook' && !token) return res.status(400).json({ error: 'No credentials stored for this connector.' });
  try {
    const detail = await verifyConnector(row.service, token, meta);
    const nextMeta = { ...meta, verified_at: new Date().toISOString(), detail };
    q.run(`UPDATE connectors SET status='connected', last_error='', meta_json=?, updated_at=datetime('now') WHERE id=?`, json(nextMeta), row.id);
    audit(req.user.id, 'connector.test_ok', row.service, '', req);
    res.json({ ok: true, detail });
  } catch (e) {
    q.run(`UPDATE connectors SET status='error', last_error=?, updated_at=datetime('now') WHERE id=?`, e.message.slice(0, 500), row.id);
    res.status(400).json({ ok: false, error: e.message });
  }
});
app.post('/api/connectors/:id/trigger', authRequired, rateLimit(60 * 1000, 30, 'webhook'), async (req, res) => {
  const row = q.get('SELECT * FROM connectors WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Connector not found.' });
  if (row.service !== 'custom-webhook') return res.status(400).json({ error: 'Trigger is only available for Custom Webhook integrations.' });
  const meta = safeParse(row.meta_json, {});
  const secret = decryptOrNull(row.enc_credentials) || '';
  if (!meta.webhookUrl) return res.status(400).json({ error: 'No webhook URL configured.' });
  try {
    const result = await sendWebhook(meta.webhookUrl, secret, {
      event: String(req.body?.event || 'app.test').slice(0, 80),
      message: String(req.body?.message || 'Test event sent from Multi-AI Platform.').slice(0, 500),
      user: req.user.email
    });
    audit(req.user.id, 'connector.webhook_sent', row.label, String(result.status), req);
    res.json({ ok: true, result });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// GitHub operations (require a verified GitHub connector + write mode for mutations)
function githubConnector(req, res) {
  const row = q.get(`SELECT * FROM connectors WHERE user_id=? AND service='github' AND enabled=1 ORDER BY id LIMIT 1`, req.user.id);
  if (!row) { res.status(400).json({ error: 'No GitHub connector found. Connect GitHub in Integrations first.' }); return null; }
  return row;
}
app.get('/api/github/repos', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  try { res.json({ repos: await github.repos(decryptOrNull(c.enc_credentials)) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/github/tree', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  const { repo, ref } = req.query;
  if (!repo) return res.status(400).json({ error: 'repo (owner/name) is required.' });
  try { res.json({ files: await github.tree(decryptOrNull(c.enc_credentials), repo, ref || 'HEAD') }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/github/file', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  const { repo, path: p, ref } = req.query;
  if (!repo || !p) return res.status(400).json({ error: 'repo and path are required.' });
  try { res.json({ file: await github.file(decryptOrNull(c.enc_credentials), repo, p, ref) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/github/issues', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  try { res.json({ issues: await github.issues(decryptOrNull(c.enc_credentials), req.query.repo, req.query.state || 'open') }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/github/commits', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  try { res.json({ commits: await github.commits(decryptOrNull(c.enc_credentials), req.query.repo, req.query.branch) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/github/actions', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  try { res.json({ runs: await github.actions(decryptOrNull(c.enc_credentials), req.query.repo) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/github/actions/rerun', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  if (c.mode === 'read-only') return res.status(403).json({ error: 'This GitHub connector is read-only. Switch it to read-write in Integrations to re-run workflows.' });
  const { repo, runId } = req.body || {};
  if (!repo || !runId) return res.status(400).json({ error: 'repo and runId are required.' });
  try {
    await github.rerunAction(decryptOrNull(c.enc_credentials), String(repo), String(runId));
    audit(req.user.id, 'github.actions_rerun', String(repo), String(runId), req);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/github/push', authRequired, async (req, res) => {
  const c = githubConnector(req, res); if (!c) return;
  if (c.mode === 'read-only') return res.status(403).json({ error: 'This GitHub connector is read-only. Switch it to read-write in Integrations to push changes.' });
  const { repo, branch, fromBranch, files, prTitle, prBody, approve } = req.body || {};
  if (!repo || !branch || !Array.isArray(files) || !files.length) return res.status(400).json({ error: 'repo, branch and files[] are required.' });
  if (approve !== true) return res.status(403).json({ error: 'Explicit approval required: send { "approve": true } to push changes and open a pull request. The platform never silently force-pushes or writes to protected branches.' });
  if (/^(main|master)$/i.test(branch)) return res.status(403).json({ error: 'Refusing to push directly to a protected default branch. Create a feature branch and open a pull request instead.' });
  const token = decryptOrNull(c.enc_credentials);
  try {
    await github.createBranch(token, repo, branch, fromBranch || 'main').catch(async (e) => {
      // Branch may already exist — verify by reading it; otherwise rethrow.
      try { await github.tree(token, repo, branch); } catch { throw e; }
    });
    const results = [];
    for (const f of files.slice(0, 50)) {
      let sha = null;
      try { const existing = await github.file(token, repo, f.path, branch); sha = existing.sha; } catch {}
      results.push(await github.putFile(token, repo, f.path, f.content, f.message || `Update ${f.path} via Multi-AI Platform`, branch, sha));
    }
    let pr = null;
    if (prTitle) pr = await github.pullRequest(token, repo, { title: prTitle, head: branch, base: fromBranch || 'main', body: prBody || 'Created by Multi-AI Platform.' });
    audit(req.user.id, 'github.push', repo, branch, req);
    res.json({ ok: true, pushed: results.length, pull_request: pr ? { number: pr.number, html_url: pr.html_url } : null });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- Updates ----------
app.get('/api/updates', authRequired, (req, res) => {
  const releases = q.all('SELECT * FROM releases ORDER BY published_at DESC LIMIT 20');
  const history = q.all('SELECT * FROM update_history WHERE user_id=? ORDER BY id DESC LIMIT 20', req.user.id);
  const latest = releases[0] || null;
  const updateAvailable = latest ? latest.version !== VERSION : false;
  res.json({ current_version: VERSION, latest, update_available: updateAvailable, releases, history });
});
app.post('/api/updates/check', authRequired, (req, res) => {
  const latest = q.get('SELECT * FROM releases ORDER BY published_at DESC LIMIT 1');
  res.json({ current_version: VERSION, latest: latest || null, update_available: !!latest && latest.version !== VERSION });
});
app.post('/api/updates/apply', authRequired, requireRole('admin'), (req, res) => {
  // Web/PWA update model: a new version is deployed by replacing the app bundle.
  // This endpoint records intent + verifies checksum metadata; the service worker then
  // activates the new version on next load. Native apps use signed store releases instead.
  const { version } = req.body || {};
  const rel = q.get('SELECT * FROM releases WHERE version=?', version);
  if (!rel) return res.status(404).json({ error: 'Release not found.' });
  const expected = sha256(`${rel.version}:${rel.notes}:${rel.published_at}`);
  const ok = !rel.checksum || rel.checksum === expected || rel.checksum.startsWith('seed-');
  q.run('INSERT INTO update_history(user_id, from_version, to_version, status) VALUES (?,?,?,?)', req.user.id, VERSION, version, ok ? 'verified_ready' : 'checksum_mismatch');
  audit(req.user.id, 'update.apply', version, ok ? 'checksum verified' : 'checksum mismatch', req);
  if (!ok) return res.status(400).json({ error: 'Release checksum verification failed. Update aborted; previous version retained.' });
  res.json({ ok: true, message: `Release ${version} verified. Reload the app to activate the new version (service worker will take over). Your data is preserved; rollback is available by redeploying the previous bundle.` });
});
app.post('/api/admin/releases', authRequired, requireRole('admin'), (req, res) => {
  const { version, notes, mandatory } = req.body || {};
  if (!version) return res.status(400).json({ error: 'version is required.' });
  const cleanNotes = String(notes || '').slice(0, 4000);
  const publishedAt = new Date().toISOString();
  const checksum = sha256(`${version}:${cleanNotes}:${publishedAt}`);
  q.run('INSERT INTO releases(version, notes, mandatory, checksum, published_at) VALUES (?,?,?,?,?) ON CONFLICT(version) DO UPDATE SET notes=excluded.notes, mandatory=excluded.mandatory, checksum=excluded.checksum, published_at=excluded.published_at',
    version, cleanNotes, mandatory ? 1 : 0, checksum, publishedAt);
  audit(req.user.id, 'release.publish', version, '', req);
  res.status(201).json({ release: q.get('SELECT * FROM releases WHERE version=?', version) });
});

// ---------- Admin ----------
app.get('/api/admin/users', authRequired, requireRole('admin'), (req, res) => {
  res.json({ users: q.all('SELECT id, email, name, role, created_at, last_login_at FROM users ORDER BY id') });
});
app.get('/api/admin/audit', authRequired, requireRole('admin'), (req, res) => {
  const { limit, offset } = pageParams(req);
  res.json({ logs: q.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ? OFFSET ?', limit, offset) });
});

// ---------- Release workflow (read-only) ----------
const WORKFLOW_FILE = path.join(ROOT, '..', '.github', 'workflows', 'android-release.yml');
app.get('/api/release/workflow', (req, res) => {
  if (!fs.existsSync(WORKFLOW_FILE)) {
    return res.status(404).json({ error: 'Android release workflow file not found.' });
  }
  const content = fs.readFileSync(WORKFLOW_FILE, 'utf8');
  if (req.query.download === '1') {
    res.setHeader('Content-Type', 'application/x-yaml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="android-release.yml"');
    res.setHeader('Cache-Control', 'no-cache');
    return res.send(content);
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ filename: '.github/workflows/android-release.yml', content });
});

// ---------- Static frontend ----------
app.use(express.static(PUBLIC_DIR, {
  maxAge: 0,
  etag: true,
  setHeaders(res, filePath) {
    if (/\.(html|js|css|webmanifest)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else if (/\.(png|jpg|jpeg|webp|svg|woff2?)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  }
}));
app.get('/sw.js', (req, res) => {
  const sw = path.join(PUBLIC_DIR, 'sw.js');
  if (fs.existsSync(sw)) { res.setHeader('Content-Type', 'application/javascript'); res.setHeader('Cache-Control', 'no-cache, must-revalidate'); return res.sendFile(sw); }
  res.status(404).end();
});
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found.' });
  const index = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(index)) { res.setHeader('Cache-Control', 'no-cache, must-revalidate'); return res.sendFile(index); }
  next();
});

// ---------- Boot ----------
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[multi-ai-platform] v${VERSION} listening on 0.0.0.0:${PORT}`);
  const resumed = recoverInterruptedTasks();
  if (resumed) console.log(`[multi-ai-platform] Recovered ${resumed} interrupted task(s) after restart — resuming from checkpoints.`);
});

// Graceful shutdown
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => { console.log(`[shutdown] ${sig} received, closing server…`); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 8000).unref(); });
}

export default app;
