/**
 * 配置存储：~/.qiaodoumay/config.json（0600），环境变量优先
 *  - QDMY_BASE_URL / QDMY_TOKEN     桥接地址与令牌
 *  - QDMY_LLM_BASE_URL / QDMY_LLM_API_KEY / QDMY_LLM_MODEL  智能模式 LLM
 *  - QDMY_AUTO_CONFIRM=1             跳过写操作确认
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_BASE_URL = 'http://127.0.0.1:47328/agent';
export const DEFAULT_LLM_BASE_URL = 'https://ai.comfly.org';
export const DEFAULT_LLM_MODEL = 'gemini-3.5-flash';

export const CONFIG_DIR = process.env.QDMY_CONFIG_DIR
  ? path.resolve(process.env.QDMY_CONFIG_DIR)
  : path.join(os.homedir(), '.qiaodoumay');
export const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');

function readRaw() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

export function loadConfig() {
  const raw = readRaw();
  return {
    baseUrl: process.env.QDMY_BASE_URL || raw.baseUrl || DEFAULT_BASE_URL,
    token: process.env.QDMY_TOKEN || raw.token || '',
    linked: Boolean(raw.linked),
    autoConfirm: process.env.QDMY_AUTO_CONFIRM === '1' || Boolean(raw.autoConfirm),
    llm: {
      baseUrl: process.env.QDMY_LLM_BASE_URL || raw.llm?.baseUrl || DEFAULT_LLM_BASE_URL,
      apiKey: process.env.QDMY_LLM_API_KEY || raw.llm?.apiKey || '',
      model: process.env.QDMY_LLM_MODEL || raw.llm?.model || DEFAULT_LLM_MODEL,
    },
    raw,
  };
}

function deepMerge(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      out[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function saveConfig(patch) {
  const next = deepMerge(readRaw(), patch);
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
  } catch {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n');
  }
  return next;
}

export function maskToken(token) {
  if (!token) return '(未设置)';
  if (token.length <= 8) return '***';
  return token.slice(0, 4) + '…' + token.slice(-4);
}

/* ---------------- 生成偏好（对齐画布 Chat Agent 的 genPrefs） ---------------- */

export const GEN_PREF_KEYS = ['model', 'ratio', 'resolution', 'batchCount', 'duration', 'platformGroup'];

export function loadGenPrefs() {
  const raw = readRaw();
  const prefs = raw.genPrefs || {};
  const out = {};
  for (const k of GEN_PREF_KEYS) if (prefs[k] !== undefined && prefs[k] !== null && prefs[k] !== '') out[k] = prefs[k];
  return out;
}

export function saveGenPrefs(patch) {
  const current = loadGenPrefs();
  const next = { ...current };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === undefined || v === null || v === '') delete next[k];
    else next[k] = v;
  }
  saveConfig({ genPrefs: next });
  return next;
}

/* ---------------- 创作计划持久化（~/.qiaodoumay/last-plan.json） ---------------- */

export const PLAN_PATH = path.join(CONFIG_DIR, 'last-plan.json');

export function saveLastPlan(plan) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  try {
    fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2) + '\n', { mode: 0o600 });
  } catch {
    fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2) + '\n');
  }
}

export function loadLastPlan() {
  try {
    return JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
  } catch {
    return null;
  }
}
