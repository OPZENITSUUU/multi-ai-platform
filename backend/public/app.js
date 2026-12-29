/* Multi-AI Platform — Client Application */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHttpsUrl = (u) => {
  try {
    const parsed = new URL(String(u || ''));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch { return '#'; }
};

function readCookie(name) {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : '';
}

const AUTH_TOKEN_KEY = 'mai-auth-token';
const CSRF_TOKEN_KEY = 'mai-csrf-token';

function loadSessionTokens() {
  try {
    return {
      authToken: sessionStorage.getItem(AUTH_TOKEN_KEY) || '',
      csrfToken: sessionStorage.getItem(CSRF_TOKEN_KEY) || ''
    };
  } catch {
    return { authToken: '', csrfToken: '' };
  }
}

function saveSessionTokens(authToken, csrfToken) {
  if (typeof authToken === 'string') {
    state.authToken = authToken;
    try { authToken ? sessionStorage.setItem(AUTH_TOKEN_KEY, authToken) : sessionStorage.removeItem(AUTH_TOKEN_KEY); } catch {}
  }
  if (typeof csrfToken === 'string') {
    state.csrfToken = csrfToken;
    try { csrfToken ? sessionStorage.setItem(CSRF_TOKEN_KEY, csrfToken) : sessionStorage.removeItem(CSRF_TOKEN_KEY); } catch {}
  }
}

const initialTokens = loadSessionTokens();

const state = {
  user: null,
  authToken: initialTokens.authToken, // Tab-scoped sessionStorage Bearer token for embedded previews
  csrfToken: initialTokens.csrfToken,
  noUsersYet: false,
  meta: null,
  accounts: [],
  conversations: [],
  activeConv: null,
  chatMode: 'chat',
  projects: [],
  tasks: [],
  connectors: [],
  connCategory: 'all',
  apiTokens: [],
  releases: [],
  currentTaskId: null,
  taskTimer: null,
  attachText: '',
  attachName: '',
  view: 'dashboard',
  authMode: 'login',
  wsUndoStack: [],
  wsAiConvId: null,
  codeBlockStore: new Map(),
  codeBlockSeq: 0
};

function authHeaders(extra = {}) {
  const h = { 'X-Requested-With': 'fetch', ...extra };
  if (state.authToken) h.Authorization = `Bearer ${state.authToken}`;
  const csrf = state.csrfToken || readCookie('csrf');
  if (csrf) h['X-CSRF-Token'] = csrf;
  return h;
}

async function api(path, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const headers = authHeaders(opts.headers || {});
  let body = opts.body;
  if (body && typeof body !== 'string') {
    body = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { credentials: 'same-origin', ...opts, method, headers, body });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    if (res.status === 401 && !/^\/api\/auth\/(login|register)/.test(path)) {
      saveSessionTokens('', '');
    }
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

async function downloadAuthenticated(url, fallbackName) {
  try {
    const res = await fetch(url, { credentials: 'same-origin', headers: authHeaders() });
    if (!res.ok) {
      let msg = `Download failed (${res.status})`;
      try { const j = await res.json(); if (j?.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="([^"]+)"/);
    const filename = m ? m[1] : fallbackName;
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    toast(`Downloaded ${filename}`, 'ok');
  } catch (e) {
    toast(e.message, 'err');
  }
}

function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

function debounce(fn, ms = 280) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function money(n) { return `$${(Number(n) || 0).toFixed(4)}`; }
function fmtDate(s) {
  if (!s) return '—';
  try { return new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z')).toLocaleString(); } catch { return s; }
}

// ---------- Liquid Glass Dialog Helper (replaces native alert/prompt/confirm) ----------
function openDialog({ title, message = '', fields = [], okText = 'Confirm', cancelText = 'Cancel', danger = false, hideCancel = false }) {
  return new Promise((resolve) => {
    const modal = $('#appDialog');
    $('#appDialogTitle').textContent = title;
    $('#appDialogMessage').textContent = message;
    $('#appDialogMessage').classList.toggle('hidden', !message);
    const fieldsEl = $('#appDialogFields');
    fieldsEl.innerHTML = fields.map((f) => {
      if (f.type === 'readonly') {
        return `<label class="field" style="margin-top:10px"><span>${esc(f.label)}</span><input class="input mono" type="text" readonly value="${esc(f.value || '')}" data-dialog-field="${esc(f.name)}"></label>`;
      }
      if (f.type === 'checkbox') {
        return `<label class="check" style="margin-top:10px"><input type="checkbox" ${f.value ? 'checked' : ''} data-dialog-field="${esc(f.name)}"><span>${esc(f.label)}</span></label>`;
      }
      return `<label class="field" style="margin-top:10px"><span>${esc(f.label)}</span><input class="input ${f.mono ? 'mono' : ''}" type="${esc(f.type || 'text')}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} data-dialog-field="${esc(f.name)}"></label>`;
    }).join('');
    const okBtn = $('#appDialogOk');
    const cancelBtn = $('#appDialogCancel');
    okBtn.textContent = okText;
    okBtn.className = danger ? 'btn danger-soft' : 'btn primary';
    cancelBtn.textContent = cancelText;
    cancelBtn.classList.toggle('hidden', hideCancel);
    modal.classList.remove('hidden');

    const firstInput = fieldsEl.querySelector('input');
    if (firstInput) setTimeout(() => { firstInput.focus(); if (firstInput.select) firstInput.select(); }, 30);

    const onKey = (e) => { if (e.key === 'Escape' && !hideCancel) cleanup(null); };
    const onBackdrop = (e) => { if (e.target === modal && !hideCancel) cleanup(null); };
    document.addEventListener('keydown', onKey);
    modal.addEventListener('click', onBackdrop);

    const cleanup = (val) => {
      modal.classList.add('hidden');
      $('#appDialogForm').onsubmit = null;
      cancelBtn.onclick = null;
      document.removeEventListener('keydown', onKey);
      modal.removeEventListener('click', onBackdrop);
      resolve(val);
    };
    cancelBtn.onclick = () => cleanup(null);
    $('#appDialogForm').onsubmit = (e) => {
      e.preventDefault();
      if (!fields.length) return cleanup(true);
      const out = {};
      for (const f of fields) {
        const el = fieldsEl.querySelector(`[data-dialog-field="${CSS.escape(f.name)}"]`);
        out[f.name] = f.type === 'checkbox' ? !!el?.checked : (el?.value ?? '');
      }
      cleanup(out);
    };
  });
}

async function uiConfirm(title, message, okText = 'Delete', danger = true) {
  return !!(await openDialog({ title, message, okText, danger }));
}
async function uiPrompt(title, label, defaultValue = '', placeholder = '', okText = 'Save') {
  const res = await openDialog({ title, okText, fields: [{ name: 'value', label, value: defaultValue, placeholder, required: true }] });
  return res ? res.value.trim() : null;
}

// ---------- Safe Markdown + Interactive Code Blocks ----------
function renderMessageContent(text, allowApply = true) {
  const raw = String(text || '');
  const parts = [];
  const fenceRe = /```([^\n`]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match;
  while ((match = fenceRe.exec(raw)) !== null) {
    if (match.index > lastIdx) parts.push({ type: 'text', value: raw.slice(lastIdx, match.index) });
    const info = (match[1] || '').trim();
    let lang = 'code';
    let filePath = '';
    if (info.includes(':')) {
      const idx = info.indexOf(':');
      lang = info.slice(0, idx).trim() || 'code';
      filePath = info.slice(idx + 1).trim();
    } else if (info.includes('.')) {
      filePath = info;
      lang = info.split('.').pop() || 'code';
    } else if (info) {
      lang = info;
    }
    parts.push({ type: 'code', lang, filePath, value: match[2].replace(/\n$/, '') });
    lastIdx = fenceRe.lastIndex;
  }
  if (lastIdx < raw.length) parts.push({ type: 'text', value: raw.slice(lastIdx) });

  return parts.map((p) => {
    if (p.type === 'text') {
      let h = esc(p.value);
      h = h.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
      h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      h = h.replace(/^#{1,3}\s+(.+)$/gm, '<strong>$1</strong>');
      h = h.replace(/\n/g, '<br>');
      return h;
    }
    const id = `cb_${++state.codeBlockSeq}`;
    state.codeBlockStore.set(id, { code: p.value, lang: p.lang, filePath: p.filePath });
    const label = p.filePath ? `${p.filePath} · ${p.lang}` : p.lang;
    return `<div class="code-block-card">
      <div class="code-block-head">
        <span>${esc(label)}</span>
        <div class="code-block-actions">
          <button type="button" class="code-act-btn" data-copy-code="${id}">Copy</button>
          ${allowApply ? `<button type="button" class="code-act-btn" data-apply-code="${id}">Apply to Studio</button>` : ''}
        </div>
      </div>
      <pre><code>${esc(p.value)}</code></pre>
    </div>`;
  }).join('');
}

function bindCodeBlockActions(container, onApplyOverride = null) {
  $$('[data-copy-code]', container).forEach((btn) => {
    btn.onclick = async () => {
      const entry = state.codeBlockStore.get(btn.dataset.copyCode);
      if (!entry) return;
      try {
        await navigator.clipboard.writeText(entry.code);
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      } catch {
        toast('Could not copy to clipboard', 'err');
      }
    };
  });
  $$('[data-apply-code]', container).forEach((btn) => {
    btn.onclick = async () => {
      const entry = state.codeBlockStore.get(btn.dataset.applyCode);
      if (!entry) return;
      if (onApplyOverride) return onApplyOverride(entry);
      const extMap = { javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', python: 'py', py: 'py', html: 'html', css: 'css', json: 'json', kotlin: 'kt', sql: 'sql', go: 'go', rust: 'rs' };
      const ext = extMap[entry.lang.toLowerCase()] || 'txt';
      const defaultPath = entry.filePath || `src/snippet.${ext}`;
      const chosenPath = await uiPrompt('Apply code to Coding Studio', 'Target file path', defaultPath, 'src/app.js', 'Open in Studio');
      if (!chosenPath) return;
      await applyCodeToWorkspace(chosenPath, entry.code, true);
    };
  });
}

async function applyCodeToWorkspace(filePath, code, switchView = true) {
  if (switchView) showView('workspace');
  await loadProjects();
  const prev = $('#wsEditor').value;
  if (prev && prev !== code) {
    state.wsUndoStack.push({ path: $('#wsFilePath').value, content: prev });
    $('#wsUndoBtn').classList.remove('hidden');
  }
  $('#wsFilePath').value = filePath;
  $('#wsEditor').value = code;
  updateWsStats();
  const pid = $('#wsProject').value || $('#codingProject').value;
  if (pid) {
    try {
      await api(`/api/projects/${pid}/files`, { method: 'PUT', body: { path: filePath, content: code } });
      await loadWsFiles();
      toast(`Saved ${filePath} to project`, 'ok');
    } catch (e) {
      toast(`Loaded into editor (save failed: ${e.message})`, 'err');
    }
  } else {
    toast(`Loaded ${filePath} into Coding Studio editor`, 'ok');
  }
}

// ---------- Icon Library (Clean Stroke SVGs) ----------
function connectorIconSvg(name) {
  const map = {
    github: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/>',
    gitlab: '<path d="M22 13.3L12 21 2 13.3l3-9.3 3.5 7h7L19 4z"/>',
    git: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6"/><path d="M18 15V9a3 3 0 0 0-3-3H9"/>',
    vercel: '<polygon points="12 4 21 20 3 20"/>',
    netlify: '<polygon points="12 2 22 12 12 22 2 12"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="12" y1="7" x2="12" y2="17"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    huggingface: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/>',
    sentry: '<path d="M12 3l9 16H3L12 3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
    webhook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
    slack: '<rect x="13" y="2" width="3" height="8" rx="1.5"/><path d="M19 8.5V10h1.5A1.5 1.5 0 1 0 19 8.5"/><rect x="8" y="14" width="3" height="8" rx="1.5"/><path d="M5 15.5V14H3.5A1.5 1.5 0 1 0 5 15.5"/>',
    discord: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    telegram: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    notion: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    airtable: '<polygon points="12 3 21 7.5 12 12 3 7.5 12 3"/><polyline points="3 12 12 16.5 21 12"/><polyline points="3 16.5 12 21 21 16.5"/>',
    linear: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    todoist: '<circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/>',
    figma: '<path d="M5 5.5A3.5 3.5 0 0 1 8.5 2H12v7H8.5A3.5 3.5 0 0 1 5 5.5z"/><path d="M12 2h3.5a3.5 3.5 0 1 1 0 7H12V2z"/><path d="M12 12.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0z"/>',
    dropbox: '<polygon points="7.5 4 12 7 7.5 10 3 7 7.5 4"/><polygon points="16.5 4 21 7 16.5 10 12 7 16.5 4"/><polygon points="7.5 10 12 13 7.5 16 3 13 7.5 10"/><polygon points="16.5 10 21 13 16.5 16 12 13 16.5 10"/><polyline points="7.5 17 12 20 16.5 17"/>',
    stripe: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    resend: '<rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>',
    check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/>',
    train: '<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16"/><path d="M8 21l2-4M16 21l-2-4"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    package: '<path d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    credit: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>'
  };
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${map[name] || '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'}</svg>`;
}

// ---------- Views & Theme ----------
const VIEW_META = {
  dashboard: ['Dashboard', 'Your multi-AI command center'],
  chat: ['AI Chat', 'Switch freely between conversation and Coding Mode with failover'],
  workspace: ['Coding Studio', 'Project editor paired with an inline AI coding assistant'],
  tasks: ['Agent Tasks', 'Autonomous multi-step orchestration with automatic handoff'],
  providers: ['Providers', 'Connect and prioritize your encrypted AI API keys'],
  integrations: ['Integrations', 'External apps, live webhooks, and revocable API tokens'],
  github: ['GitHub', 'Browse repositories, import files, and open pull requests'],
  updates: ['Updates', 'Versioned releases and integrity verification'],
  settings: ['Settings', 'Preferences, appearance, and administration']
};

function setTheme(t) {
  const clean = t === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = clean;
  localStorage.setItem('mai-theme', clean);
  const s = $('#setTheme');
  if (s) s.value = clean;
}

function showView(v) {
  state.view = v;
  $$('.view').forEach(el => el.classList.add('hidden'));
  $(`#view-${v}`)?.classList.remove('hidden');
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  const primaryDock = ['dashboard', 'chat', 'workspace', 'tasks'];
  $$('.dock-btn[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $('#dockMoreBtn')?.classList.toggle('active', !primaryDock.includes(v));
  const [title, sub] = VIEW_META[v] || [v, ''];
  $('#viewTitle').textContent = title;
  $('#viewSub').textContent = sub;
  $('#sidebar').classList.remove('open');
  $('#sidebarScrim').classList.add('hidden');

  if (v === 'dashboard') loadDashboard();
  if (v === 'chat') { loadChatAccounts(); loadConversations(); loadProjects().then(() => loadProjectsInto('#codingProject')); }
  if (v === 'workspace') { loadProjects(); loadChatAccounts(true); }
  if (v === 'tasks') { loadTasks(); loadProjects().then(() => loadProjectsInto('#taskProject')); fillTaskProviders(); }
  if (v === 'providers') { loadProviders(); loadUsage(); }
  if (v === 'integrations') { loadConnectors(); loadApiTokens(); $('#serverBaseUrl').textContent = window.location.origin; }
  if (v === 'github') { loadProjects().then(() => loadProjectsInto('#ghProject')); }
  if (v === 'updates') loadUpdates();
  if (v === 'settings') loadSettings();
}

// ---------- Boot & Auth ----------
async function boot() {
  setTheme(localStorage.getItem('mai-theme') || 'light');
  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
    if (me.csrf) saveSessionTokens(undefined, me.csrf);
    enterApp();
  } catch {
    $('#boot').classList.add('hidden');
    $('#authView').classList.remove('hidden');
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      const status = res.ok ? await res.json() : null;
      state.noUsersYet = status && status.hasUsers === false;
      setAuthMode(state.noUsersYet ? 'register' : 'login');
    } catch {
      setAuthMode('login');
    }
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

function enterApp() {
  $('#boot').classList.add('hidden');
  $('#authView').classList.add('hidden');
  $('#appView').classList.remove('hidden');
  $('#userName').textContent = state.user.name || state.user.email;
  $('#userEmail').textContent = state.user.email;
  $('#userAvatar').textContent = (state.user.name || state.user.email || 'U').trim()[0].toUpperCase();
  loadMeta().then(async () => {
    try { await api('/api/providers/builtin/ensure', { method: 'POST', body: {} }); } catch {}
    showView('dashboard');
    checkUpdates(true);
  });
}

async function loadMeta() {
  try {
    state.meta = await api('/api/meta');
    $('#versionBadge').textContent = 'v' + state.meta.version;
    const provOpts = state.meta.providers.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    $('#provType').innerHTML = provOpts;
    $('#setProvider').innerHTML = '<option value="">Auto by priority</option>' + provOpts;
    updateProviderFormHints();
    $('#connService').innerHTML = state.meta.connectors.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.implemented ? ' (Live)' : ''}</option>`).join('');
    updateConnectorHints();
  } catch (e) { console.warn('meta', e); }
}

function updatePwCounter() {
  const counter = $('#pwCounter');
  if (!counter) return;
  const len = ($('#authPassword').value || '').length;
  counter.textContent = `${len} / 10+`;
  counter.classList.toggle('ready', len >= 10);
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isReg = mode === 'register';
  $('#tabLogin').classList.toggle('active', !isReg);
  $('#tabRegister').classList.toggle('active', isReg);
  $('#tabLogin').setAttribute('aria-selected', String(!isReg));
  $('#tabRegister').setAttribute('aria-selected', String(isReg));
  $('#nameField').classList.toggle('hidden', !isReg);
  $('#pwHint').classList.toggle('hidden', !isReg);
  $('#firstRunBanner')?.classList.toggle('hidden', !(state.noUsersYet && isReg));
  $('#authHeading').textContent = isReg ? 'Create your account' : 'Welcome back';
  $('#authSub').textContent = isReg ? 'Start chatting, coding, and orchestrating AI agents in seconds.' : 'Sign in to access your AI models, chats, and coding workspace.';
  $('#authSubmit').textContent = isReg ? 'Create account' : 'Sign in';
  const pw = $('#authPassword');
  pw.autocomplete = isReg ? 'new-password' : 'current-password';
  pw.placeholder = isReg ? 'At least 10 characters' : 'Enter your password';
  updatePwCounter();
  $('#authError').classList.add('hidden');
}
$('#tabLogin').onclick = () => setAuthMode('login');
$('#tabRegister').onclick = () => setAuthMode('register');
$('#authPassword').addEventListener('input', updatePwCounter);

$('#togglePwBtn').onclick = () => {
  const pw = $('#authPassword');
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  $('#togglePwBtn').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
};

$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errBox = $('#authError');
  errBox.classList.add('hidden');
  const email = $('#authEmail').value.trim();
  const password = $('#authPassword').value;
  const name = $('#authName').value.trim();
  if (!email) { errBox.textContent = 'Please enter your email address.'; errBox.classList.remove('hidden'); return; }
  if (!password) { errBox.textContent = 'Please enter your password.'; errBox.classList.remove('hidden'); return; }
  if (state.authMode === 'register' && password.length < 10) {
    errBox.textContent = 'Password must be at least 10 characters for a new account.';
    errBox.classList.remove('hidden');
    return;
  }
  const isLogin = state.authMode === 'login';
  const btn = $('#authSubmit');
  btn.disabled = true;
  btn.textContent = isLogin ? 'Signing in…' : 'Creating account…';
  try {
    const path = isLogin ? '/api/auth/login' : '/api/auth/register';
    const data = await api(path, { method: 'POST', body: isLogin ? { email, password } : { email, password, name } });
    state.user = data.user;
    state.noUsersYet = false;
    saveSessionTokens(data.token || '', data.csrf || '');
    $('#authPassword').value = '';
    updatePwCounter();
    $('#firstRunBanner')?.classList.add('hidden');
    enterApp();
    toast(isLogin ? 'Welcome back' : 'Account created — welcome!', 'ok');
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = state.authMode === 'login' ? 'Sign in' : 'Create account';
  }
});

$('#logoutBtn').onclick = async () => {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch {}
  state.user = null;
  saveSessionTokens('', '');
  state.activeConv = null;
  $('#appView').classList.add('hidden');
  $('#authView').classList.remove('hidden');
  setAuthMode('login');
  toast('Signed out', 'ok');
};

// ---------- Navigation & Shortcuts ----------
$$('.nav-item, .dock-btn[data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));
$$('[data-goto]').forEach(b => b.onclick = () => showView(b.dataset.goto));
const openDrawer = () => { $('#sidebar').classList.add('open'); $('#sidebarScrim').classList.remove('hidden'); };
const closeDrawer = () => { $('#sidebar').classList.remove('open'); $('#sidebarScrim').classList.add('hidden'); };
$('#menuBtn').onclick = openDrawer;
$('#dockMoreBtn')?.addEventListener('click', openDrawer);
$('#sidebarScrim').onclick = closeDrawer;
$('#themeToggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#quickTaskBtn').onclick = () => showView('tasks');
$('#quickCodingBtn').onclick = () => { setChatMode('coding'); showView('chat'); };
$('#dashStartCodeBtn').onclick = () => { setChatMode('coding'); showView('chat'); };

document.addEventListener('keydown', (e) => {
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  const typing = ['input', 'textarea', 'select'].includes(tag);
  if (e.key === 'Escape') {
    closeDrawer();
    if (!$('#updateModal').classList.contains('hidden')) $('#updateModal').classList.add('hidden');
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); showView('chat'); setTimeout(() => $('#convSearch')?.focus(), 60); }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && state.view === 'chat') { e.preventDefault(); $('#chatForm').requestSubmit(); }
  if (!typing && /^[1-9]$/.test(e.key)) {
    const views = Object.keys(VIEW_META);
    const v = views[+e.key - 1];
    if (v) showView(v);
  }
});

// ---------- Dashboard ----------
async function loadDashboard() {
  const [prov, tasks, usage, convs] = await Promise.allSettled([
    api('/api/providers'), api('/api/tasks?limit=6'), api('/api/usage'), api('/api/conversations?limit=1')
  ]);
  const accounts = prov.status === 'fulfilled' ? prov.value.accounts : [];
  const taskList = tasks.status === 'fulfilled' ? tasks.value.tasks : [];
  const totals = usage.status === 'fulfilled' ? usage.value.totals : { tin: 0, tout: 0, cost: 0, calls: 0 };
  const convCount = convs.status === 'fulfilled' ? (convs.value.total || 0) : 0;
  const running = taskList.filter(t => t.status === 'running').length;

  $('#dashStats').innerHTML = `
    <div class="stat"><div class="num">${accounts.filter(a => a.enabled).length}</div><div class="lbl">Active AI accounts</div></div>
    <div class="stat"><div class="num">${convCount}</div><div class="lbl">Chat &amp; coding sessions</div></div>
    <div class="stat"><div class="num">${running}</div><div class="lbl">Running agent tasks</div></div>
    <div class="stat"><div class="num">${money(totals.cost)}</div><div class="lbl">Est. spend · ${(totals.tin + totals.tout || 0).toLocaleString()} tokens</div></div>`;

  const badge = $('#taskBadge');
  if (running) { badge.textContent = String(running); badge.classList.remove('hidden'); } else badge.classList.add('hidden');

  $('#dashTasks').innerHTML = taskList.length
    ? taskList.map(t => taskCardHtml(t, true)).join('')
    : `<div class="empty-state"><h3>No tasks yet</h3><p>Launch an orchestrated task and agents will plan, code, and hand off seamlessly.</p><button class="btn primary small" data-dash-new-task type="button">Create task</button></div>`;
  bindTaskCards($('#dashTasks'));
  $('[data-dash-new-task]')?.addEventListener('click', () => showView('tasks'));

  $('#dashProviders').innerHTML = accounts.length
    ? accounts.slice(0, 6).map(a => `
      <div class="list-row">
        <div class="grow">
          <strong>${esc(a.label || a.provider)}</strong>
          <div class="meta-line">${esc(a.provider)} · ${esc(a.default_model || 'default model')} · Priority ${a.priority}</div>
        </div>
        <span class="status-label ${a.status === 'connected' ? 'ok' : a.status === 'error' ? 'err' : 'warn'}">${esc(a.enabled ? a.status : 'disabled')}</span>
      </div>`).join('')
    : `<div class="empty-state"><p>No providers configured yet. Add an API key in Providers to get started.</p></div>`;
}

// ---------- Chat & Coding Mode ----------
function setChatMode(mode) {
  state.chatMode = mode === 'coding' ? 'coding' : 'chat';
  const isCode = state.chatMode === 'coding';
  $('#modeChatBtn')?.classList.toggle('active', !isCode);
  $('#modeCodingBtn')?.classList.toggle('active', isCode);
  $('#codingModeBar')?.classList.toggle('hidden', !isCode);
  const input = $('#chatInput');
  if (input) input.placeholder = isCode ? 'Describe the code to write, debug, or refactor…' : 'Message your AI… (Enter to send, Shift+Enter for new line)';
  if (isCode && Number($('#chatTemp').value) === 0.7) $('#chatTemp').value = 0.2;
  if (!isCode && Number($('#chatTemp').value) === 0.2) $('#chatTemp').value = 0.7;
  if (state.activeConv && state.activeConv.mode !== state.chatMode) {
    api(`/api/conversations/${state.activeConv.id}`, { method: 'PATCH', body: { mode: state.chatMode } }).catch(() => {});
    state.activeConv.mode = state.chatMode;
  }
}
$('#modeChatBtn').onclick = () => setChatMode('chat');
$('#modeCodingBtn').onclick = () => setChatMode('coding');

$$('[data-quick-prompt]').forEach(btn => {
  btn.onclick = () => {
    const input = $('#chatInput');
    input.value = btn.dataset.quickPrompt + input.value;
    input.focus();
  };
});

async function loadChatAccounts(forWorkspace = false) {
  try {
    const data = await api('/api/providers');
    state.accounts = data.accounts;
    const enabled = state.accounts.filter(a => a.enabled);
    const options = enabled.map(a => `<option value="${a.id}">${esc(a.label || a.provider)} (${esc(a.provider)})</option>`).join('')
      || '<option value="">No providers — add one first</option>';
    const sel = $('#chatAccount');
    if (sel) {
      sel.innerHTML = options;
      if (state.activeConv?.account_id && [...sel.options].some(o => Number(o.value) === Number(state.activeConv.account_id))) {
        sel.value = state.activeConv.account_id;
      }
      await loadChatModels();
    }
    const wsSel = $('#wsAiAccount');
    if (wsSel && (forWorkspace || !wsSel.options.length)) {
      const prev = wsSel.value;
      wsSel.innerHTML = options;
      if (prev && [...wsSel.options].some(o => o.value === prev)) wsSel.value = prev;
    }
  } catch (e) { toast(e.message, 'err'); }
}

async function loadChatModels() {
  const id = $('#chatAccount').value;
  const sel = $('#chatModel');
  if (!id) { sel.innerHTML = '<option value="">No model</option>'; return; }
  const acct = state.accounts.find(a => Number(a.id) === Number(id));
  const def = state.meta?.providers.find(p => p.id === acct?.provider);
  const curated = Array.isArray(def?.models) ? def.models : [];
  const fallbackModel = state.activeConv?.model || acct?.default_model || def?.defaultModel || '';
  const renderList = (items) => {
    const seen = new Set();
    const merged = [];
    for (const m of items) {
      if (!m?.id || seen.has(m.id)) continue;
      seen.add(m.id);
      merged.push(m);
    }
    if (fallbackModel && !seen.has(fallbackModel)) {
      merged.unshift({ id: fallbackModel, name: fallbackModel });
    }
    if (!merged.length) {
      sel.innerHTML = '<option value="">No models available</option>';
      return;
    }
    sel.innerHTML = merged.map(m => `<option value="${esc(m.id)}">${esc(m.name || m.id)}</option>`).join('');
    if (fallbackModel) sel.value = fallbackModel;
  };
  renderList(curated);
  try {
    const data = await api(`/api/providers/${id}/models`);
    renderList([...curated, ...(data.models || [])]);
  } catch {
    renderList(curated);
  }
}
$('#chatAccount').addEventListener('change', loadChatModels);

async function loadConversations() {
  const q = ($('#convSearch').value || '').trim().toLowerCase();
  try {
    const data = await api('/api/conversations?limit=100');
    state.conversations = data.conversations.filter(c => !q || c.title.toLowerCase().includes(q));
    $('#convList').innerHTML = state.conversations.length
      ? state.conversations.map(c => `
        <button type="button" class="conv-item ${state.activeConv?.id === c.id ? 'active' : ''}" data-conv="${c.id}">
          <strong>${esc(c.title)}</strong>
          <span>${c.mode === 'coding' ? 'Coding · ' : ''}${esc(c.provider || 'Auto')} · ${fmtDate(c.updated_at)}</span>
        </button>`).join('')
      : `<div class="empty-state"><p>No conversations yet. Click + New to begin.</p></div>`;
    $$('#convList .conv-item').forEach(b => b.onclick = () => openConversation(+b.dataset.conv));
    if (!state.activeConv && state.conversations.length) await openConversation(state.conversations[0].id);
  } catch (e) { toast(e.message, 'err'); }
}
$('#convSearch').addEventListener('input', debounce(() => loadConversations(), 260));

async function createConversation(mode = state.chatMode) {
  const acctId = +$('#chatAccount').value || null;
  const acct = state.accounts.find(a => Number(a.id) === acctId);
  const data = await api('/api/conversations', {
    method: 'POST',
    body: {
      title: mode === 'coding' ? 'New coding session' : 'New conversation',
      mode,
      provider: acct?.provider || '',
      model: $('#chatModel').value || '',
      accountId: acctId,
      projectId: mode === 'coding' ? (+$('#codingProject').value || null) : null
    }
  });
  state.activeConv = data.conversation;
  renderMessages([]);
  await loadConversations();
  return data.conversation;
}

async function openConversation(id) {
  try {
    const data = await api(`/api/conversations/${id}`);
    state.activeConv = data.conversation;
    setChatMode(state.activeConv.mode || 'chat');
    renderMessages(data.messages);
    $$('#convList .conv-item').forEach(b => b.classList.toggle('active', +b.dataset.conv === id));
    if (state.activeConv.account_id && [...$('#chatAccount').options].some(o => Number(o.value) === Number(state.activeConv.account_id))) {
      $('#chatAccount').value = state.activeConv.account_id;
      await loadChatModels();
    }
    if (state.activeConv.model && [...$('#chatModel').options].some(o => o.value === state.activeConv.model)) {
      $('#chatModel').value = state.activeConv.model;
    }
    $('#codingProject').value = state.activeConv.project_id ? String(state.activeConv.project_id) : '';
    $('#chatTemp').value = state.activeConv.temperature ?? (state.chatMode === 'coding' ? 0.2 : 0.7);
    $('#chatMaxTokens').value = state.activeConv.max_tokens || (state.chatMode === 'coding' ? 8192 : 4096);
  } catch (e) { toast(e.message, 'err'); }
}

function renderMessages(messages) {
  const box = $('#chatMessages');
  if (!messages.length) {
    box.innerHTML = `<div class="empty-state"><h3>${state.chatMode === 'coding' ? 'Coding Mode ready' : 'Start a conversation'}</h3><p>${state.chatMode === 'coding' ? 'Link a workspace project above and ask for complete code, bug fixes, or tests. Every code block can be copied or sent straight to Coding Studio.' : 'Pick a provider and model above, then send a message. Chat fails over automatically if a provider runs out.'}</p></div>`;
    return;
  }
  box.innerHTML = messages.map(m => {
    if (m.role === 'assistant' && m.error) return `<div class="msg error">${esc(m.error)}<span class="meta">Failed</span></div>`;
    const meta = [m.provider, m.model].filter(Boolean).join(' · ');
    const html = m.role === 'user' ? esc(m.content) : renderMessageContent(m.content, true);
    return `<div class="msg ${esc(m.role)}">${html}${meta ? `<span class="meta">${esc(meta)}</span>` : ''}</div>`;
  }).join('');
  bindCodeBlockActions(box);
  box.scrollTop = box.scrollHeight;
}

$('#newConvBtn').onclick = async () => {
  try { await createConversation(state.chatMode); toast('New session created', 'ok'); } catch (e) { toast(e.message, 'err'); }
};
$('#chatBranchBtn').onclick = async () => {
  if (!state.activeConv) return toast('Open a session first', 'err');
  try {
    const d = await api(`/api/conversations/${state.activeConv.id}/branch`, { method: 'POST', body: {} });
    state.activeConv = d.conversation;
    await loadConversations();
    await openConversation(d.conversation.id);
    toast('Conversation branched', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};
$('#chatExportBtn').onclick = () => {
  if (!state.activeConv) return toast('Open a session first', 'err');
  downloadAuthenticated(`/api/conversations/${state.activeConv.id}/export`, `conversation-${state.activeConv.id}.md`);
};
$('#chatDeleteBtn').onclick = async () => {
  if (!state.activeConv) return;
  if (!(await uiConfirm('Delete conversation?', 'This will permanently remove all messages in this session.', 'Delete'))) return;
  try {
    await api(`/api/conversations/${state.activeConv.id}`, { method: 'DELETE' });
    state.activeConv = null;
    renderMessages([]);
    await loadConversations();
    toast('Conversation deleted', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};

$('#chatFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 2 * 1024 * 1024) { toast('File too large (max 2 MB text)', 'err'); return; }
  state.attachText = await f.text();
  state.attachName = f.name;
  $('#chatAttachHint').textContent = `Attached: ${f.name} (${f.size} bytes)`;
});

// Enter sends, Shift+Enter adds newline
$('#chatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    $('#chatForm').requestSubmit();
  }
});
$('#chatInput').addEventListener('input', (e) => {
  e.target.style.height = 'auto';
  e.target.style.height = Math.min(150, e.target.scrollHeight) + 'px';
});

$('#chatForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#chatInput');
  const content = input.value.trim();
  if (!content) return;
  $('#chatError').classList.add('hidden');
  const btn = $('#chatSendBtn');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    if (!state.activeConv) await createConversation(state.chatMode);
    const box = $('#chatMessages');
    if (box.querySelector('.empty-state')) box.innerHTML = '';
    const tmp = document.createElement('div');
    tmp.className = 'msg user';
    tmp.textContent = content;
    box.appendChild(tmp);
    const thinking = document.createElement('div');
    thinking.className = 'msg assistant';
    thinking.textContent = state.chatMode === 'coding' ? 'Writing code…' : 'Thinking…';
    box.appendChild(thinking);
    box.scrollTop = box.scrollHeight;

    const attachments = state.attachText ? [{ name: state.attachName || 'attachment.txt', text: state.attachText }] : [];
    const data = await api('/api/chat', {
      method: 'POST',
      body: {
        conversationId: state.activeConv.id,
        content,
        attachments,
        mode: state.chatMode,
        language: $('#codingLang').value,
        projectId: state.chatMode === 'coding' ? (+$('#codingProject').value || undefined) : undefined,
        accountId: +$('#chatAccount').value || undefined,
        provider: state.accounts.find(a => Number(a.id) === Number($('#chatAccount').value))?.provider,
        model: $('#chatModel').value || undefined,
        temperature: +$('#chatTemp').value,
        maxTokens: +$('#chatMaxTokens').value
      }
    });
    input.value = '';
    input.style.height = 'auto';
    state.attachText = '';
    state.attachName = '';
    $('#chatAttachHint').textContent = '';
    $('#chatFile').value = '';
    if (data.attempts?.length) {
      toast(`Answered by ${data.provider} after failover from ${data.attempts.map(a => a.provider).join(', ')}`, 'ok');
    }
    await openConversation(state.activeConv.id);
    loadConversations();
  } catch (err) {
    const b = $('#chatError');
    b.textContent = err.message;
    b.classList.remove('hidden');
    if (state.activeConv) { try { await openConversation(state.activeConv.id); } catch {} }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send';
  }
});

// ---------- Coding Studio (Workspace + AI Assistant) ----------
function updateWsStats() {
  const txt = $('#wsEditor').value || '';
  const lines = txt ? txt.split('\n').length : 0;
  $('#wsStats').textContent = `${lines} lines · ${txt.length} chars`;
}
$('#wsEditor').addEventListener('input', updateWsStats);

$('#wsToggleAiBtn').onclick = () => {
  $('#wsStudioLayout').classList.toggle('ai-collapsed');
};

$('#wsUndoBtn').onclick = () => {
  const snap = state.wsUndoStack.pop();
  if (!snap) return;
  $('#wsFilePath').value = snap.path;
  $('#wsEditor').value = snap.content;
  updateWsStats();
  if (!state.wsUndoStack.length) $('#wsUndoBtn').classList.add('hidden');
  toast('Reverted editor to previous snapshot', 'ok');
};

$$('[data-ws-preset]').forEach(btn => {
  btn.onclick = () => {
    $('#wsAiPrompt').value = btn.dataset.wsPreset;
    $('#wsAiPrompt').focus();
  };
});

$('#wsAiRunBtn').onclick = async () => {
  const prompt = $('#wsAiPrompt').value.trim();
  if (!prompt) return toast('Enter a coding request for the AI assistant', 'err');
  const errBox = $('#wsAiError');
  errBox.classList.add('hidden');
  const btn = $('#wsAiRunBtn');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  $('#wsAiOutput').innerHTML = '<div class="skeleton h-16"></div>';
  try {
    if (!state.wsAiConvId) {
      const created = await api('/api/conversations', {
        method: 'POST',
        body: { title: 'Coding Studio Assistant', mode: 'coding', projectId: +$('#wsProject').value || null }
      });
      state.wsAiConvId = created.conversation.id;
    }
    const activePath = $('#wsFilePath').value.trim();
    const activeContent = $('#wsEditor').value;
    const ext = activePath.split('.').pop() || 'auto';
    const data = await api('/api/chat', {
      method: 'POST',
      body: {
        conversationId: state.wsAiConvId,
        content: prompt,
        mode: 'coding',
        language: ext,
        projectId: +$('#wsProject').value || undefined,
        activeFile: activePath ? { path: activePath, content: activeContent } : undefined,
        accountId: +$('#wsAiAccount').value || undefined,
        temperature: 0.2,
        maxTokens: 8192
      }
    });
    const out = $('#wsAiOutput');
    out.innerHTML = `<div class="hint" style="margin-bottom:6px">${esc(data.provider)} · ${esc(data.model)}</div>${renderMessageContent(data.message?.content || '', true)}`;
    bindCodeBlockActions(out, (entry) => {
      const prev = $('#wsEditor').value;
      state.wsUndoStack.push({ path: $('#wsFilePath').value, content: prev });
      $('#wsUndoBtn').classList.remove('hidden');
      if (entry.filePath) $('#wsFilePath').value = entry.filePath;
      $('#wsEditor').value = entry.code;
      updateWsStats();
      toast('Applied code to editor (Undo available)', 'ok');
    });
  } catch (e) {
    errBox.textContent = e.message;
    errBox.classList.remove('hidden');
    $('#wsAiOutput').innerHTML = '<p class="hint">Try again after checking your provider key in Providers.</p>';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Run in Coding Mode';
  }
};

async function loadProjects() {
  try {
    const d = await api('/api/projects?limit=100');
    state.projects = d.projects;
    const cur = $('#wsProject').value;
    $('#wsProject').innerHTML = d.projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('') || '<option value="">No projects</option>';
    if (cur && [...$('#wsProject').options].some(o => o.value === cur)) $('#wsProject').value = cur;
    else if (d.projects.length) $('#wsProject').value = d.projects[0].id;
    await loadWsFiles();
    loadProjectsInto('#taskProject');
    loadProjectsInto('#ghProject');
    loadProjectsInto('#codingProject');
  } catch (e) { toast(e.message, 'err'); }
}

function loadProjectsInto(sel) {
  const el = $(sel);
  if (!el) return;
  const cur = el.value;
  el.innerHTML = '<option value="">No project linked</option>' + state.projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  if ([...el.options].some(o => o.value === cur)) el.value = cur;
}

async function loadWsFiles() {
  const pid = $('#wsProject').value;
  const box = $('#wsFileList');
  if (!pid) { box.innerHTML = '<p class="hint pad">Create a project to get started.</p>'; return; }
  try {
    const d = await api(`/api/projects/${pid}`);
    box.innerHTML = d.files.length
      ? d.files.map(f => `<button type="button" class="ws-file ${$('#wsFilePath').value === f.path ? 'active' : ''}" data-ws-file="${esc(f.path)}"><span>${esc(f.path)}</span><span class="hint mono">${f.size}B</span></button>`).join('')
      : '<p class="hint pad">No files yet. Click + File or use AI Assistant to generate code.</p>';
    $$('#wsFileList .ws-file').forEach(b => b.onclick = () => openWsFile(b.dataset.wsFile));
  } catch (e) { box.innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}

async function openWsFile(filePath) {
  const pid = $('#wsProject').value;
  if (!pid) return;
  try {
    const d = await api(`/api/projects/${pid}/files?path=${encodeURIComponent(filePath)}`);
    $('#wsFilePath').value = d.file.path;
    $('#wsEditor').value = d.file.content;
    updateWsStats();
    $$('#wsFileList .ws-file').forEach(b => b.classList.toggle('active', b.dataset.wsFile === filePath));
  } catch (e) { toast(e.message, 'err'); }
}

$('#wsProject').addEventListener('change', () => { state.wsAiConvId = null; loadWsFiles(); });
$('#wsNewProjectBtn').onclick = async () => {
  const name = await uiPrompt('Create workspace project', 'Project name', '', 'my-ai-app', 'Create');
  if (!name) return;
  try {
    const d = await api('/api/projects', { method: 'POST', body: { name } });
    await loadProjects();
    $('#wsProject').value = d.project.id;
    state.wsAiConvId = null;
    await loadWsFiles();
    toast('Project created', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};
$('#wsNewFileBtn').onclick = async () => {
  const p = await uiPrompt('New file', 'Relative file path', 'src/main.js', 'src/app.js', 'Create file');
  if (!p) return;
  $('#wsFilePath').value = p;
  $('#wsEditor').value = '';
  updateWsStats();
  $('#wsEditor').focus();
};
$('#wsSaveBtn').onclick = async () => {
  const pid = $('#wsProject').value;
  const path = $('#wsFilePath').value.trim();
  if (!pid) return toast('Create or select a project first', 'err');
  if (!path) return toast('Enter a file path first', 'err');
  try {
    await api(`/api/projects/${pid}/files`, { method: 'PUT', body: { path, content: $('#wsEditor').value } });
    toast(`Saved ${path}`, 'ok');
    loadWsFiles();
  } catch (e) { toast(e.message, 'err'); }
};
$('#wsDownloadBtn').onclick = () => {
  const pid = $('#wsProject').value;
  if (!pid) return toast('Select a project first', 'err');
  downloadAuthenticated(`/api/projects/${pid}/download`, `project-${pid}.json`);
};
$('#wsDeleteFileBtn').onclick = async () => {
  const pid = $('#wsProject').value;
  const path = $('#wsFilePath').value.trim();
  if (!pid || !path) return;
  if (!(await uiConfirm('Delete file?', `Remove "${path}" from this project?`, 'Delete'))) return;
  try {
    await api(`/api/projects/${pid}/files`, { method: 'DELETE', body: { path } });
    $('#wsEditor').value = '';
    $('#wsFilePath').value = '';
    updateWsStats();
    loadWsFiles();
    toast('File deleted', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};
$('#wsCheckBtn').onclick = async () => {
  try {
    const path = $('#wsFilePath').value;
    const lang = path.split('.').pop()?.toLowerCase() || '';
    const d = await api('/api/workspace/check', { method: 'POST', body: { code: $('#wsEditor').value, language: lang } });
    $('#wsCheckOut').innerHTML = d.issues.length
      ? d.issues.map(i => `<div class="issue"><strong>${esc(i.level.toUpperCase())}</strong> Line ${i.line || '—'}: ${esc(i.message)}</div>`).join('')
      : '<div class="issue" style="color:var(--ok)">Static check passed — no issues detected.</div>';
  } catch (e) { toast(e.message, 'err'); }
};

// ---------- Providers ----------
function updateProviderFormHints() {
  const id = $('#provType').value;
  const p = state.meta?.providers.find(x => x.id === id);
  const hint = $('#provKeyHint');
  const dl = $('#provModelList');
  if (!p) { hint.textContent = ''; if (dl) dl.innerHTML = ''; return; }
  hint.textContent = p.keyless ? `${p.docs} No key required.` : p.docs;
  $('#provBaseUrl').placeholder = p.id === 'custom' ? 'https://your-endpoint.example.com/v1' : (p.baseUrl || '');
  if (p.defaultModel) $('#provModel').placeholder = p.defaultModel;
  if (dl) {
    dl.innerHTML = (p.models || []).map(m => `<option value="${esc(m.id)}">${esc(m.name || m.id)}</option>`).join('');
  }
}
$('#provType').addEventListener('change', updateProviderFormHints);

async function loadProviders() {
  try {
    const data = await api('/api/providers');
    state.accounts = data.accounts;
    $('#providerList').innerHTML = state.accounts.length
      ? state.accounts.map(a => `
        <div class="list-row">
          <div class="grow">
            <strong>${esc(a.label || a.provider)}</strong>
            <div class="meta-line">${esc(a.provider)} · Key ${esc(a.key_masked || 'built-in')} · Model ${esc(a.default_model || 'default')} · Priority ${a.priority}</div>
            ${a.last_error ? `<div class="meta-line" style="color:var(--danger)">${esc(a.last_error)}</div>` : ''}
          </div>
          <span class="status-label ${a.status === 'connected' ? 'ok' : a.status === 'error' ? 'err' : 'warn'}">${esc(a.enabled ? a.status : 'disabled')}</span>
          <button class="btn small soft" data-edit-prov="${a.id}" type="button">Edit</button>
          <button class="btn small soft" data-test-prov="${a.id}" type="button">Test</button>
          <button class="btn small soft" data-models-prov="${a.id}" type="button">Models</button>
          <button class="btn small soft" data-toggle-prov="${a.id}" data-enabled="${a.enabled ? 1 : 0}" type="button">${a.enabled ? 'Disable' : 'Enable'}</button>
          <button class="btn small danger-soft" data-del-prov="${a.id}" type="button">Delete</button>
        </div>`).join('')
      : `<div class="empty-state"><p>No provider accounts yet. Add an API key below to get started.</p></div>`;

    $$('[data-edit-prov]').forEach(b => b.onclick = async () => {
      const acct = state.accounts.find(x => Number(x.id) === Number(b.dataset.editProv));
      if (!acct) return;
      const res = await openDialog({
        title: `Edit ${acct.label || acct.provider}`,
        okText: 'Save changes',
        fields: [
          { name: 'label', label: 'Account name', value: acct.label || '', required: true },
          { name: 'defaultModel', label: 'Default model', value: acct.default_model || '', mono: true },
          { name: 'priority', label: 'Priority (lower runs first)', type: 'number', value: String(acct.priority ?? 10) },
          { name: 'apiKey', label: 'New API key (leave blank to keep existing)', type: 'password', value: '', placeholder: 'Optional key rotation' }
        ]
      });
      if (!res) return;
      const payload = { label: res.label.trim(), defaultModel: res.defaultModel.trim(), priority: +res.priority };
      if (res.apiKey.trim()) payload.apiKey = res.apiKey.trim();
      try {
        await api(`/api/providers/${acct.id}`, { method: 'PATCH', body: payload });
        toast('Account updated', 'ok');
        loadProviders();
        loadChatAccounts();
      } catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-test-prov]').forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = 'Testing…';
      try { const r = await api(`/api/providers/${b.dataset.testProv}/test`, { method: 'POST', body: {} }); toast(`Connected — ${r.modelCount} models available`, 'ok'); }
      catch (e) { toast(e.message, 'err'); }
      finally { loadProviders(); loadChatAccounts(); }
    });
    $$('[data-models-prov]').forEach(b => b.onclick = async () => {
      try {
        const r = await api(`/api/providers/${b.dataset.modelsProv}/models`);
        toast(r.models.length ? `Models: ${r.models.slice(0, 6).map(m => m.id).join(', ')}${r.models.length > 6 ? '…' : ''}` : 'No models returned', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-toggle-prov]').forEach(b => b.onclick = async () => {
      try { await api(`/api/providers/${b.dataset.toggleProv}`, { method: 'PATCH', body: { enabled: b.dataset.enabled === '0' } }); loadProviders(); loadChatAccounts(); }
      catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-del-prov]').forEach(b => b.onclick = async () => {
      if (!(await uiConfirm('Delete provider account?', 'The encrypted API key will be permanently removed.', 'Delete'))) return;
      try { await api(`/api/providers/${b.dataset.delProv}`, { method: 'DELETE' }); loadProviders(); loadChatAccounts(); toast('Account deleted', 'ok'); }
      catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) { $('#providerList').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}

$('#providerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#providerFormError').classList.add('hidden');
  const okLine = $('#providerFormOk');
  okLine.classList.add('hidden');
  const providerName = state.meta?.providers.find(x => x.id === $('#provType').value)?.name || $('#provType').value;
  const label = $('#provLabel').value.trim() || providerName;
  const body = {
    provider: $('#provType').value,
    label,
    apiKey: $('#provKey').value.trim(),
    baseUrl: $('#provBaseUrl').value.trim(),
    defaultModel: $('#provModel').value.trim(),
    priority: +$('#provPriority').value,
    enabled: $('#provEnabled').checked
  };
  const submitBtn = $('#providerForm button[type=submit]');
  submitBtn.disabled = true; submitBtn.textContent = 'Saving…';
  try {
    const created = await api('/api/providers', { method: 'POST', body });
    const newId = created.account?.id;
    $('#provKey').value = '';
    $('#provLabel').value = '';
    if ($('#provTestAfterAdd')?.checked && newId) {
      try {
        const t = await api(`/api/providers/${newId}/test`, { method: 'POST', body: {} });
        okLine.textContent = `"${label}" connected successfully — ${t.modelCount} models available.`;
        okLine.classList.remove('hidden');
        toast(`Connected "${label}" (${t.modelCount} models)`, 'ok');
      } catch (testErr) {
        okLine.textContent = `"${label}" saved, but verification failed: ${testErr.message}`;
        okLine.classList.remove('hidden');
        toast(`Saved, verification failed: ${testErr.message}`, 'err');
      }
    } else {
      okLine.textContent = `"${label}" saved securely on the server.`;
      okLine.classList.remove('hidden');
      toast(`Saved "${label}"`, 'ok');
    }
    loadProviders();
    loadChatAccounts();
  } catch (err) {
    const b = $('#providerFormError');
    b.textContent = err.message;
    b.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Add API key';
  }
});

$('#provTestDraftBtn').onclick = () => {
  $('#provTestAfterAdd').checked = true;
  $('#providerForm').requestSubmit();
};

async function loadUsage() {
  try {
    const u = await api('/api/usage');
    $('#usageBox').innerHTML = `
      <div class="kv">
        <div><b>Tokens in</b><span>${(u.totals.tin || 0).toLocaleString()}</span></div>
        <div><b>Tokens out</b><span>${(u.totals.tout || 0).toLocaleString()}</span></div>
        <div><b>Est. cost</b><span>${money(u.totals.cost)}</span></div>
        <div><b>API calls</b><span>${u.totals.calls || 0}</span></div>
      </div>
      ${u.byProvider.length ? u.byProvider.map(r => `
        <div class="list-row">
          <div class="grow"><strong>${esc(r.provider)}</strong> <span class="hint">${esc(r.model || '')}</span></div>
          <span class="hint tabular">${(r.tin + r.tout).toLocaleString()} tokens</span>
          <span class="status-label ok tabular">${money(r.cost)}</span>
        </div>`).join('') : '<p class="hint pad">No usage recorded yet.</p>'}`;
  } catch (e) { $('#usageBox').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}
$('#refreshUsageBtn').onclick = loadUsage;

// ---------- Tasks ----------
function fillTaskProviders() {
  const sel = $('#taskProvider');
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = '<option value="">Auto (by priority)</option>' + (state.meta?.providers || []).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  sel.value = cur;
}
function statusLabel(s) {
  const map = { running: 'run', completed: 'ok', failed: 'err', paused: 'warn', cancelled: 'err', pending: 'warn' };
  return `<span class="status-label ${map[s] || ''}">${esc(s)}</span>`;
}
function taskCardHtml(t, compact = false) {
  const st = t.state || {};
  const total = st.steps?.length || 0;
  const done = st.completed?.length || 0;
  return `<article class="task-card" data-task-card="${t.id}" tabindex="0">
    <div class="row gap wrap">
      <h4 class="grow">${esc(t.title)}</h4>
      ${statusLabel(t.status)}
      <span class="hint tabular">${money(st.cost_usd || 0)}</span>
    </div>
    <div class="progress"><div class="progress-bar" style="width:${t.progress || 0}%"></div></div>
    <div class="meta-line tabular">${done}/${total} steps · ${t.progress || 0}% · Handoffs: ${st.handoffs || 0} · ${esc(t.assigned_provider || 'unassigned')}${st.pause_reason ? ` · Paused: ${esc(st.pause_reason)}` : ''}</div>
    ${compact ? '' : `<ol class="step-list">${(st.steps || []).map(s => `<li class="${(st.completed || []).includes(s.title) ? 'done' : ''}">${esc(s.title)}</li>`).join('') || '<li>Run the task to generate an execution plan.</li>'}</ol>`}
  </article>`;
}
function bindTaskCards(root) {
  $$('[data-task-card]', root).forEach(el => {
    el.onclick = () => openTask(+el.dataset.taskCard);
    el.onkeydown = (e) => { if (e.key === 'Enter') openTask(+el.dataset.taskCard); };
  });
}

async function loadTasks() {
  try {
    const data = await api('/api/tasks?limit=50');
    state.tasks = data.tasks;
    $('#taskList').innerHTML = data.tasks.length
      ? data.tasks.map(t => taskCardHtml(t)).join('')
      : `<article class="card glass-surface"><div class="empty-state"><h3>No agent tasks yet</h3><p>Describe an objective above to launch a planned, checkpointed task with automatic failover.</p></div></article>`;
    bindTaskCards($('#taskList'));
    const running = data.tasks.filter(t => t.status === 'running').length;
    const badge = $('#taskBadge');
    if (running) { badge.textContent = String(running); badge.classList.remove('hidden'); } else badge.classList.add('hidden');
    if (running === 0 && state.taskTimer) { clearInterval(state.taskTimer); state.taskTimer = null; }
    if (running > 0 && !state.taskTimer) {
      state.taskTimer = setInterval(() => {
        if (state.view === 'tasks') { loadTasks(); if (state.currentTaskId) openTask(state.currentTaskId, true); }
        if (state.view === 'dashboard') loadDashboard();
      }, 4000);
    }
  } catch (e) { $('#taskList').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}

$('#taskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = $('#taskTitle').value.trim();
  if (!title) return;
  try {
    const created = await api('/api/tasks', {
      method: 'POST',
      body: {
        title,
        objective: title,
        instructions: $('#taskInstructions').value.trim(),
        projectId: +$('#taskProject').value || null,
        config: {
          maxCostUsd: +$('#taskMaxCost').value,
          maxTokens: +$('#taskMaxTokens').value,
          maxHandoffs: +$('#taskMaxHandoffs').value,
          allowFailover: $('#taskFailover').checked,
          preferredProvider: $('#taskProvider').value
        }
      }
    });
    toast('Task created — starting agents', 'ok');
    await api(`/api/tasks/${created.task.id}/run`, { method: 'POST', body: {} });
    state.currentTaskId = created.task.id;
    await loadTasks();
    await openTask(created.task.id);
  } catch (err) { toast(err.message, 'err'); }
});

async function openTask(id, silent = false) {
  state.currentTaskId = id;
  try {
    const d = await api(`/api/tasks/${id}`);
    const t = d.task;
    const st = t.state || {};
    $('#taskDetailCard').classList.remove('hidden');
    $('#taskDetailTitle').textContent = t.title;
    $('#taskDetail').innerHTML = `
      <div class="row gap wrap">${statusLabel(t.status)}<span class="hint">${esc(t.assigned_provider || 'no provider yet')}${t.assigned_model ? ` · ${esc(t.assigned_model)}` : ''}</span></div>
      <div class="progress"><div class="progress-bar" style="width:${t.progress || 0}%"></div></div>
      <div class="kv">
        <div><b>Completed steps</b><span>${(st.completed || []).length} / ${(st.steps || []).length}</span></div>
        <div><b>Handoffs</b><span>${st.handoffs || 0}</span></div>
        <div><b>Tokens used</b><span>${(st.tokens_used || 0).toLocaleString()}</span></div>
        <div><b>Est. cost</b><span>${money(st.cost_usd || 0)}</span></div>
        <div><b>Files changed</b><span>${esc((st.files_changed || []).join(', ') || 'none')}</span></div>
        <div><b>Phase</b><span>${esc(st.phase || '—')}</span></div>
      </div>
      ${st.pause_reason ? `<div class="error-box">Paused safely: ${esc(st.pause_reason)}</div>` : ''}
      <h4>Steps</h4><ol class="step-list">${(st.steps || []).map(s => `<li class="${(st.completed || []).includes(s.title) ? 'done' : ''}"><strong>${esc(s.title)}</strong>${s.detail ? ` — ${esc(s.detail)}` : ''}</li>`).join('') || '<li>Plan not created yet.</li>'}</ol>
      <h4>Handoff history</h4>
      ${d.handoffs.length ? d.handoffs.slice().reverse().map(h => `<div class="list-row"><div class="grow"><strong>${esc(h.from_provider || '?')} → ${esc(h.to_provider || 'pending')}</strong><div class="meta-line">${esc(h.reason || '')} · ${fmtDate(h.created_at)}</div><div class="hint">${esc((h.summary || '').slice(0, 360))}</div></div></div>`).join('') : '<p class="hint">No handoffs yet.</p>'}
      <h4>Checkpoints</h4>
      <pre class="dump">${esc((d.checkpoints || []).slice(0, 5).map(c => `#${c.seq} [${c.reason}] ${c.summary}`).join('\n\n') || 'No checkpoints yet.')}</pre>`;
    if (!silent) $('#taskDetailCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) { if (!silent) toast(e.message, 'err'); }
}
$('#taskResumeBtn').onclick = async () => { if (!state.currentTaskId) return; try { await api(`/api/tasks/${state.currentTaskId}/run`, { method: 'POST', body: {} }); toast('Task resumed from checkpoint', 'ok'); loadTasks(); openTask(state.currentTaskId); } catch (e) { toast(e.message, 'err'); } };
$('#taskCancelBtn').onclick = async () => { if (!state.currentTaskId) return; try { await api(`/api/tasks/${state.currentTaskId}/cancel`, { method: 'POST', body: {} }); toast('Cancel requested', 'ok'); loadTasks(); openTask(state.currentTaskId); } catch (e) { toast(e.message, 'err'); } };
$('#taskCloseDetail').onclick = () => $('#taskDetailCard').classList.add('hidden');

// ---------- Integrations & External App API Tokens ----------
$('#copyBaseUrlBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(window.location.origin); toast('Server URL copied', 'ok'); }
  catch { toast('Could not copy URL', 'err'); }
};

async function loadApiTokens() {
  try {
    const d = await api('/api/tokens');
    state.apiTokens = d.tokens || [];
    $('#apiTokenList').innerHTML = state.apiTokens.length
      ? state.apiTokens.map(t => `
        <div class="list-row">
          <div class="grow">
            <strong>${esc(t.label)}</strong>
            <div class="meta-line mono">${esc(t.token_prefix)} · Created ${fmtDate(t.created_at)}${t.last_used_at ? ` · Used ${fmtDate(t.last_used_at)}` : ''}</div>
          </div>
          <button class="btn small danger-soft" data-revoke-token="${t.id}" type="button">Revoke</button>
        </div>`).join('')
      : '<p class="hint">No external app tokens created yet.</p>';
    $$('[data-revoke-token]').forEach(b => b.onclick = async () => {
      if (!(await uiConfirm('Revoke API token?', 'Any external app using this token will lose access immediately.', 'Revoke'))) return;
      try { await api(`/api/tokens/${b.dataset.revokeToken}`, { method: 'DELETE' }); toast('Token revoked', 'ok'); loadApiTokens(); }
      catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) { $('#apiTokenList').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}

$('#newApiTokenBtn').onclick = async () => {
  const label = await uiPrompt('Generate external app token', 'Token label', 'Android App', 'e.g. Android App, CI Bot', 'Generate');
  if (!label) return;
  try {
    const d = await api('/api/tokens', { method: 'POST', body: { label } });
    loadApiTokens();
    await openDialog({
      title: 'Copy your new app token',
      message: 'This token is shown only once. Store it safely in your external app or Android client settings.',
      okText: 'Done',
      hideCancel: true,
      fields: [
        { name: 'url', label: 'Server Base URL', type: 'readonly', value: window.location.origin },
        { name: 'token', label: 'Bearer Token', type: 'readonly', value: d.token }
      ]
    });
  } catch (e) { toast(e.message, 'err'); }
};

function updateConnectorHints() {
  const id = $('#connService').value;
  const c = state.meta?.connectors.find(x => x.id === id);
  if (!c) return;
  const isWebhook = id === 'custom-webhook';
  $('#connWebhookField').classList.toggle('hidden', !isWebhook);
  $('#connTokenLabel').textContent = isWebhook ? 'Signing secret (optional, HMAC-SHA256)' : 'Access token';
  $('#connToken').placeholder = isWebhook ? 'Optional secret for X-MultiAI-Signature header' : 'Paste access token (encrypted on the server)';
  $('#connHint').textContent = `${c.docs || ''} ${c.implemented ? 'Supports live verification.' : c.note || 'Vault ready.'}`;
}
$('#connService').addEventListener('change', updateConnectorHints);

$$('#connCategoryTabs .seg-btn').forEach(btn => {
  btn.onclick = () => {
    state.connCategory = btn.dataset.connCat;
    $$('#connCategoryTabs .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderConnectorGrid();
  };
});
$('#connectorSearch').addEventListener('input', debounce(() => renderConnectorGrid(), 200));

function renderConnectorGrid() {
  const q = ($('#connectorSearch').value || '').toLowerCase();
  const cat = state.connCategory;
  const list = (state.meta?.connectors || []).filter(c => {
    const matchCat = cat === 'all' || c.category === cat;
    const matchQ = !q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  $('#connectorGrid').innerHTML = list.length
    ? list.map(c => `
      <div class="connector-card">
        <div class="connector-icon-wrap">${connectorIconSvg(c.icon)}</div>
        <h4>${esc(c.name)}</h4>
        <div class="connector-status ${c.implemented ? 'live' : ''}">${esc(c.category)} · ${c.implemented ? 'Live verify ready' : 'Vault ready'}</div>
        <p>${esc(c.docs || '')}</p>
        <button class="btn small ${c.implemented ? 'primary-outline' : 'soft'}" type="button" data-use-conn="${esc(c.id)}">Configure</button>
      </div>`).join('')
    : '<p class="hint pad">No integrations match your filter.</p>';
  $$('[data-use-conn]').forEach(b => b.onclick = () => {
    $('#connService').value = b.dataset.useConn;
    updateConnectorHints();
    $('#connectorFormCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => (b.dataset.useConn === 'custom-webhook' ? $('#connWebhookUrl') : $('#connToken')).focus(), 200);
  });
}

async function loadConnectors() {
  renderConnectorGrid();
  try {
    const d = await api('/api/connectors');
    state.connectors = d.connectors;
    $('#connectorList').innerHTML = d.connectors.length
      ? d.connectors.map(c => `
        <div class="list-row">
          <div class="grow">
            <strong>${esc(c.label || c.service)}</strong>
            <div class="meta-line">${esc(c.service)} · ${esc(c.mode)}${c.meta?.webhookUrl ? ` · ${esc(c.meta.webhookUrl)}` : ''}${c.last_error ? ` · <span style="color:var(--danger)">${esc(c.last_error)}</span>` : ''}</div>
          </div>
          <span class="status-label ${c.status === 'connected' ? 'ok' : c.status === 'error' ? 'err' : 'warn'}">${esc(c.status)}</span>
          ${c.service === 'custom-webhook' ? `<button class="btn small soft" data-trigger-conn="${c.id}" type="button">Send test event</button>` : ''}
          <button class="btn small soft" data-test-conn="${c.id}" type="button">Test</button>
          <button class="btn small danger-soft" data-del-conn="${c.id}" type="button">Disconnect</button>
        </div>`).join('')
      : `<div class="empty-state"><p>No connections yet. Select GitHub, Slack, Discord, Vercel, or Custom Webhook above.</p></div>`;

    $$('[data-test-conn]').forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = 'Testing…';
      try { await api(`/api/connectors/${b.dataset.testConn}/test`, { method: 'POST', body: {} }); toast('Connection verified live', 'ok'); }
      catch (e) { toast(e.message, 'err'); }
      finally { loadConnectors(); }
    });
    $$('[data-trigger-conn]').forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = 'Sending…';
      try {
        const r = await api(`/api/connectors/${b.dataset.triggerConn}/trigger`, { method: 'POST', body: { event: 'app.ping', message: 'Live test event from Multi-AI Platform' } });
        toast(`Webhook delivered (HTTP ${r.result?.status || 200})`, 'ok');
      } catch (e) { toast(e.message, 'err'); }
      finally { b.disabled = false; b.textContent = 'Send test event'; }
    });
    $$('[data-del-conn]').forEach(b => b.onclick = async () => {
      if (!(await uiConfirm('Disconnect service?', 'Its stored credentials will be removed.', 'Disconnect'))) return;
      try { await api(`/api/connectors/${b.dataset.delConn}`, { method: 'DELETE' }); loadConnectors(); toast('Disconnected', 'ok'); }
      catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) { $('#connectorList').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}

$('#connectorForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const service = $('#connService').value;
    await api('/api/connectors', {
      method: 'POST',
      body: {
        service,
        label: $('#connLabel').value.trim(),
        token: $('#connToken').value.trim(),
        webhookUrl: service === 'custom-webhook' ? $('#connWebhookUrl').value.trim() : undefined,
        scopes: $('#connScopes').value.trim(),
        mode: $('#connMode').value
      }
    });
    $('#connToken').value = '';
    $('#connLabel').value = '';
    $('#connWebhookUrl').value = '';
    toast('Connection saved. Click Test to verify live.', 'ok');
    loadConnectors();
  } catch (err) { toast(err.message, 'err'); }
});

// ---------- GitHub ----------
function ghOut(html) { $('#ghOut').innerHTML = html; }
function ghPre(obj) { ghOut(`<pre>${esc(JSON.stringify(obj, null, 2))}</pre>`); }
const ghRepo = () => $('#ghRepo').value;

$('#ghLoadBtn').onclick = async () => {
  try {
    const d = await api('/api/github/repos');
    $('#ghRepo').innerHTML = d.repos.length
      ? d.repos.map(r => `<option value="${esc(r.full_name)}">${esc(r.full_name)}${r.private ? ' (Private)' : ''}</option>`).join('')
      : '<option value="">No repositories accessible</option>';
    toast(`Loaded ${d.repos.length} repositories`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
};

$('#ghTreeBtn').onclick = async () => {
  if (!ghRepo()) return toast('Load repositories first', 'err');
  try {
    const d = await api(`/api/github/tree?repo=${encodeURIComponent(ghRepo())}`);
    ghOut(d.files.slice(0, 200).map(f => `
      <div class="gh-row">
        <span class="mono grow">${esc(f.path)}</span>
        <span class="hint mono">${f.size} B</span>
        <button class="btn small soft" data-gh-file="${esc(f.path)}" type="button">View</button>
        <button class="btn small primary-outline" data-gh-import="${esc(f.path)}" type="button">Import to Studio</button>
      </div>`).join('') || '<p class="pad hint">Empty repository tree.</p>');

    $$('[data-gh-file]').forEach(b => b.onclick = async () => {
      try {
        const f = await api(`/api/github/file?repo=${encodeURIComponent(ghRepo())}&path=${encodeURIComponent(b.dataset.ghFile)}`);
        ghPre({ path: f.file.path, content: f.file.content });
      } catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-gh-import]').forEach(b => b.onclick = async () => {
      try {
        const f = await api(`/api/github/file?repo=${encodeURIComponent(ghRepo())}&path=${encodeURIComponent(b.dataset.ghImport)}`);
        await applyCodeToWorkspace(f.file.path, f.file.content, true);
      } catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) { toast(e.message, 'err'); }
};

$('#ghIssuesBtn').onclick = async () => {
  if (!ghRepo()) return toast('Load repositories first', 'err');
  try {
    const d = await api(`/api/github/issues?repo=${encodeURIComponent(ghRepo())}`);
    ghOut(d.issues.map(i => `
      <div class="gh-row">
        <span class="hint mono">#${i.number}</span>
        <span class="grow">${esc(i.title)}</span>
        <span class="hint">${i.pull_request ? 'PR' : 'Issue'}</span>
        <a class="btn small soft" href="${esc(safeHttpsUrl(i.html_url))}" target="_blank" rel="noopener noreferrer">Open</a>
      </div>`).join('') || '<p class="pad hint">No open issues.</p>');
  } catch (e) { toast(e.message, 'err'); }
};

$('#ghCommitsBtn').onclick = async () => {
  if (!ghRepo()) return toast('Load repositories first', 'err');
  try {
    const d = await api(`/api/github/commits?repo=${encodeURIComponent(ghRepo())}`);
    ghOut(d.commits.map(c => `
      <div class="gh-row">
        <span class="hint mono">${esc(c.sha)}</span>
        <span class="grow">${esc(c.message)}</span>
        <span class="hint">${esc(c.author || '')} · ${fmtDate(c.date)}</span>
      </div>`).join('') || '<p class="pad hint">No commits.</p>');
  } catch (e) { toast(e.message, 'err'); }
};

$('#ghActionsBtn').onclick = async () => {
  if (!ghRepo()) return toast('Load repositories first', 'err');
  try {
    const d = await api(`/api/github/actions?repo=${encodeURIComponent(ghRepo())}`);
    ghOut(d.runs.map(r => `
      <div class="gh-row">
        <span class="grow"><strong>${esc(r.name)}</strong> <span class="hint">${esc(r.head_branch || '')}</span></span>
        <span class="status-label ${r.conclusion === 'success' ? 'ok' : r.conclusion ? 'err' : 'run'}">${esc(r.conclusion || r.status)}</span>
        <a class="btn small soft" href="${esc(safeHttpsUrl(r.html_url))}" target="_blank" rel="noopener noreferrer">Logs</a>
        ${r.conclusion === 'failure' ? `<button class="btn small primary-outline" data-gh-rerun="${r.id}" type="button">Re-run</button>` : ''}
      </div>`).join('') || '<p class="pad hint">No workflow runs.</p>');
    $$('[data-gh-rerun]').forEach(b => b.onclick = async () => {
      try {
        await api('/api/github/actions/rerun', { method: 'POST', body: { repo: ghRepo(), runId: b.dataset.ghRerun } });
        toast('Workflow re-run triggered', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    });
  } catch (e) { toast(e.message, 'err'); }
};

$('#ghPushForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#ghPushError').classList.add('hidden');
  try {
    if (!ghRepo()) return toast('Load and select a repository first', 'err');
    const pid = $('#ghProject').value;
    if (!pid) return toast('Select a workspace project', 'err');
    const filesData = await api(`/api/projects/${pid}/files`);
    const files = filesData.files.map(f => ({ path: f.path, content: f.content }));
    if (!files.length) return toast('Selected project has no files to push', 'err');
    const d = await api('/api/github/push', {
      method: 'POST',
      body: {
        repo: ghRepo(),
        branch: $('#ghBranch').value.trim(),
        fromBranch: $('#ghBase').value.trim() || 'main',
        files,
        prTitle: $('#ghPrTitle').value.trim(),
        prBody: $('#ghPrBody').value.trim(),
        approve: $('#ghApprove').checked
      }
    });
    toast(d.pull_request ? `Pushed ${d.pushed} file(s). PR #${d.pull_request.number} opened.` : `Pushed ${d.pushed} file(s).`, 'ok');
    ghPre(d);
  } catch (err) {
    const b = $('#ghPushError');
    b.textContent = err.message;
    b.classList.remove('hidden');
  }
});

// ---------- Updates ----------
let pendingUpdate = null;
async function loadUpdates() {
  try {
    const d = await api('/api/updates');
    state.releases = d.releases;
    $('#versionBadge').textContent = 'v' + d.current_version;
    const latest = d.latest;
    $('#updateBox').innerHTML = `
      <div class="kv">
        <div><b>Current version</b><span>v${esc(d.current_version)}</span></div>
        <div><b>Latest release</b><span>${latest ? 'v' + esc(latest.version) : '—'}</span></div>
        <div><b>Status</b><span>${d.update_available ? 'Update available' : 'Up to date'}</span></div>
      </div>
      ${latest && d.update_available ? `<div class="ok-box"><strong>Version ${esc(latest.version)} is available.</strong><div class="hint" style="margin-top:4px">${esc(latest.notes || '')}</div></div><div class="row gap"><button class="btn primary small" id="updNowBtn" type="button">Download &amp; Update</button></div>` : ''}
      <h4 style="margin-top:18px">Release history</h4>
      ${d.releases.map(r => `<div class="list-row"><div class="grow"><strong>v${esc(r.version)}</strong>${r.mandatory ? ' · <span class="status-label warn">Mandatory</span>' : ''}<div class="meta-line">${esc(r.notes || '')}</div></div><span class="hint">${fmtDate(r.published_at)}</span></div>`).join('')}`;
    $('#updNowBtn')?.addEventListener('click', () => applyUpdate(latest.version));
    $('#updateBadge').classList.toggle('hidden', !d.update_available);
    if (d.update_available) pendingUpdate = latest;
    const isAdmin = state.user?.role === 'admin';
    $('#adminReleaseCard').style.display = isAdmin ? '' : 'none';
  } catch (e) { $('#updateBox').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
}
$('#checkUpdatesBtn').onclick = async () => {
  try { const d = await api('/api/updates/check', { method: 'POST', body: {} }); toast(d.update_available ? `Update available: v${d.latest.version}` : 'You are on the latest version', 'ok'); loadUpdates(); }
  catch (e) { toast(e.message, 'err'); }
};
async function checkUpdates(silent = false) {
  try {
    const d = await api('/api/updates/check', { method: 'POST', body: {} });
    if (d.update_available && d.latest) {
      pendingUpdate = d.latest;
      $('#updateBadge').classList.remove('hidden');
      if (!silent || !sessionStorage.getItem('mai-update-dismissed')) {
        $('#updateModalBody').textContent = `Version ${d.latest.version} is ready. ${d.latest.notes || ''}`;
        $('#updateModal').classList.remove('hidden');
      }
    }
  } catch {}
}
$('#updateLaterBtn').onclick = () => { $('#updateModal').classList.add('hidden'); sessionStorage.setItem('mai-update-dismissed', '1'); };
$('#updateModal').addEventListener('click', (e) => { if (e.target === $('#updateModal')) $('#updateModal').classList.add('hidden'); });
$('#updateNowBtn').onclick = async () => { if (pendingUpdate) await applyUpdate(pendingUpdate.version); };
async function applyUpdate(version) {
  $('#updateProgressWrap').classList.remove('hidden');
  const bar = $('#updateProgressBar');
  const txt = $('#updateProgressText');
  bar.style.width = '20%'; txt.textContent = 'Verifying release…';
  try {
    const d = await api('/api/updates/apply', { method: 'POST', body: { version } });
    bar.style.width = '100%'; txt.textContent = 'Verified.';
    toast(d.message, 'ok');
    setTimeout(() => { $('#updateModal').classList.add('hidden'); loadUpdates(); }, 1000);
  } catch (e) { txt.textContent = 'Update failed: ' + e.message; toast(e.message, 'err'); }
}
$('#releaseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/releases', { method: 'POST', body: { version: $('#relVersion').value.trim(), notes: $('#relNotes').value.trim(), mandatory: $('#relMandatory').checked } });
    toast('Release published', 'ok');
    loadUpdates();
  } catch (err) { toast(err.message, 'err'); }
});
$('#copyWorkflowBtn')?.addEventListener('click', async () => {
  try {
    const d = await api('/api/release/workflow');
    await navigator.clipboard.writeText(d.content || '');
    toast('Copied .github/workflows/android-release.yml', 'ok');
  } catch (err) { toast(err.message, 'err'); }
});
$('#downloadWorkflowBtn')?.addEventListener('click', () => {
  downloadAuthenticated('/api/release/workflow?download=1', 'android-release.yml');
});

// ---------- Settings & Admin ----------
async function loadSettings() {
  try {
    const d = await api('/api/settings');
    const s = d.settings || {};
    $('#setProvider').value = s.defaultProvider || '';
    $('#setFailover').checked = s.allowFailover !== false;
    $('#setUpdates').checked = s.notifyUpdates !== false;
    setTheme(s.theme || localStorage.getItem('mai-theme') || 'light');
  } catch {}
  if (state.user?.role === 'admin') {
    try {
      const [users, audit] = await Promise.all([api('/api/admin/users'), api('/api/admin/audit?limit=30')]);
      $('#adminBox').innerHTML = `
        <h4>Users (${users.users.length})</h4>
        ${users.users.map(u => `<div class="list-row"><div class="grow"><strong>${esc(u.email)}</strong> <span class="hint">${esc(u.name || '')}</span></div><span class="status-label">${esc(u.role)}</span><span class="hint">${fmtDate(u.created_at)}</span></div>`).join('')}
        <h4 style="margin-top:16px">Recent audit log</h4>
        <pre class="dump">${esc(audit.logs.map(l => `${l.created_at} user#${l.user_id || '—'} ${l.action} ${l.target || ''} ${l.detail || ''}`).join('\n') || 'No audit events yet.')}</pre>`;
    } catch (e) { $('#adminBox').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  }
}
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/settings', {
      method: 'PUT',
      body: {
        settings: {
          defaultProvider: $('#setProvider').value,
          theme: $('#setTheme').value,
          allowFailover: $('#setFailover').checked,
          notifyUpdates: $('#setUpdates').checked
        }
      }
    });
    setTheme($('#setTheme').value);
    toast('Preferences saved', 'ok');
  } catch (err) { toast(err.message, 'err'); }
});

boot();
