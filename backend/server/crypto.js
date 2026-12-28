// Cryptographic services: AES-256-GCM credential vault, Argon2id passwords, HMAC tokens.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(SERVER_DIR, '..', 'data');

function loadMasterKey() {
  const env = process.env.VAULT_KEY;
  if (env) {
    if (/^[0-9a-fA-F]{64}$/.test(env)) return Buffer.from(env, 'hex');
    const b = Buffer.from(env, 'base64');
    if (b.length === 32) return b;
    return crypto.createHash('sha256').update(env).digest();
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const f = path.join(DATA_DIR, '.vault-key');
  if (fs.existsSync(f)) return Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'hex');
  const key = crypto.randomBytes(32);
  fs.writeFileSync(f, key.toString('hex'), { mode: 0o600 });
  console.warn('[vault] Generated persistent master key at data/.vault-key — set VAULT_KEY in production and back it up securely. Losing it means stored credentials cannot be decrypted.');
  return key;
}

const MASTER = loadMasterKey();

export function encrypt(plaintext) {
  if (plaintext == null || plaintext === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER, iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64')}.${cipher.getAuthTag().toString('base64')}.${ct.toString('base64')}`;
}

export function decrypt(payload) {
  if (!payload) return null;
  const [v, ivB, tagB, ctB] = String(payload).split('.');
  if (v !== 'v1') throw new Error('Unsupported ciphertext format');
  const d = crypto.createDecipheriv('aes-256-gcm', MASTER, Buffer.from(ivB, 'base64'));
  d.setAuthTag(Buffer.from(tagB, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ctB, 'base64')), d.final()]).toString('utf8');
}

export function maskSecret(s) {
  if (!s) return '';
  const t = String(s);
  return t.length <= 8 ? '••••' : `${t.slice(0, 3)}••••••${t.slice(-4)}`;
}

export async function hashPassword(pw) {
  return argon2Hash(String(pw), { algorithm: 2, memoryCost: 65536, timeCost: 3, parallelism: 2 });
}

export async function verifyPassword(hash, pw) {
  try { return await argon2Verify(hash, String(pw)); } catch { return false; }
}

function b64urlJson(obj) { return Buffer.from(JSON.stringify(obj)).toString('base64url'); }

export function signToken(payload, secret, expiresInSec = 7 * 24 * 3600) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64urlJson({ alg: 'HS256', typ: 'JWT' });
  const p = b64urlJson({ ...payload, iat: now, exp: now + expiresInSec });
  const sig = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

export function verifyToken(token, secret) {
  try {
    const [h, p, s] = String(token).split('.');
    if (!h || !p || !s) return null;
    const expected = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
    if (expected.length !== s.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(s))) return null;
    const data = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (data.exp && data.exp * 1000 < Date.now()) return null;
    return data;
  } catch { return null; }
}

export function tokenSecret() {
  return process.env.JWT_SECRET || MASTER.toString('hex');
}

export function randomId(bytes = 16) { return crypto.randomBytes(bytes).toString('hex'); }
export function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
