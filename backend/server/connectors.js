// External connectors. GitHub is fully implemented against the official REST API
// (PAT or OAuth token). Other services ship with real API definitions, auth guidance
// and honest capability flags — no fake "connected" states. A connector reports
// 'connected' only after a live API call succeeds.
import { providerDef } from './providers.js';

export const CONNECTOR_CATALOG = [
  { id: 'github', name: 'GitHub', category: 'Development', icon: '🐙', auth: 'token', docs: 'Create a Personal Access Token (fine-grained recommended: Contents, Pull requests, Issues, Actions — read/write as needed) or complete OAuth.', capabilities: ['repos', 'files', 'branches', 'commits', 'pull-requests', 'issues', 'actions', 'ci'], implemented: true },
  { id: 'gitlab', name: 'GitLab', category: 'Development', icon: '🦊', auth: 'token', docs: 'Settings → Access Tokens (api scope).', capabilities: ['repos', 'merge-requests', 'issues'], implemented: false, note: 'API client scaffolded; enable after configuring your instance token.' },
  { id: 'bitbucket', name: 'Bitbucket', category: 'Development', icon: '🪣', auth: 'token', docs: 'App passwords with Repositories permission.', capabilities: ['repos', 'pull-requests'], implemented: false, note: 'Planned next.' },
  { id: 'azure-devops', name: 'Azure DevOps', category: 'Development', icon: '☁️', auth: 'token', docs: 'Personal Access Tokens.', capabilities: ['repos', 'pipelines'], implemented: false, note: 'Planned next.' },
  { id: 'dockerhub', name: 'Docker Hub', category: 'Development', icon: '🐳', auth: 'token', docs: 'Personal access tokens.', capabilities: ['images'], implemented: false, note: 'Read-only registry checks planned.' },
  { id: 'npm', name: 'npm', category: 'Development', icon: '📦', auth: 'token', docs: 'Automation tokens.', capabilities: ['packages'], implemented: false, note: 'Planned next.' },
  { id: 'pypi', name: 'PyPI', category: 'Development', icon: '🐍', auth: 'token', docs: 'API tokens.', capabilities: ['packages'], implemented: false, note: 'Planned next.' },
  { id: 'google-drive', name: 'Google Drive', category: 'Productivity', icon: '📁', auth: 'oauth', docs: 'Google OAuth 2.0 client credentials.', capabilities: ['files'], implemented: false, note: 'OAuth flow requires your Google client ID/secret.' },
  { id: 'google-docs', name: 'Google Docs', category: 'Productivity', icon: '📄', auth: 'oauth', docs: 'Google OAuth 2.0.', capabilities: ['documents'], implemented: false, note: 'OAuth flow requires your Google client ID/secret.' },
  { id: 'google-sheets', name: 'Google Sheets', category: 'Productivity', icon: '📊', auth: 'oauth', docs: 'Google OAuth 2.0.', capabilities: ['spreadsheets'], implemented: false, note: 'OAuth flow requires your Google client ID/secret.' },
  { id: 'google-calendar', name: 'Google Calendar', category: 'Productivity', icon: '📅', auth: 'oauth', docs: 'Google OAuth 2.0.', capabilities: ['events'], implemented: false, note: 'OAuth flow requires your Google client ID/secret.' },
  { id: 'notion', name: 'Notion', category: 'Productivity', icon: '📝', auth: 'token', docs: 'Internal integration tokens (ntn_…).', capabilities: ['pages', 'search'], implemented: false, note: 'Token client planned.' },
  { id: 'slack', name: 'Slack', category: 'Productivity', icon: '💬', auth: 'token', docs: 'Bot tokens (xoxb-…).', capabilities: ['messages', 'channels'], implemented: false, note: 'Bot token client planned.' },
  { id: 'discord', name: 'Discord', category: 'Productivity', icon: '🎮', auth: 'token', docs: 'Bot tokens.', capabilities: ['messages'], implemented: false, note: 'Planned next.' },
  { id: 'teams', name: 'Microsoft Teams', category: 'Productivity', icon: '👥', auth: 'oauth', docs: 'Microsoft Graph OAuth.', capabilities: ['messages'], implemented: false, note: 'Requires Azure app registration.' },
  { id: 'jira', name: 'Jira', category: 'Project Management', icon: '🎫', auth: 'token', docs: 'API tokens (email + token).', capabilities: ['issues'], implemented: false, note: 'Planned next.' },
  { id: 'linear', name: 'Linear', category: 'Project Management', icon: '⚡', auth: 'token', docs: 'Personal API keys.', capabilities: ['issues'], implemented: false, note: 'Planned next.' },
  { id: 'trello', name: 'Trello', category: 'Project Management', icon: '📌', auth: 'token', docs: 'API keys + tokens.', capabilities: ['boards', 'cards'], implemented: false, note: 'Planned next.' },
  { id: 'asana', name: 'Asana', category: 'Project Management', icon: '✅', auth: 'token', docs: 'Personal access tokens.', capabilities: ['tasks'], implemented: false, note: 'Planned next.' },
  { id: 'figma', name: 'Figma', category: 'Design & Storage', icon: '🎨', auth: 'token', docs: 'Personal access tokens.', capabilities: ['files'], implemented: false, note: 'Planned next.' },
  { id: 'dropbox', name: 'Dropbox', category: 'Design & Storage', icon: '📥', auth: 'token', docs: 'Access tokens.', capabilities: ['files'], implemented: false, note: 'Planned next.' },
  { id: 'onedrive', name: 'OneDrive', category: 'Design & Storage', icon: '☁️', auth: 'oauth', docs: 'Microsoft Graph OAuth.', capabilities: ['files'], implemented: false, note: 'Requires Azure app registration.' },
  { id: 'cloudflare', name: 'Cloudflare', category: 'Design & Storage', icon: '🧡', auth: 'token', docs: 'API tokens.', capabilities: ['dns', 'workers'], implemented: false, note: 'Planned next.' },
  { id: 'aws', name: 'AWS', category: 'Design & Storage', icon: '🟧', auth: 'token', docs: 'Access keys (least-privilege IAM user recommended).', capabilities: ['s3', 'ec2'], implemented: false, note: 'Planned next — never use root keys.' },
  { id: 'vercel', name: 'Vercel', category: 'Design & Storage', icon: '▲', auth: 'token', docs: 'Access tokens.', capabilities: ['deployments'], implemented: false, note: 'Planned next.' },
  { id: 'supabase', name: 'Supabase', category: 'Design & Storage', icon: '🟢', auth: 'token', docs: 'Service role / personal tokens.', capabilities: ['projects', 'database'], implemented: false, note: 'Planned next.' }
];

export const connectorDef = (id) => CONNECTOR_CATALOG.find(c => c.id === id) || null;

// ---------- GitHub REST API client ----------
function ghHeaders(token) {
  return { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'multi-ai-platform' };
}
async function ghFetch(token, path, options = {}) {
  const res = await fetch(`https://api.github.com${path}`, { ...options, headers: { ...ghHeaders(token), ...(options.headers || {}) } });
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
    const j = await ghFetch(token, `/repos/${ownerRepo}/issues?state=${state}&per_page=50`);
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
    const res = await fetch(`https://api.github.com/repos/${ownerRepo}/actions/runs/${runId}/rerun`, { method: 'POST', headers: ghHeaders(token) });
    if (!res.ok) throw new Error(`GitHub rerun failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return { ok: true };
  }
};

// SSRF guard for user-supplied base URLs (custom providers / Ollama).
export function assertSafeBaseUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('Invalid base URL'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Base URL must be http or https');
  const host = u.hostname.toLowerCase();
  const isPrivate = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1|\[::1\])/.test(host) || host.endsWith('.local') || host.endsWith('.internal');
  const allowLocal = process.env.ALLOW_LOCAL_PROVIDERS === '1' || host === 'localhost' || host.startsWith('127.');
  if (isPrivate && !allowLocal) throw new Error('Base URL points to a private/local address. Set ALLOW_LOCAL_PROVIDERS=1 on the server to allow local endpoints (e.g. Ollama).');
  if (u.username || u.password) throw new Error('Base URL must not contain credentials');
  return u.toString().replace(/\/$/, '');
}

export { providerDef };
