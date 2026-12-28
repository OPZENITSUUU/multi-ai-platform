// Provider adapter architecture.
// Each adapter implements: listModels(apiKey, baseUrl), chat({apiKey, baseUrl, model, messages, ...}) -> {content, usage}
// Adding a provider = adding one entry here. No other code changes needed for OpenAI-compatible endpoints.
// Non-compatible providers (Anthropic, Google, Cohere) get dedicated adapters.
// The built-in Manus LLM proxy is exposed as provider "builtin" so the platform works with zero config.

export const PROVIDER_DEFS = [
  { id: 'builtin', name: 'Manus Built-in AI', type: 'openai-compatible', builtin: true, keyless: true, docs: 'Pre-configured by the platform. Works immediately — no key needed.', defaultModel: 'gpt-6-luna' },
  { id: 'openai', name: 'OpenAI', type: 'openai-compatible', baseUrl: 'https://api.openai.com/v1', docs: 'https://platform.openai.com/api-keys', defaultModel: 'gpt-4o-mini' },
  { id: 'anthropic', name: 'Anthropic Claude', type: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', docs: 'https://console.anthropic.com/settings/keys', defaultModel: 'claude-3-5-sonnet-latest' },
  { id: 'google', name: 'Google Gemini', type: 'google', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', docs: 'https://aistudio.google.com/apikey', defaultModel: 'gemini-2.0-flash' },
  { id: 'deepseek', name: 'DeepSeek', type: 'openai-compatible', baseUrl: 'https://api.deepseek.com/v1', docs: 'https://platform.deepseek.com/api_keys', defaultModel: 'deepseek-chat' },
  { id: 'groq', name: 'Groq', type: 'openai-compatible', baseUrl: 'https://api.groq.com/openai/v1', docs: 'https://console.groq.com/keys', defaultModel: 'llama-3.3-70b-versatile' },
  { id: 'mistral', name: 'Mistral AI', type: 'openai-compatible', baseUrl: 'https://api.mistral.ai/v1', docs: 'https://console.mistral.ai/api-keys', defaultModel: 'mistral-large-latest' },
  { id: 'xai', name: 'xAI Grok', type: 'openai-compatible', baseUrl: 'https://api.x.ai/v1', docs: 'https://console.x.ai/', defaultModel: 'grok-2-latest' },
  { id: 'openrouter', name: 'OpenRouter', type: 'openai-compatible', baseUrl: 'https://openrouter.ai/api/v1', docs: 'https://openrouter.ai/keys', defaultModel: 'openai/gpt-4o-mini' },
  { id: 'together', name: 'Together AI', type: 'openai-compatible', baseUrl: 'https://api.together.xyz/v1', docs: 'https://api.together.ai/settings/api-keys', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
  { id: 'fireworks', name: 'Fireworks AI', type: 'openai-compatible', baseUrl: 'https://api.fireworks.ai/inference/v1', docs: 'https://fireworks.ai/api-keys', defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct' },
  { id: 'cohere', name: 'Cohere', type: 'cohere', baseUrl: 'https://api.cohere.com/v2', docs: 'https://dashboard.cohere.com/api-keys', defaultModel: 'command-r-plus' },
  { id: 'ollama', name: 'Ollama (local)', type: 'openai-compatible', baseUrl: 'http://localhost:11434/v1', docs: 'Run `ollama serve` locally. Key optional.', defaultModel: 'llama3.1' },
  { id: 'custom', name: 'Custom OpenAI-compatible endpoint', type: 'openai-compatible', baseUrl: '', docs: 'Any endpoint implementing POST /chat/completions and GET /models.', defaultModel: '' }
];

export const providerDef = (id) => PROVIDER_DEFS.find(p => p.id === id) || null;

export class ProviderError extends Error {
  constructor(message, { status = 0, code = 'provider_error', retryable = false } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

// Classify errors so the orchestrator knows whether to fail over, retry, or stop.
export function classifyError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = err?.status || 0;
  if (status === 429 || /rate limit|too many requests|quota|resource_exhausted/.test(msg)) return { code: 'rate_limit', retryable: false, failover: true, label: 'Rate limit / quota exhausted' };
  if (status === 402 || /insufficient|billing|payment required|credits/.test(msg)) return { code: 'billing', retryable: false, failover: true, label: 'Billing / insufficient credits' };
  if (status === 401 || status === 403 || /invalid api key|incorrect api key|unauthorized|authentication/.test(msg)) return { code: 'auth', retryable: false, failover: true, label: 'Authentication failed (invalid key)' };
  if (status === 404 || /model not found|does not exist|not found/.test(msg)) return { code: 'model_not_found', retryable: false, failover: true, label: 'Model not found' };
  if (/context.*(length|window|limit|exceeded)|maximum context|too many tokens|input.*too long|max.*tokens/.test(msg) || status === 400 && /token/.test(msg)) return { code: 'context_limit', retryable: false, failover: true, label: 'Context window limit reached' };
  if (status >= 500 || /timeout|timed out|econnreset|fetch failed|network|socket/.test(msg)) return { code: 'transient', retryable: true, failover: true, label: 'Transient provider error / outage' };
  return { code: err?.code || 'provider_error', retryable: !!err?.retryable, failover: true, label: String(err?.message || 'Provider error').slice(0, 160) };
}

async function fetchJson(url, options, timeoutMs = 120000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* keep text */ }
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || text?.slice(0, 300) || `HTTP ${res.status}`;
      throw new ProviderError(msg, { status: res.status, retryable: res.status >= 500 || res.status === 429 });
    }
    return json;
  } catch (e) {
    if (e.name === 'AbortError') throw new ProviderError('Request timed out', { status: 0, retryable: true });
    throw e;
  } finally { clearTimeout(t); }
}

function builtinBase() { return (process.env.OPENAI_API_BASE || 'https://api.manus.im/api/llm-proxy/v1').replace(/\/$/, ''); }
function builtinKey() { return process.env.OPENAI_API_KEY || ''; }

function resolveBase(def, account) {
  if (def.id === 'builtin') return builtinBase();
  return (account?.base_url || def.baseUrl || '').replace(/\/$/, '');
}
function resolveKey(def, account) {
  if (def.id === 'builtin') return builtinKey();
  return account?.apiKey || account?.enc_key || '';
}

export async function listModels(providerId, account) {
  const def = providerDef(providerId);
  if (!def) throw new ProviderError(`Unknown provider: ${providerId}`, { status: 400 });
  const base = resolveBase(def, account);
  const key = resolveKey(def, account);
  if (!base) throw new ProviderError('No base URL configured for this provider', { status: 400 });

  if (def.type === 'anthropic') {
    const j = await fetchJson(`${base}/models`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
    return (j.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
  }
  if (def.type === 'google') {
    const j = await fetchJson(`${base}/models?key=${encodeURIComponent(key)}`, {});
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }));
  }
  if (def.type === 'cohere') {
    const j = await fetchJson(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
    const list = j.models || j || [];
    return (Array.isArray(list) ? list : []).map(m => ({ id: m.name, name: m.name }));
  }
  // OpenAI-compatible (also Ollama exposes /models)
  const j = await fetchJson(`${base}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  return (j.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
}

export async function testConnection(providerId, account) {
  const models = await listModels(providerId, account);
  return { ok: true, modelCount: models.length, sample: models.slice(0, 5).map(m => m.id) };
}

export async function chat(providerId, account, { model, messages, temperature = 0.7, maxTokens = 4096, timeoutMs = 120000 }) {
  const def = providerDef(providerId);
  if (!def) throw new ProviderError(`Unknown provider: ${providerId}`, { status: 400 });
  const base = resolveBase(def, account);
  const key = resolveKey(def, account);
  const mdl = model || def.defaultModel;
  if (!mdl) throw new ProviderError('No model specified', { status: 400 });

  if (def.type === 'anthropic') {
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) }));
    const j = await fetchJson(`${base}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: mdl, max_tokens: maxTokens, temperature, ...(system ? { system } : {}), messages: msgs.length ? msgs : [{ role: 'user', content: 'Hello' }] })
    }, timeoutMs);
    const content = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return { content, model: j.model || mdl, usage: { prompt_tokens: j.usage?.input_tokens || 0, completion_tokens: j.usage?.output_tokens || 0 } };
  }

  if (def.type === 'google') {
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content) }] }));
    const j = await fetchJson(`${base}/models/${mdl}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: contents.length ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }], ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), generationConfig: { temperature, maxOutputTokens: maxTokens } })
    }, timeoutMs);
    const content = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    return { content, model: mdl, usage: { prompt_tokens: j.usageMetadata?.promptTokenCount || 0, completion_tokens: j.usageMetadata?.candidatesTokenCount || 0 } };
  }

  if (def.type === 'cohere') {
    const j = await fetchJson(`${base}/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: mdl, messages, temperature, max_tokens: maxTokens })
    }, timeoutMs);
    const content = j.message?.content?.map(b => b.text || '').join('') || j.text || '';
    return { content, model: j.id || mdl, usage: { prompt_tokens: j.usage?.billed_units?.input_tokens || 0, completion_tokens: j.usage?.billed_units?.output_tokens || 0 } };
  }

  // OpenAI-compatible
  const j = await fetchJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model: mdl, messages, temperature, max_tokens: maxTokens })
  }, timeoutMs);
  const content = j.choices?.[0]?.message?.content || '';
  return { content, model: j.model || mdl, usage: { prompt_tokens: j.usage?.prompt_tokens || 0, completion_tokens: j.usage?.completion_tokens || 0 } };
}

// Rough cost model (USD per 1M tokens) for budgeting; provider-reported usage is preferred when present.
const PRICING = {
  openai: { in: 0.15, out: 0.60 }, anthropic: { in: 3.0, out: 15.0 }, google: { in: 0.30, out: 1.20 },
  deepseek: { in: 0.27, out: 1.10 }, groq: { in: 0.05, out: 0.08 }, mistral: { in: 2.0, out: 6.0 },
  xai: { in: 2.0, out: 10.0 }, openrouter: { in: 0.15, out: 0.60 }, together: { in: 0.20, out: 0.20 },
  fireworks: { in: 0.20, out: 0.20 }, cohere: { in: 1.0, out: 3.0 }, builtin: { in: 0.10, out: 0.50 },
  ollama: { in: 0, out: 0 }, custom: { in: 0, out: 0 }
};
export function estimateCost(providerId, usage) {
  const p = PRICING[providerId] || PRICING.custom;
  return ((usage?.prompt_tokens || 0) / 1e6) * p.in + ((usage?.completion_tokens || 0) / 1e6) * p.out;
}
export function estimateTokens(text) { return Math.ceil(String(text || '').length / 4); }
