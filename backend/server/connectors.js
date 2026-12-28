// External connectors & app integrations.
// All connectors marked implemented: true perform real live API verification — no fake "connected" states.
import crypto from 'node:crypto';
import { providerDef } from './providers.js';

export const CONNECTOR_CATALOG = [
  { id: 'github', name: 'GitHub', category: 'Development', icon: 'github', auth: 'token', docs: 'Personal Access Token (Contents, Pull requests, Issues, Actions).', capabilities: ['repos', 'files', 'branches', 'commits', 'pull-requests', 'issues', 'actions'], implemented: true },
  { id: 'gitlab', name: 'GitLab', category: 'Development', icon: 'gitlab', auth: 'token', docs: 'GitLab Personal Access Token (read_api or api scope).', capabilities: ['verify', 'profile'], implemented: true },
  { id: 'vercel', name: 'Vercel', category: 'Development', icon: 'vercel', auth: 'token', docs: 'Vercel Personal Access Token from Account Settings → Tokens.', capabilities: ['verify', 'profile'], implemented: true },
  { id: 'cloudflare', name: 'Cloudflare', category: 'Development', icon: 'cloud', auth: 'token', docs: 'Cloudflare API Token with verification permission.', capabilities: ['verify'], implemented: true },
  { id: 'custom-webhook', name: 'Custom Webhook', category: 'Webhooks & Apps', icon: 'webhook', auth: 'webhook', docs: 'HTTPS endpoint to receive live JSON events from this app (task completions, chat alerts, test pings).', capabilities: ['webhook', 'events'], implemented: true },
  { id: 'slack', name: 'Slack', category: 'Productivity', icon: 'slack', auth: 'token', docs: 'Bot User OAuth Token (xoxb-…).', capabilities: ['verify', 'auth'], implemented: true },
  { id: 'discord', name: 'Discord', category: 'Productivity', icon: 'discord', auth: 'token', docs: 'Discord Bot Token from the Developer Portal.', capabilities: ['verify', 'bot'], implemented: true },
  { id: 'notion', name: 'Notion', category: 'Productivity', icon: 'notion', auth: 'token', docs: 'Internal integration secret (ntn_… or secret_…).', capabilities: ['verify', 'profile'], implemented: true },
  { id: 'linear', name: 'Linear', category: 'Project Management', icon: 'linear', auth: 'token', docs: 'Linear Personal API Key from Settings → API.', capabilities: ['verify', 'profile'], implemented: true },
  { id: 'figma', name: 'Figma', category: 'Design & Storage', icon: 'figma', auth: 'token', docs: 'Figma Personal Access Token from Settings → Security.', capabilities: ['verify', 'profile'], implemented: true },
  { id: 'jira', name: 'Jira', category: 'Project Management', icon: 'ticket', auth: 'token', docs: 'Atlassian API token (email + token).', capabilities: ['issues'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'trello', name: 'Trello', category: 'Project Management', icon: 'board', auth: 'token', docs: 'API key + token.', capabilities: ['boards', 'cards'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'asana', name: 'Asana', category: 'Project Management', icon: 'check', auth: 'token', docs: 'Personal access token.', capabilities: ['tasks'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'bitbucket', name: 'Bitbucket', category: 'Development', icon: 'git', auth: 'token', docs: 'App password with repository access.', capabilities: ['repos', 'pull-requests'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'supabase', name: 'Supabase', category: 'Design & Storage', icon: 'database', auth: 'token', docs: 'Personal access token.', capabilities: ['projects', 'database'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'google-drive', name: 'Google Drive', category: 'Productivity', icon: 'folder', auth: 'oauth', docs: 'Google OAuth 2.0 client credentials.', capabilities: ['files'], implemented: false, note: 'Requires Google OAuth app setup.' },
  { id: 'dropbox', name: 'Dropbox', category: 'Design & Storage', icon: 'cloud', auth: 'token', docs: 'Scoped access token.', capabilities: ['files'], implemented: false, note: 'Token vault ready; live API client planned.' },
  { id: 'aws', name: 'AWS', category: 'Design & Storage', icon: 'server', auth: 'token', docs: 'Least-privilege IAM access key.', capabilities: ['s3', 'ec2'], implemented: false, note: 'Token vault ready; live API client planned.' }
];

export const connectorDef = (id) => CONNECTOR_CATALOG.find(c => c.id === id) || null;

// ---------- SSRF guard for user-supplied base URLs / webhooks ----------
export function assertSafeBaseUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('Invalid URL format.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('URL must start with http:// or https://');
  const host = u.hostname.toLowerCase();
  const isPrivate = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1|\[::1\])/.test(host) || host.endsWith('.local') || host.endsWith('.internal');
  const allowLocal = process.env.ALLOW_LOCAL_PROVIDERS === '1' || host === 'localhost' || host.startsWith('127.');
  if (isPrivate && !allowLocal) throw new Error('URL points to a private or internal address. Set ALLOW_LOCAL_PROVIDERS=1 on the server to allow local endpoints.');
  if (u.username || u.password) throw new Error('URL must not embed credentials.');
  return u.toString().replace(/\/$/, '');
}

// Strict external-only guard for outbound webhooks (never allow localhost/loopback/metadata)
export function assertSafeWebhookUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('Invalid webhook URL.'); }
  if (u.protocol !== 'https:') throw new Error('Webhook URL must use https://');
  const host = u.hostname.toLowerCase();
  const isBlocked = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1|\[::1\])/.test(host) || host.endsWith('.local') || host.endsWith('.internal');
  if (isBlocked) throw new Error('Webhook URL cannot target a local or private network address.');
  if (u.username || u.password) throw new Error('Webhook URL must not embed credentials.');
  return u.toString();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Request timed out after 10 seconds.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function sendWebhook(url, secret, payload) {
  const safeUrl = assertSafeWebhookUrl(url);
  const body = JSON.stringify({ ...payload, timestamp: new Date().toISOString(), source: 'multi-ai-platform' });
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'Multi-AI-Platform/1.0' };
  if (secret) {
    const sig = crypto.createHmac('sha256', String(secret)).update(body).digest('hex');
    headers['X-MultiAI-Signature'] = `sha256=${sig}`;
  }
  const res = await fetchWithTimeout(safeUrl, { method: 'POST', headers, body }, 10000);
  const text = await res.text().catch(() => '');
  if (!res.ok) throw new Error(`Webhook returned HTTP ${res.status}: ${text.slice(0, 160)}`);
  return { status: res.status, response: text.slice(0, 200) };
}

// ---------- GitHub REST API client ----------
function ghHeaders(token) {
  return { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'multi-ai-platform' };
}
async function ghFetch(token, path, options = {}) {
  const res = await fetchWithTimeout(`https://api.github.com${path}`, { ...options, headers: { ...ghHeaders(token), ...(options.headers || {}) } });
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${json?.message || text.slice(0, 200)}`);
  return json;
}

export const github = {
  async test(token) {
    const me = await ghFetch(token, '/user');
    return { login: me.login, name: me.name };
  },
  async repos(token) {
    const repos = await ghFetch(token, '/user/repos?per_page=100&sort=updated');
    return repos.map(r => ({ id: r.id, full_name: r.full_name, name: r.name, private: r.private, default_branch: r.default_branch, description: r.description, updated_at: r.updated_at }));
  },
  async file(token, ownerRepo, path, ref) {
    const enc = path.split('/').map(encodeURIComponent).join('/');
    const j = await ghFetch(token, `/repos/${ownerRepo}/contents/${enc}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`);
    const content = j.content ? Buffer.from(j.content.replace(/\n/g, ''), 'base64').toString('utf8') : '';
    return { path: j.path, sha: j.sha, content, size: j.size };
  },
  async tree(token, ownerRepo, ref = 'HEAD') {
    const j = await ghFetch(token, `/repos/${ownerRepo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
    return (j.tree || []).filter(t => t.type === 'blob').map(t => ({ path: t.path, sha: t.sha, size: t.size }));
  },
  async createBranch(token, ownerRepo, branch, fromBranch) {
    const base = await ghFetch(token, `/repos/${ownerRepo}/git/ref/heads/${encodeURIComponent(fromBranch)}`);
    return ghFetch(token, `/repos/${ownerRepo}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: base.object.sha }) });
  },
  async putFile(token, ownerRepo, path, content, message, branch, sha) {
    const enc = path.split('/').map(encodeURIComponent).join('/');
    return ghFetch(token, `/repos/${ownerRepo}/contents/${enc}`, {
      method: 'PUT',
      body: JSON.stringify({ message, content: Buffer.from(content, 'utf8').toString('base64'), branch, ...(sha ? { sha } : {}) })
    });
  },
  async pullRequest(token, ownerRepo, { title, head, base, body }) {
    return ghFetch(token, `/repos/${ownerRepo}/pulls`, { method: 'POST', body: JSON.stringify({ title, head, base, body }) });
  },
  async issues(token, ownerRepo, state = 'open') {
    const j = await ghFetch(token, `/repos/${ownerRepo}/issues?state=${encodeURIComponent(state)}&per_page=50`);
    return j.map(i => ({ number: i.number, title: i.title, state: i.state, pull_request: !!i.pull_request, html_url: i.html_url }));
  },
  async commits(token, ownerRepo, branch) {
    const j = await ghFetch(token, `/repos/${ownerRepo}/commits?per_page=20${branch ? `&sha=${encodeURIComponent(branch)}` : ''}`);
    return j.map(c => ({ sha: c.sha.slice(0, 7), message: c.commit.message.split('\n')[0], author: c.commit.author?.name, date: c.commit.author?.date }));
  },
  async actions(token, ownerRepo) {
    const j = await ghFetch(token, `/repos/${ownerRepo}/actions/runs?per_page=10`);
    return (j.workflow_runs || []).map(r => ({ id: r.id, name: r.name, status: r.status, conclusion: r.conclusion, head_branch: r.head_branch, html_url: r.html_url, created_at: r.created_at }));
  },
  async rerunAction(token, ownerRepo, runId) {
    const res = await fetchWithTimeout(`https://api.github.com/repos/${ownerRepo}/actions/runs/${encodeURIComponent(runId)}/rerun`, { method: 'POST', headers: ghHeaders(token) });
    if (!res.ok) throw new Error(`GitHub rerun failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return { ok: true };
  }
};

// ---------- Live verification across implemented integrations ----------
export async function verifyConnector(service, token, meta = {}) {
  switch (service) {
    case 'github':
      return github.test(token);
    case 'gitlab': {
      const r = await fetchWithTimeout('https://gitlab.com/api/v4/user', { headers: { 'PRIVATE-TOKEN': token } });
      if (!r.ok) throw new Error(`GitLab ${r.status}`);
      const j = await r.json();
      return { username: j.username, name: j.name };
    }
    case 'vercel': {
      const r = await fetchWithTimeout('https://api.vercel.com/v2/user', { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(`Vercel ${r.status}`);
      const j = await r.json();
      return { username: j.user?.username || j.username, name: j.user?.name || '' };
    }
    case 'cloudflare': {
      const r = await fetchWithTimeout('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(j.errors?.[0]?.message || `Cloudflare ${r.status}`);
      return { status: j.result?.status || 'active' };
    }
    case 'slack': {
      const r = await fetchWithTimeout('https://slack.com/api/auth.test', { headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'Slack authentication failed.');
      return { team: j.team, user: j.user };
    }
    case 'discord': {
      const r = await fetchWithTimeout('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bot ${token}` } });
      if (!r.ok) throw new Error(`Discord ${r.status}`);
      const j = await r.json();
      return { username: j.username, id: j.id };
    }
    case 'notion': {
      const r = await fetchWithTimeout('https://api.notion.com/v1/users/me', { headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28' } });
      if (!r.ok) throw new Error(`Notion ${r.status}`);
      const j = await r.json();
      return { name: j.name, type: j.type };
    }
    case 'figma': {
      const r = await fetchWithTimeout('https://api.figma.com/v1/me', { headers: { 'X-Figma-Token': token } });
      if (!r.ok) throw new Error(`Figma ${r.status}`);
      const j = await r.json();
      return { handle: j.handle, email: j.email };
    }
    case 'linear': {
      const r = await fetchWithTimeout('https://api.linear.app/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: token },
        body: JSON.stringify({ query: '{ viewer { id name } }' })
      });
      const j = await r.json();
      if (j.errors) throw new Error(j.errors[0]?.message || 'Linear authentication failed.');
      return j.data?.viewer || {};
    }
    case 'custom-webhook': {
      const url = meta?.webhookUrl;
      if (!url) throw new Error('No webhook URL configured for this integration.');
      return sendWebhook(url, token, { event: 'integration.verify', message: 'Webhook verification ping from Multi-AI Platform.' });
    }
    default:
      throw new Error(`${connectorDef(service)?.name || service} live verification is not implemented yet. Credentials remain encrypted until its API client ships.`);
  }
}

export { providerDef };
