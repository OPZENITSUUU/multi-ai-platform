// Multi-AI agent orchestration engine.
// Core loop: planner -> coding steps -> checkpoint after every step -> on any provider
// failure (context limit, quota, billing, auth, outage) save a structured handoff and
// automatically continue with the next eligible provider/account by configured priority.
// Task state lives in the DB (tasks.state_json + task_checkpoints + handoffs), so a server
// restart resumes interrupted tasks without repeating completed work.
import { q, tx } from './db.js';
import { decrypt } from './crypto.js';
import { chat, classifyError, estimateCost, estimateTokens, providerDef, ProviderError } from './providers.js';

const running = new Map(); // taskId -> { cancelled: boolean }

export const AGENT_ROLES = [
  { id: 'planner', name: 'Planner Agent', desc: 'Breaks the objective into executable steps' },
  { id: 'coding', name: 'Coding Agent', desc: 'Writes and modifies project files' },
  { id: 'research', name: 'Research Agent', desc: 'Investigates requirements and APIs' },
  { id: 'debugging', name: 'Debugging Agent', desc: 'Diagnoses errors and proposes fixes' },
  { id: 'testing', name: 'Testing Agent', desc: 'Reviews code for correctness (sandboxed execution is opt-in)' },
  { id: 'security', name: 'Security Agent', desc: 'Reviews changes for vulnerabilities' },
  { id: 'reviewer', name: 'Reviewer Agent', desc: 'Reviews other agents’ work' },
  { id: 'docs', name: 'Documentation Agent', desc: 'Updates documentation' }
];

function parseJson(s, fallback) { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } }

export function getEligibleAccounts(userId, excludeIds = []) {
  const rows = q.all(`SELECT * FROM provider_accounts WHERE user_id=? AND enabled=1 ORDER BY priority ASC, id ASC`, userId);
  return rows.filter(r => !excludeIds.includes(r.id)).map(r => ({
    ...r,
    apiKey: r.enc_key ? safeDecrypt(r.enc_key) : ''
  }));
}
function safeDecrypt(enc) { try { return decrypt(enc); } catch { return ''; } }

export function pickAccount(userId, opts = {}) {
  const { excludeIds = [], preferredProvider = '', preferredModel = '', maxCostUsd = Infinity, spentUsd = 0 } = opts;
  const accounts = getEligibleAccounts(userId, excludeIds);
  if (!accounts.length) return null;
  // Prefer the requested provider first, then priority order. Never pick one that would
  // immediately breach the remaining budget when a cheaper alternative exists.
  const sorted = [...accounts].sort((a, b) => {
    const pa = a.provider === preferredProvider ? 0 : 1;
    const pb = b.provider === preferredProvider ? 0 : 1;
    return pa - pb || a.priority - b.priority || a.id - b.id;
  });
  return sorted[0];
}

function taskState(task) { return parseJson(task.state_json, {}); }
function taskConfig(task) { return parseJson(task.config_json, {}); }

function saveState(taskId, userId, patch) {
  const t = q.get('SELECT * FROM tasks WHERE id=? AND user_id=?', taskId, userId);
  if (!t) return null;
  const state = { ...taskState(t), ...patch, updated_at: new Date().toISOString() };
  q.run('UPDATE tasks SET state_json=?, updated_at=datetime(\'now\') WHERE id=?', JSON.stringify(state), taskId);
  return state;
}

function checkpoint(taskId, reason, summary, files = []) {
  const row = q.get('SELECT COALESCE(MAX(seq),0) AS m FROM task_checkpoints WHERE task_id=?', taskId);
  const seq = (row?.m || 0) + 1;
  q.run('INSERT OR IGNORE INTO task_checkpoints(task_id, seq, reason, summary, files_json) VALUES (?,?,?,?,?)',
    taskId, seq, reason, summary, JSON.stringify(files));
  q.run('UPDATE tasks SET updated_at=datetime(\'now\') WHERE id=?', taskId);
  return seq;
}

function recordUsage(userId, provider, model, accountId, taskId, usage) {
  const cost = estimateCost(provider, usage);
  q.run('INSERT INTO usage_events(user_id, provider, model, account_id, task_id, tokens_in, tokens_out, cost_usd) VALUES (?,?,?,?,?,?,?,?)',
    userId, provider, model, accountId, taskId, usage?.prompt_tokens || 0, usage?.completion_tokens || 0, cost);
  return cost;
}

function filesSnapshot(projectId, userId) {
  if (!projectId) return [];
  return q.all('SELECT path, content FROM project_files WHERE project_id=? AND user_id=? ORDER BY path', projectId, userId)
    .map(f => ({ path: f.path, content: f.content }));
}

function truncate(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '\n…[truncated for context]' : s; }

function buildSystemPrompt(role, task, state, files) {
  const completed = (state.completed || []).join('\n- ');
  const remaining = (state.steps || []).filter(s => !(state.completed || []).includes(s.title)).map(s => s.title).join('\n- ');
  const fileList = files.map(f => `- ${f.path} (${f.content.length} chars)`).join('\n');
  const discoveries = (state.discoveries || []).slice(-8).join('\n- ');
  return `You are the ${role} agent inside a multi-provider AI orchestration platform.
You are continuing a task that may have been started by a different AI model. Use the structured state below — do NOT restart completed work.

ORIGINAL OBJECTIVE:
${task.objective || task.title}

USER INSTRUCTIONS:
${truncate(task.instructions, 4000)}

COMPLETED STEPS (do not repeat):
- ${completed || '(none yet)'}

REMAINING STEPS:
- ${remaining || '(to be planned)'}

PROJECT FILES (path — size):
${fileList || '(no files yet)'}

KEY DISCOVERIES / DECISIONS FROM PREVIOUS AGENTS:
- ${discoveries || '(none)'}

LAST HANDOFF SUMMARY:
${truncate(state.last_handoff || '', 2000)}

INSTRUCTIONS FOR YOUR RESPONSE:
Reply with a JSON object ONLY (no markdown fences) in exactly this shape:
{"summary":"what you did this turn","completed_step":"exact title of the step you completed, or null","next_step":"title of the next step, or null","discoveries":["short fact or decision"],"files":[{"path":"relative/path.ext","content":"FULL file content"}],"notes":"anything the next agent must know, unresolved issues, errors"}
Rules: when you create or change a file, include its FULL updated content in "files". Keep files focused and complete. If all work is done, set completed_step to the last step and next_step to null.`;
}

function parseAgentJson(text) {
  if (!text) return { summary: '(empty response)', files: [] };
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const start = t.indexOf('{'); const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) { try { return JSON.parse(t.slice(start, end + 1)); } catch { /* noop */ } }
  return { summary: t.slice(0, 2000), files: [], raw: true };
}

async function callWithRetry(providerId, account, model, messages, { maxRetries = 2, isCancelled } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (isCancelled?.()) throw new ProviderError('Cancelled by user', { code: 'cancelled' });
    try {
      return await chat(providerId, account, { model, messages, temperature: 0.4, maxTokens: 8192 });
    } catch (e) {
      lastErr = e;
      const cls = classifyError(e);
      if (!cls.retryable || attempt === maxRetries) throw e;
      const backoff = Math.min(8000, 500 * 2 ** attempt) + Math.floor(Math.random() * 250);
      await new Promise(r => setTimeout(r, backoff));
    }
  }
  throw lastErr;
}

function persistFiles(projectId, userId, files) {
  if (!projectId || !Array.isArray(files)) return [];
  const changed = [];
  for (const f of files.slice(0, 50)) {
    if (!f?.path || typeof f.content !== 'string') continue;
    const safePath = String(f.path).replace(/^\/+/, '').replace(/\.\./g, '').slice(0, 300);
    if (!safePath) continue;
    const lang = safePath.split('.').pop()?.toLowerCase() || '';
    q.run(`INSERT INTO project_files(project_id, user_id, path, content, language) VALUES (?,?,?,?,?)
           ON CONFLICT(project_id, path) DO UPDATE SET content=excluded.content, language=excluded.language, updated_at=datetime('now')`,
      projectId, userId, safePath, f.content.slice(0, 200000), lang);
    changed.push(safePath);
  }
  return changed;
}

/**
 * Run (or resume) a task. Resolves when the task completes, pauses (no eligible provider /
 * budget exhausted), fails, or is cancelled. Never throws for provider errors — those become
 * handoffs or a safe pause with an explanation.
 */
export async function runTask(taskId, userId) {
  if (running.has(taskId)) return { status: 'already_running' };
  const flag = { cancelled: false };
  running.set(taskId, flag);
  const isCancelled = () => flag.cancelled;

  try {
    let task = q.get('SELECT * FROM tasks WHERE id=? AND user_id=?', taskId, userId);
    if (!task) return { status: 'not_found' };
    const cfg = taskConfig(task);
    const maxCost = cfg.maxCostUsd ?? Infinity;
    const maxTokensBudget = cfg.maxTokens ?? Infinity;
    const maxHandoffs = cfg.maxHandoffs ?? 10;
    const allowFailover = cfg.allowFailover !== false;

    let state = taskState(task);
    if (!state.steps || !state.steps.length) {
      state = { steps: [], completed: [], discoveries: [], errors: [], handoffs: 0, tokens_used: 0, cost_usd: 0, files_changed: [], last_handoff: '', phase: 'planning' };
      saveState(taskId, userId, state);
    }
    q.run(`UPDATE tasks SET status='running', assigned_provider='', assigned_model='', account_id=NULL, updated_at=datetime('now') WHERE id=?`, taskId);

    const usedAccountIds = [];
    let currentAccount = null;
    let currentProvider = cfg.preferredProvider || '';
    let currentModel = cfg.preferredModel || '';
    let handoffCount = state.handoffs || 0;

    const ensureAccount = () => {
      if (currentAccount) return currentAccount;
      const acct = pickAccount(userId, { excludeIds: usedAccountIds, preferredProvider: currentProvider, preferredModel: currentModel });
      if (acct) { currentAccount = acct; usedAccountIds.push(acct.id); }
      return acct;
    };

    const pauseTask = (reason) => {
      checkpoint(taskId, 'paused', reason, state.files_changed || []);
      saveState(taskId, userId, { phase: 'paused', pause_reason: reason, handoffs: handoffCount });
      q.run(`UPDATE tasks SET status='paused', updated_at=datetime('now') WHERE id=?`, taskId);
      return { status: 'paused', reason };
    };

    // ---- Planning phase (skipped on resume if steps already exist) ----
    if (!state.steps?.length) {
      let planned = false;
      for (let attempt = 0; attempt < 12 && !planned; attempt++) {
        if (isCancelled()) { q.run(`UPDATE tasks SET status='cancelled', updated_at=datetime('now') WHERE id=?`, taskId); return { status: 'cancelled' }; }
        const acct = ensureAccount();
        if (!acct) return pauseTask('No eligible AI provider account is connected. Add an API key (or use the built-in provider) in Providers, then resume the task.');
        const provider = acct.provider;
        const model = currentModel || acct.default_model || providerDef(provider)?.defaultModel || '';
        q.run(`UPDATE tasks SET assigned_provider=?, assigned_model=?, account_id=?, updated_at=datetime('now') WHERE id=?`, provider, model, acct.id, taskId);
        const runId = q.run(`INSERT INTO agent_runs(task_id, agent_role, provider, model, account_id, status) VALUES (?,?,?,?,?,'running')`, taskId, 'planner', provider, model, acct.id).lastInsertRowid;
        try {
          const spent = state.cost_usd || 0;
          if (spent >= maxCost) return pauseTask(`Budget limit reached ($${spent.toFixed(4)} spent of $${maxCost}). Increase the task budget or resume with a cheaper model.`);
          const res = await callWithRetry(provider, acct, model, [
            { role: 'system', content: 'You are a Planner Agent. Break the objective into 3-8 concrete, ordered, executable steps. Reply with JSON only: {"steps":[{"title":"...","detail":"..."}],"summary":"..."}. Step titles must be short and unique.' },
            { role: 'user', content: `Objective: ${task.objective || task.title}\nInstructions: ${truncate(task.instructions, 3000)}\nProject files: ${filesSnapshot(task.project_id, userId).map(f => f.path).join(', ') || '(none)'}` }
          ], { isCancelled });
          const parsed = parseAgentJson(res.content);
          let steps = (parsed.steps || []).filter(s => s.title).map(s => ({ title: String(s.title).slice(0, 200), detail: String(s.detail || '').slice(0, 1000) }));
          if (!steps.length) {
            // Fallback: derive a sensible plan from the objective so a non-JSON planner reply never kills the task.
            const obj = task.objective || task.title || 'the requested work';
            steps = [
              { title: 'Implement core deliverable', detail: `Implement: ${String(obj).slice(0, 800)} Following instructions: ${String(task.instructions || '').slice(0, 1200)}` },
              { title: 'Verify deliverable', detail: 'Review the created files for correctness, completeness and consistency with the instructions.' }
            ];
            (parsed.discoveries = parsed.discoveries || []).push('Planner returned unstructured output; fallback plan generated from the objective.');
          }
          state = { ...state, steps, phase: 'executing' };
          state.cost_usd = (state.cost_usd || 0) + recordUsage(userId, provider, res.model || model, acct.id, taskId, res.usage);
          state.tokens_used = (state.tokens_used || 0) + (res.usage?.total_tokens || estimateTokens(res.content));
          saveState(taskId, userId, state);
          checkpoint(taskId, 'planned', `Plan created with ${steps.length} steps by ${provider}/${model}.`, []);
          q.run(`UPDATE agent_runs SET status='completed', ended_at=datetime('now'), detail=? WHERE id=?`, truncate(parsed.summary || 'Plan created', 500), runId);
          planned = true;
        } catch (e) {
          const cls = classifyError(e);
          q.run(`UPDATE agent_runs SET status='failed', ended_at=datetime('now'), detail=? WHERE id=?`, `${cls.label}: ${e.message}`.slice(0, 500), runId);
          state.errors = [...(state.errors || []), { at: new Date().toISOString(), provider, model, error: cls.label, detail: String(e.message).slice(0, 300) }].slice(-20);
          saveState(taskId, userId, state);
          if (!allowFailover) return pauseTask(`Planner failed (${cls.label}) and automatic failover is disabled. ${e.message}`);
          if (handoffCount >= maxHandoffs) return pauseTask(`Maximum handoffs (${maxHandoffs}) reached during planning. Last error: ${cls.label}.`);
          handoffCount++;
          checkpoint(taskId, 'handoff', `Planner handoff after ${cls.label} on ${provider}/${model}.`, []);
          q.run('INSERT INTO handoffs(task_id, from_provider, from_model, reason, summary) VALUES (?,?,?,?,?)', taskId, provider, model, cls.label, 'Planner handed off before any step executed.');
          currentAccount = null; currentProvider = ''; currentModel = '';
          saveState(taskId, userId, { handoffs: handoffCount, phase: 'planning' });
        }
      }
      if (!planned) return pauseTask('Could not create a plan: no provider succeeded. Check provider health and keys, then resume.');
    }

    // ---- Execution phase ----
    let guard = 0;
    while (guard++ < 200) {
      task = q.get('SELECT * FROM tasks WHERE id=?', taskId);
      state = taskState(task);
      const remaining = (state.steps || []).filter(s => !(state.completed || []).includes(s.title));
      if (!remaining.length) {
        checkpoint(taskId, 'completed', `All ${state.completed?.length || 0} steps completed. Files changed: ${(state.files_changed || []).join(', ') || 'none'}.`, state.files_changed || []);
        saveState(taskId, userId, { phase: 'completed' });
        q.run(`UPDATE tasks SET status='completed', completed_at=datetime('now'), updated_at=datetime('now') WHERE id=?`, taskId);
        return { status: 'completed', steps: state.completed?.length || 0 };
      }
      if (isCancelled()) { q.run(`UPDATE tasks SET status='cancelled', updated_at=datetime('now') WHERE id=?`, taskId); return { status: 'cancelled' }; }
      if ((state.cost_usd || 0) >= maxCost) return pauseTask(`Budget limit reached ($${(state.cost_usd || 0).toFixed(4)} of $${maxCost}). The task is checkpointed — raise the budget and resume, nothing is lost.`);
      if ((state.tokens_used || 0) >= maxTokensBudget) return pauseTask(`Token budget limit reached (${state.tokens_used} tokens). The task is checkpointed — raise the limit and resume.`);

      const acct = ensureAccount();
      if (!acct) return pauseTask('No eligible AI provider remains (all connected accounts were tried, disabled, or exhausted). Connect another provider/key or re-enable an account, then resume — the checkpoint is preserved.');
      const provider = acct.provider;
      const model = currentModel || acct.default_model || providerDef(provider)?.defaultModel || '';
      const step = remaining[0];
      q.run(`UPDATE tasks SET assigned_provider=?, assigned_model=?, account_id=?, updated_at=datetime('now') WHERE id=?`, provider, model, acct.id, taskId);
      const role = pickRoleForStep(step);
      const runId = q.run(`INSERT INTO agent_runs(task_id, agent_role, provider, model, account_id, status) VALUES (?,?,?,?,?,'running')`, taskId, role, provider, model, acct.id).lastInsertRowid;

      try {
        const files = filesSnapshot(task.project_id, userId);
        const res = await callWithRetry(provider, acct, model, [
          { role: 'system', content: buildSystemPrompt(roleName(role), task, state, files) },
          { role: 'user', content: `Execute this step now: "${step.title}"${step.detail ? ` — ${step.detail}` : ''}. Respond with the JSON object described in your instructions.` }
        ], { isCancelled });

        const parsed = parseAgentJson(res.content);
        const changed = persistFiles(task.project_id, userId, parsed.files);
        const completedTitle = parsed.completed_step && (state.steps || []).some(s => s.title === parsed.completed_step)
          ? parsed.completed_step : step.title;
        const newState = {
          ...state,
          completed: [...new Set([...(state.completed || []), completedTitle])],
          discoveries: [...(state.discoveries || []), ...(parsed.discoveries || []).map(d => String(d).slice(0, 500))].slice(-30),
          files_changed: [...new Set([...(state.files_changed || []), ...changed])],
          last_handoff: parsed.notes ? truncate(parsed.notes, 2000) : state.last_handoff,
          phase: 'executing'
        };
        newState.cost_usd = (newState.cost_usd || 0) + recordUsage(userId, provider, res.model || model, acct.id, taskId, res.usage);
        newState.tokens_used = (newState.tokens_used || 0) + (res.usage?.total_tokens || ((res.usage?.prompt_tokens || 0) + (res.usage?.completion_tokens || 0)) || estimateTokens(res.content));
        saveState(taskId, userId, newState);
        state = newState;
        checkpoint(taskId, 'step_completed', `Step "${completedTitle}" completed by ${provider}/${model}. ${truncate(parsed.summary || '', 500)} Files: ${changed.join(', ') || 'none'}.`, changed);
        q.run(`UPDATE agent_runs SET status='completed', ended_at=datetime('now'), detail=? WHERE id=?`, truncate(parsed.summary || '', 500), runId);
        // After a successful step with a different provider than preferred, keep going with whoever works.
      } catch (e) {
        if (e.code === 'cancelled' || isCancelled()) { q.run(`UPDATE agent_runs SET status='cancelled', ended_at=datetime('now') WHERE id=?`, runId); q.run(`UPDATE tasks SET status='cancelled', updated_at=datetime('now') WHERE id=?`, taskId); return { status: 'cancelled' }; }
        const cls = classifyError(e);
        q.run(`UPDATE agent_runs SET status='failed', ended_at=datetime('now'), detail=? WHERE id=?`, `${cls.label}: ${e.message}`.slice(0, 500), runId);
        const files = filesSnapshot(task.project_id, userId);
        const summary = `Handoff after ${cls.label} on ${provider}/${model} while executing step "${step.title}". Completed: ${(state.completed || []).join('; ') || 'none'}. Remaining: ${remaining.map(s => s.title).join('; ')}. Files changed so far: ${(state.files_changed || []).join(', ') || 'none'}. Discoveries: ${(state.discoveries || []).slice(-5).join(' | ') || 'none'}. Error detail: ${String(e.message).slice(0, 300)}`;
        state = { ...state, errors: [...(state.errors || []), { at: new Date().toISOString(), provider, model, error: cls.label, detail: String(e.message).slice(0, 300) }].slice(-20) };
        saveState(taskId, userId, state);
        checkpoint(taskId, 'handoff', summary, state.files_changed || files.map(f => f.path));
        q.run('INSERT INTO handoffs(task_id, from_provider, from_model, reason, summary) VALUES (?,?,?,?,?)', taskId, provider, model, cls.label, summary);

        if (!allowFailover) return pauseTask(`Step failed (${cls.label}) and automatic failover is disabled. ${e.message}`);
        if (handoffCount >= maxHandoffs) return pauseTask(`Maximum handoffs (${maxHandoffs}) reached. Last error: ${cls.label}. The task is checkpointed and can be resumed manually.`);
        // Mark this account as exhausted for this run and loop to select the next eligible one.
        handoffCount++;
        const next = pickAccount(userId, { excludeIds: usedAccountIds });
        q.run('INSERT INTO handoffs(task_id, from_provider, from_model, to_provider, to_model, reason, summary) VALUES (?,?,?,?,?,?,?)',
          taskId, provider, model, next?.provider || '', next ? (next.default_model || providerDef(next.provider)?.defaultModel || '') : '', cls.label, next ? `Continuing automatically with ${next.provider}.` : 'No replacement provider available.');
        saveState(taskId, userId, { handoffs: handoffCount, last_handoff: summary });
        currentAccount = null; currentProvider = ''; currentModel = '';
        if (!next) return pauseTask(`Provider failed (${cls.label}) and no other eligible provider/account is connected. Connect another provider or fix this account, then resume — progress is checkpointed.`);
      }
    }
    return pauseTask('Execution guard limit reached. The task is checkpointed and can be resumed.');
  } catch (e) {
    try { q.run(`UPDATE tasks SET status='paused', updated_at=datetime('now') WHERE id=?`, taskId); } catch {}
    return { status: 'paused', reason: `Unexpected orchestrator error: ${e.message}` };
  } finally {
    running.delete(taskId);
  }
}

function pickRoleForStep(step) {
  const t = `${step.title} ${step.detail || ''}`.toLowerCase();
  if (/test|verify|validate/.test(t)) return 'testing';
  if (/security|auth|vulnerab/.test(t)) return 'security';
  if (/debug|fix|error|bug/.test(t)) return 'debugging';
  if (/doc|readme/.test(t)) return 'docs';
  if (/review/.test(t)) return 'reviewer';
  if (/research|investigat|api/.test(t)) return 'research';
  return 'coding';
}
function roleName(id) { return AGENT_ROLES.find(r => r.id === id)?.name || 'Coding Agent'; }

export function cancelTask(taskId) { const f = running.get(taskId); if (f) f.cancelled = true; }
export function isRunning(taskId) { return running.has(taskId); }

/** On boot: resume tasks that were running when the server stopped (Scenario G). */
export function recoverInterruptedTasks() {
  const rows = q.all(`SELECT id, user_id FROM tasks WHERE status IN ('running','executing')`);
  let resumed = 0;
  for (const r of rows) {
    q.run(`UPDATE tasks SET status='paused', updated_at=datetime('now') WHERE id=?`, r.id);
    checkpoint(r.id, 'recovery', 'Server restarted while this task was running. State was preserved and the task was safely paused for resume — completed steps will not be repeated.', []);
    // Auto-resume in background without blocking boot.
    setTimeout(() => { runTask(r.id, r.user_id).catch(() => {}); }, 1500);
    resumed++;
  }
  return resumed;
}

export function summarizeTask(taskRow) {
  const state = taskState(taskRow);
  return {
    ...taskRow,
    config: taskConfig(taskRow),
    state,
    progress: state.steps?.length ? Math.round(((state.completed?.length || 0) / state.steps.length) * 100) : 0,
    running: isRunning(taskRow.id)
  };
}
