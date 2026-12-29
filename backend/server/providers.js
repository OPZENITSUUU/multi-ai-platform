// Provider adapter architecture.
// Each adapter implements: listModels(apiKey, baseUrl), chat({apiKey, baseUrl, model, messages, ...}) -> {content, usage}
// Adding a provider = adding one entry here. No other code changes needed for OpenAI-compatible endpoints.
// Non-compatible providers (Anthropic, Google, Cohere) get dedicated adapters.

export const PROVIDER_DEFS = [
  {
    id: 'builtin',
    name: 'Platform Built-in AI',
    type: 'openai-compatible',
    builtin: true,
    keyless: true,
    docs: 'Pre-configured by the platform when OPENAI_API_KEY is set on the server.',
    defaultModel: 'gpt-4o-mini',
    models: [
      { id: 'gpt-4o-mini', name: 'GPT-4o mini' },
      { id: 'gpt-4o', name: 'GPT-4o' }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    type: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    docs: 'https://platform.openai.com/api-keys',
    defaultModel: 'gpt-4.1-mini',
    models: [
      { id: 'gpt-5', name: 'GPT-5' },
      { id: 'gpt-5-mini', name: 'GPT-5 mini' },
      { id: 'gpt-4.1', name: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', name: 'GPT-4.1 mini' },
      { id: 'gpt-4.1-nano', name: 'GPT-4.1 nano' },
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o mini' },
      { id: 'o3', name: 'o3 (Reasoning)' },
      { id: 'o4-mini', name: 'o4-mini (Reasoning)' },
      { id: 'o3-mini', name: 'o3-mini (Reasoning)' },
      { id: 'o1', name: 'o1 (Reasoning)' }
    ]
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    type: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    docs: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-4-20250514',
    models: [
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4' },
      { id: 'claude-opus-4-20250514', name: 'Claude Opus 4' },
      { id: 'claude-3-7-sonnet-latest', name: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-sonnet-latest', name: 'Claude 3.5 Sonnet' },
      { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku' }
    ]
  },
  {
    id: 'google',
    name: 'Google Gemini',
    type: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    docs: 'https://aistudio.google.com/apikey',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite' },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
      { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash-Lite' },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    type: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    docs: 'https://platform.deepseek.com/api_keys',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek V3 (Chat)' },
      { id: 'deepseek-reasoner', name: 'DeepSeek R1 (Reasoner)' }
    ]
  },
  {
    id: 'groq',
    name: 'Groq',
    type: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    docs: 'https://console.groq.com/keys',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile' },
      { id: 'meta-llama/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout 17B' },
      { id: 'deepseek-r1-distill-llama-70b', name: 'DeepSeek R1 Distill Llama 70B' },
      { id: 'qwen-qwq-32b', name: 'Qwen QwQ 32B' },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant' },
      { id: 'gemma2-9b-it', name: 'Gemma 2 9B' }
    ]
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    type: 'openai-compatible',
    baseUrl: 'https://api.mistral.ai/v1',
    docs: 'https://console.mistral.ai/api-keys',
    defaultModel: 'mistral-large-latest',
    models: [
      { id: 'mistral-large-latest', name: 'Mistral Large' },
      { id: 'codestral-latest', name: 'Codestral (Coding)' },
      { id: 'mistral-medium-latest', name: 'Mistral Medium' },
      { id: 'mistral-small-latest', name: 'Mistral Small' },
      { id: 'pixtral-large-latest', name: 'Pixtral Large' }
    ]
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    type: 'openai-compatible',
    baseUrl: 'https://api.x.ai/v1',
    docs: 'https://console.x.ai/',
    defaultModel: 'grok-3',
    models: [
      { id: 'grok-3', name: 'Grok 3' },
      { id: 'grok-3-mini', name: 'Grok 3 mini' },
      { id: 'grok-2-latest', name: 'Grok 2' },
      { id: 'grok-2-vision-1212', name: 'Grok 2 Vision' }
    ]
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    type: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    docs: 'https://openrouter.ai/keys',
    defaultModel: 'anthropic/claude-sonnet-4',
    models: [
      { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4' },
      { id: 'openai/gpt-4.1', name: 'GPT-4.1' },
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o mini' },
      { id: 'google/gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
      { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
      { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'deepseek/deepseek-chat-v3-0324', name: 'DeepSeek V3 0324' },
      { id: 'meta-llama/llama-4-maverick', name: 'Llama 4 Maverick' },
      { id: 'qwen/qwen3-235b-a22b', name: 'Qwen 3 235B' },
      { id: 'mistralai/codestral-2501', name: 'Codestral 2501' }
    ]
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    type: 'openai-compatible',
    baseUrl: 'https://api.perplexity.ai',
    docs: 'https://www.perplexity.ai/settings/api',
    defaultModel: 'sonar-pro',
    noModelsEndpoint: true,
    models: [
      { id: 'sonar-pro', name: 'Sonar Pro (Web Search)' },
      { id: 'sonar', name: 'Sonar (Fast Search)' },
      { id: 'sonar-reasoning-pro', name: 'Sonar Reasoning Pro' },
      { id: 'sonar-deep-research', name: 'Sonar Deep Research' }
    ]
  },
  {
    id: 'together',
    name: 'Together AI',
    type: 'openai-compatible',
    baseUrl: 'https://api.together.xyz/v1',
    docs: 'https://api.together.ai/settings/api-keys',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', name: 'Llama 3.3 70B Turbo' },
      { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1' },
      { id: 'deepseek-ai/DeepSeek-V3', name: 'DeepSeek V3' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' },
      { id: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8', name: 'Llama 4 Maverick' }
    ]
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    type: 'openai-compatible',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    docs: 'https://fireworks.ai/api-keys',
    defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    models: [
      { id: 'accounts/fireworks/models/llama-v3p3-70b-instruct', name: 'Llama 3.3 70B' },
      { id: 'accounts/fireworks/models/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'accounts/fireworks/models/deepseek-v3', name: 'DeepSeek V3' },
      { id: 'accounts/fireworks/models/qwen2p5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    type: 'openai-compatible',
    baseUrl: 'https://api.cerebras.ai/v1',
    docs: 'https://cloud.cerebras.ai/',
    defaultModel: 'llama-3.3-70b',
    models: [
      { id: 'llama-3.3-70b', name: 'Llama 3.3 70B' },
      { id: 'llama3.1-8b', name: 'Llama 3.1 8B' },
      { id: 'qwen-3-32b', name: 'Qwen 3 32B' }
    ]
  },
  {
    id: 'sambanova',
    name: 'SambaNova',
    type: 'openai-compatible',
    baseUrl: 'https://api.sambanova.ai/v1',
    docs: 'https://cloud.sambanova.ai/apis',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    models: [
      { id: 'Meta-Llama-3.3-70B-Instruct', name: 'Llama 3.3 70B' },
      { id: 'DeepSeek-R1', name: 'DeepSeek R1' },
      { id: 'DeepSeek-V3-0324', name: 'DeepSeek V3 0324' },
      { id: 'Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    type: 'openai-compatible',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    docs: 'https://build.nvidia.com/',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    models: [
      { id: 'meta/llama-3.3-70b-instruct', name: 'Llama 3.3 70B' },
      { id: 'deepseek-ai/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', name: 'Nemotron 70B' },
      { id: 'qwen/qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Router',
    type: 'openai-compatible',
    baseUrl: 'https://router.huggingface.co/v1',
    docs: 'https://huggingface.co/settings/tokens',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct', name: 'Llama 3.3 70B' },
      { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'moonshot',
    name: 'Moonshot AI (Kimi)',
    type: 'openai-compatible',
    baseUrl: 'https://api.moonshot.ai/v1',
    docs: 'https://platform.moonshot.ai/console/api-keys',
    defaultModel: 'kimi-k2-0711-preview',
    models: [
      { id: 'kimi-k2-0711-preview', name: 'Kimi K2' },
      { id: 'moonshot-v1-128k', name: 'Moonshot v1 128K' },
      { id: 'moonshot-v1-32k', name: 'Moonshot v1 32K' }
    ]
  },
  {
    id: 'dashscope',
    name: 'Alibaba Qwen (DashScope)',
    type: 'openai-compatible',
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    docs: 'https://dashscope.console.aliyun.com/apiKey',
    defaultModel: 'qwen-max',
    models: [
      { id: 'qwen-max', name: 'Qwen Max' },
      { id: 'qwen-plus', name: 'Qwen Plus' },
      { id: 'qwen-turbo', name: 'Qwen Turbo' },
      { id: 'qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' },
      { id: 'qwq-plus', name: 'QwQ Plus (Reasoning)' }
    ]
  },
  {
    id: 'novita',
    name: 'Novita AI',
    type: 'openai-compatible',
    baseUrl: 'https://api.novita.ai/v3/openai',
    docs: 'https://novita.ai/settings/key-management',
    defaultModel: 'deepseek/deepseek-r1',
    models: [
      { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1' },
      { id: 'deepseek/deepseek-v3-0324', name: 'DeepSeek V3 0324' },
      { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B' }
    ]
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    type: 'openai-compatible',
    baseUrl: 'https://api.siliconflow.com/v1',
    docs: 'https://cloud.siliconflow.com/account/ak',
    defaultModel: 'deepseek-ai/DeepSeek-R1',
    models: [
      { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1' },
      { id: 'deepseek-ai/DeepSeek-V3', name: 'DeepSeek V3' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'hyperbolic',
    name: 'Hyperbolic',
    type: 'openai-compatible',
    baseUrl: 'https://api.hyperbolic.xyz/v1',
    docs: 'https://app.hyperbolic.xyz/settings',
    defaultModel: 'deepseek-ai/DeepSeek-R1',
    models: [
      { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1' },
      { id: 'meta-llama/Llama-3.3-70B-Instruct', name: 'Llama 3.3 70B' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'cohere',
    name: 'Cohere',
    type: 'cohere',
    baseUrl: 'https://api.cohere.com/v2',
    docs: 'https://dashboard.cohere.com/api-keys',
    defaultModel: 'command-a-03-2025',
    models: [
      { id: 'command-a-03-2025', name: 'Command A (03-2025)' },
      { id: 'command-r-plus-08-2024', name: 'Command R+' },
      { id: 'command-r-08-2024', name: 'Command R' }
    ]
  },
  {
    id: 'ollama',
    name: 'Ollama (local)',
    type: 'openai-compatible',
    baseUrl: 'http://localhost:11434/v1',
    docs: 'Run `ollama serve` locally. Key optional.',
    defaultModel: 'llama3.3',
    models: [
      { id: 'llama3.3', name: 'Llama 3.3' },
      { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder' },
      { id: 'deepseek-r1', name: 'DeepSeek R1' },
      { id: 'llama3.1', name: 'Llama 3.1' }
    ]
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-compatible endpoint',
    type: 'openai-compatible',
    baseUrl: '',
    docs: 'Any endpoint implementing POST /chat/completions and GET /models.',
    defaultModel: '',
    models: []
  }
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
  if (/context.*(length|window|limit|exceeded)|maximum context|too many tokens|input.*too long|max.*tokens/.test(msg) || (status === 400 && /token/.test(msg))) return { code: 'context_limit', retryable: false, failover: true, label: 'Context window limit reached' };
  if (status >= 500 || /timeout|timed out|econnreset|fetch failed|network|socket/.test(msg)) return { code: 'transient', retryable: true, failover: true, label: 'Transient provider error / outage' };
  return { code: err?.code || 'provider_error', retryable: !!err?.retryable, failover: true, label: String(err?.message || 'Provider error').slice(0, 160) };
}

function isOpenAIReasoningModel(mdl) {
  const clean = String(mdl || '').replace(/^openai\//i, '');
  return /^(o1|o3|o4|gpt-5)(-|$)/i.test(clean);
}

function mergeModels(curated = [], live = []) {
  const seen = new Set();
  const out = [];
  for (const m of [...curated, ...live]) {
    if (!m?.id || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push({ id: m.id, name: m.name || m.id });
  }
  return out;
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

function builtinBase() { return (process.env.OPENAI_API_BASE || 'https://api.openai.com/v1').replace(/\/$/, ''); }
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

  if (def.noModelsEndpoint) {
    return def.models || [];
  }

  let live = [];
  if (def.type === 'anthropic') {
    const j = await fetchJson(`${base}/models`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
    live = (j?.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
  } else if (def.type === 'google') {
    const j = await fetchJson(`${base}/models?key=${encodeURIComponent(key)}`, {});
    live = (j?.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name.replace(/^models\//, '') }));
  } else if (def.type === 'cohere') {
    const j = await fetchJson(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
    const list = j?.models || j || [];
    live = (Array.isArray(list) ? list : []).map(m => ({ id: m.name, name: m.name }));
  } else {
    // OpenAI-compatible (Ollama also exposes /models)
    const j = await fetchJson(`${base}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
    live = (j?.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
  }
  return mergeModels(def.models || [], live);
}

export async function testConnection(providerId, account) {
  const def = providerDef(providerId);
  if (!def) throw new ProviderError(`Unknown provider: ${providerId}`, { status: 400 });
  if (def.noModelsEndpoint) {
    const model = account?.default_model || def.defaultModel;
    await chat(providerId, account, {
      model,
      messages: [{ role: 'user', content: 'ping' }],
      maxTokens: 4,
      temperature: 0.2,
      timeoutMs: 25000
    });
    const models = def.models || [];
    return { ok: true, modelCount: models.length, sample: models.slice(0, 5).map(m => m.id) };
  }
  const models = await listModels(providerId, account);
  return { ok: true, modelCount: models.length, sample: models.slice(0, 5).map(m => m.id) };
}

export async function chat(providerId, account, { model, messages, temperature = 0.7, maxTokens = 4096, timeoutMs = 120000 }) {
  const def = providerDef(providerId);
  if (!def) throw new ProviderError(`Unknown provider: ${providerId}`, { status: 400 });
  const base = resolveBase(def, account);
  const key = resolveKey(def, account);
  const mdl = String(model || def.defaultModel || '').trim();
  if (!mdl) throw new ProviderError('No model specified', { status: 400 });

  if (def.type === 'anthropic') {
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) }));
    const clampedTemp = Math.min(1, Math.max(0, Number.isFinite(+temperature) ? +temperature : 0.7));
    const j = await fetchJson(`${base}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: mdl,
        max_tokens: maxTokens,
        temperature: clampedTemp,
        ...(system ? { system } : {}),
        messages: msgs.length ? msgs : [{ role: 'user', content: 'Hello' }]
      })
    }, timeoutMs);
    const content = (j?.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return { content, model: j?.model || mdl, usage: { prompt_tokens: j?.usage?.input_tokens || 0, completion_tokens: j?.usage?.output_tokens || 0 } };
  }

  if (def.type === 'google') {
    const cleanModel = mdl.replace(/^models\//, '');
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content) }] }));
    const j = await fetchJson(`${base}/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: contents.length ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        generationConfig: { temperature, maxOutputTokens: maxTokens }
      })
    }, timeoutMs);
    const candidate = j?.candidates?.[0];
    const content = candidate?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!content && candidate?.finishReason && candidate.finishReason !== 'STOP') {
      throw new ProviderError(`Gemini returned no text (${candidate.finishReason}).`, { status: 400 });
    }
    return { content, model: cleanModel, usage: { prompt_tokens: j?.usageMetadata?.promptTokenCount || 0, completion_tokens: j?.usageMetadata?.candidatesTokenCount || 0 } };
  }

  if (def.type === 'cohere') {
    const j = await fetchJson(`${base}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: mdl, messages, temperature, max_tokens: maxTokens })
    }, timeoutMs);
    const content = Array.isArray(j?.message?.content)
      ? j.message.content.map(b => b.text || '').join('')
      : (j?.text || '');
    return { content, model: j?.id || mdl, usage: { prompt_tokens: j?.usage?.billed_units?.input_tokens || 0, completion_tokens: j?.usage?.billed_units?.output_tokens || 0 } };
  }

  // OpenAI-compatible (handle reasoning models that reject temperature / max_tokens)
  const payload = { model: mdl, messages };
  if (isOpenAIReasoningModel(mdl)) {
    payload.max_completion_tokens = maxTokens;
  } else {
    payload.temperature = temperature;
    payload.max_tokens = maxTokens;
  }
  const j = await fetchJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(payload)
  }, timeoutMs);
  const content = j?.choices?.[0]?.message?.content || '';
  return { content, model: j?.model || mdl, usage: { prompt_tokens: j?.usage?.prompt_tokens || 0, completion_tokens: j?.usage?.completion_tokens || 0 } };
}

// Rough cost model (USD per 1M tokens) for budgeting; provider-reported usage is preferred when present.
const PRICING = {
  openai: { in: 0.15, out: 0.60 },
  anthropic: { in: 3.0, out: 15.0 },
  google: { in: 0.30, out: 1.20 },
  deepseek: { in: 0.27, out: 1.10 },
  groq: { in: 0.05, out: 0.08 },
  mistral: { in: 2.0, out: 6.0 },
  xai: { in: 2.0, out: 10.0 },
  openrouter: { in: 0.15, out: 0.60 },
  perplexity: { in: 1.0, out: 1.0 },
  together: { in: 0.20, out: 0.20 },
  fireworks: { in: 0.20, out: 0.20 },
  cerebras: { in: 0.10, out: 0.10 },
  sambanova: { in: 0.15, out: 0.30 },
  nvidia: { in: 0.20, out: 0.60 },
  huggingface: { in: 0.20, out: 0.60 },
  moonshot: { in: 0.60, out: 2.40 },
  dashscope: { in: 0.40, out: 1.20 },
  novita: { in: 0.20, out: 0.60 },
  siliconflow: { in: 0.20, out: 0.60 },
  hyperbolic: { in: 0.20, out: 0.60 },
  cohere: { in: 1.0, out: 3.0 },
  builtin: { in: 0.10, out: 0.50 },
  ollama: { in: 0, out: 0 },
  custom: { in: 0, out: 0 }
};

export function estimateCost(providerId, usage) {
  const p = PRICING[providerId] || PRICING.custom;
  return ((usage?.prompt_tokens || 0) / 1e6) * p.in + ((usage?.completion_tokens || 0) / 1e6) * p.out;
}
export function estimateTokens(text) { return Math.ceil(String(text || '').length / 4); }
