// Database layer: Node built-in node:sqlite (WAL), versioned migrations, indexed schema.
// SQLite is the zero-config default; the schema is portable to PostgreSQL for multi-instance scaling.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || path.join(SERVER_DIR, '..', 'data', 'app.db');
if (DB_PATH !== ':memory:') fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA synchronous = NORMAL;');

const MIGRATIONS = [
  `
  CREATE TABLE IF NOT EXISTS roles (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
  CREATE TABLE IF NOT EXISTS permissions (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
  CREATE TABLE IF NOT EXISTS role_permissions (role_id INTEGER NOT NULL REFERENCES roles(id), permission_id INTEGER NOT NULL REFERENCES permissions(id), PRIMARY KEY(role_id, permission_id));
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '', password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' REFERENCES roles(name), created_at TEXT NOT NULL DEFAULT (datetime('now')), last_login_at TEXT);
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL, ip TEXT DEFAULT '', user_agent TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS user_settings (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, settings_json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS provider_accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', enc_key TEXT, base_url TEXT DEFAULT '', default_model TEXT DEFAULT '', priority INTEGER NOT NULL DEFAULT 10, enabled INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'untested', last_error TEXT DEFAULT '', meta_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_pa_user ON provider_accounts(user_id, priority);
  CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT 'New conversation', provider TEXT DEFAULT '', model TEXT DEFAULT '', account_id INTEGER, system_prompt TEXT DEFAULT '', temperature REAL DEFAULT 0.7, max_tokens INTEGER DEFAULT 4096, folder TEXT DEFAULT '', project_id INTEGER, parent_id INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_conv_user ON conversations(user_id, updated_at DESC);
  CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', provider TEXT DEFAULT '', model TEXT DEFAULT '', account_id INTEGER, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, cost_usd REAL NOT NULL DEFAULT 0, error TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, id);
  CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_proj_user ON projects(user_id);
  CREATE TABLE IF NOT EXISTS project_files (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, path TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', language TEXT DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(project_id, path));
  CREATE INDEX IF NOT EXISTS idx_pf_project ON project_files(project_id, path);
  CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id INTEGER, title TEXT NOT NULL, objective TEXT NOT NULL DEFAULT '', instructions TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', assigned_provider TEXT DEFAULT '', assigned_model TEXT DEFAULT '', account_id INTEGER, config_json TEXT NOT NULL DEFAULT '{}', state_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), completed_at TEXT);
  CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, status, created_at DESC);
  CREATE TABLE IF NOT EXISTS task_checkpoints (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, seq INTEGER NOT NULL, reason TEXT DEFAULT '', summary TEXT NOT NULL DEFAULT '', files_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(task_id, seq));
  CREATE TABLE IF NOT EXISTS handoffs (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, from_provider TEXT DEFAULT '', from_model TEXT DEFAULT '', to_provider TEXT DEFAULT '', to_model TEXT DEFAULT '', reason TEXT DEFAULT '', summary TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS agent_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, agent_role TEXT NOT NULL DEFAULT 'coding', provider TEXT DEFAULT '', model TEXT DEFAULT '', account_id INTEGER, status TEXT NOT NULL DEFAULT 'running', detail TEXT DEFAULT '', started_at TEXT NOT NULL DEFAULT (datetime('now')), ended_at TEXT);
  CREATE INDEX IF NOT EXISTS idx_runs_task ON agent_runs(task_id, id);
  CREATE TABLE IF NOT EXISTS usage_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT DEFAULT '', model TEXT DEFAULT '', account_id INTEGER, task_id INTEGER, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, cost_usd REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_events(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS connectors (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, service TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', enc_credentials TEXT, scopes TEXT DEFAULT '', mode TEXT NOT NULL DEFAULT 'read-write', enabled INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'untested', last_error TEXT DEFAULT '', meta_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_conn_user ON connectors(user_id, service);
  CREATE TABLE IF NOT EXISTS releases (id INTEGER PRIMARY KEY AUTOINCREMENT, version TEXT UNIQUE NOT NULL, notes TEXT DEFAULT '', mandatory INTEGER NOT NULL DEFAULT 0, checksum TEXT DEFAULT '', published_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS update_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, from_version TEXT DEFAULT '', to_version TEXT DEFAULT '', status TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, action TEXT NOT NULL, target TEXT DEFAULT '', detail TEXT DEFAULT '', ip TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id, created_at DESC);
  `,
  `
  CREATE TABLE IF NOT EXISTS api_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, label TEXT NOT NULL DEFAULT '', token_prefix TEXT NOT NULL DEFAULT '', token_hash TEXT UNIQUE NOT NULL, last_used_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
  CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, created_at DESC);
  ALTER TABLE conversations ADD COLUMN mode TEXT NOT NULL DEFAULT 'chat';
  `
];

function migrate() {
  let v = 0;
  try { v = Number(db.prepare('PRAGMA user_version').get()?.user_version || 0); } catch { v = 0; }
  MIGRATIONS.forEach((sql, i) => {
    if (v <= i) {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${i + 1};`);
    }
  });
}
migrate();

function runTx(fn) {
  db.exec('BEGIN');
  try {
    const res = fn();
    db.exec('COMMIT');
    return res;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

function normParams(params) {
  return params.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
}

// Seed RBAC + initial release (idempotent).
runTx(() => {
  const insRole = db.prepare('INSERT OR IGNORE INTO roles(name) VALUES (?)');
  ['admin', 'user', 'viewer'].forEach(r => insRole.run(r));
  const perms = ['chat', 'tasks:run', 'providers:manage', 'connectors:manage', 'workspace:run', 'admin:users', 'admin:releases', 'audit:read'];
  const insPerm = db.prepare('INSERT OR IGNORE INTO permissions(name) VALUES (?)');
  perms.forEach(p => insPerm.run(p));
  const roleId = db.prepare('SELECT id FROM roles WHERE name=?').get('admin').id;
  const grant = db.prepare('INSERT OR IGNORE INTO role_permissions(role_id, permission_id) VALUES (?,?)');
  perms.forEach(p => {
    const pid = db.prepare('SELECT id FROM permissions WHERE name=?').get(p).id;
    grant.run(roleId, pid);
  });
  const hasRelease = db.prepare('SELECT COUNT(*) AS c FROM releases').get().c;
  if (!hasRelease) {
    db.prepare('INSERT INTO releases(version, notes, mandatory, checksum) VALUES (?,?,0,?)')
      .run('1.0.0', 'Initial production release: multi-provider AI platform with automatic cross-provider task handoff, coding workspace, GitHub connector, integrations marketplace, usage tracking and update center.', 'seed-v1.0.0');
  }
});

export const q = {
  all: (sql, ...p) => db.prepare(sql).all(...normParams(p)),
  get: (sql, ...p) => db.prepare(sql).get(...normParams(p)),
  run: (sql, ...p) => db.prepare(sql).run(...normParams(p))
};
export const tx = (fn) => runTx(fn);
export default db;
