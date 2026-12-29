import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt, maskSecret } from '../server/crypto.js';
import { classifyError, PROVIDER_DEFS, providerDef, estimateCost } from '../server/providers.js';
import { assertSafeBaseUrl, CONNECTOR_CATALOG } from '../server/connectors.js';

test('AES-256-GCM vault round-trips and masks', () => {
  const secret = 'sk-test-1234567890abcdef';
  const enc = encrypt(secret);
  assert.ok(enc.startsWith('v1.'));
  assert.equal(decrypt(enc), secret);
  assert.ok(!enc.includes(secret));
  assert.match(maskSecret(secret), /••/);
  assert.throws(() => decrypt(enc.slice(0, -4) + 'AAAA'));
});

test('provider catalog includes all required and extended providers with curated models', () => {
  const ids = PROVIDER_DEFS.map(p => p.id);
  for (const id of [
    'openai','anthropic','google','deepseek','groq','mistral','xai','openrouter',
    'perplexity','together','fireworks','cerebras','sambanova','nvidia','huggingface',
    'moonshot','dashscope','novita','siliconflow','hyperbolic','cohere','ollama','custom','builtin'
  ]) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  assert.equal(providerDef('anthropic').type, 'anthropic');
  assert.equal(providerDef('google').type, 'google');
  assert.equal(providerDef('perplexity').noModelsEndpoint, true);
  for (const p of PROVIDER_DEFS) {
    if (p.id !== 'custom') assert.ok(Array.isArray(p.models) && p.models.length > 0, `${p.id} missing curated models`);
  }
});

test('connector catalog exposes 35 live-verified integrations with unique ids', () => {
  const ids = CONNECTOR_CATALOG.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate connector id');
  const live = CONNECTOR_CATALOG.filter(c => c.implemented);
  assert.ok(live.length >= 35, `expected >= 35 live connectors, got ${live.length}`);
});

test('error classification drives failover', () => {
  assert.equal(classifyError(Object.assign(new Error('Rate limit exceeded'), {status:429})).code, 'rate_limit');
  assert.equal(classifyError(Object.assign(new Error('Incorrect API key provided'), {status:401})).code, 'auth');
  assert.equal(classifyError(Object.assign(new Error('This model\'s maximum context length is 8192 tokens'), {status:400})).code, 'context_limit');
  assert.equal(classifyError(Object.assign(new Error('Service unavailable'), {status:503})).code, 'transient');
  assert.equal(classifyError(Object.assign(new Error('insufficient credits'), {status:402})).code, 'billing');
});

test('SSRF guard blocks private endpoints unless explicitly allowed', () => {
  assert.throws(() => assertSafeBaseUrl('http://169.254.169.254/latest/meta-data'));
  assert.throws(() => assertSafeBaseUrl('http://192.168.1.5:11434/v1'));
  assert.equal(assertSafeBaseUrl('https://api.openai.com/v1'), 'https://api.openai.com/v1');
});

test('cost estimation is sane', () => {
  const c = estimateCost('openai', {prompt_tokens: 1000000, completion_tokens: 1000000});
  assert.ok(Math.abs(c - (0.15 + 0.60)) < 1e-9);
  assert.equal(estimateCost('ollama', {prompt_tokens: 9999, completion_tokens: 9999}), 0);
});
