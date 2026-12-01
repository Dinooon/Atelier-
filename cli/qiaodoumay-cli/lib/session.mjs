/**
 * 会话日志：JSONL 落盘（~/.qiaodoumay/sessions/<id>.jsonl）
 * 对齐 Harness「会话日志即事实源」：记录每轮工具调用（含 CLI 命令）、结果、最终回复，可回放/续跑/审计。
 */
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from './config.mjs';

const SESSIONS_DIR = path.join(CONFIG_DIR, 'sessions');

function ensureDir() {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

export function sessionId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 6)}`;
}

export function openSession(meta) {
  ensureDir();
  const id = sessionId();
  const file = path.join(SESSIONS_DIR, id + '.jsonl');
  writeEvent(file, { type: 'session_start', meta });
  return {
    id,
    file,
    write(event) {
      writeEvent(file, event);
    },
  };
}

function writeEvent(file, event) {
  try {
    fs.appendFileSync(file, JSON.stringify({ at: Date.now(), ...event }) + '\n', 'utf8');
  } catch {
    /* 日志失败不阻断主流程 */
  }
}

export function listSessions(limit = 20) {
  ensureDir();
  const out = [];
  let files = [];
  try {
    files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.jsonl'));
  } catch {
    return out;
  }
  for (const f of files) {
    const file = path.join(SESSIONS_DIR, f);
    try {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      const first = lines.length ? JSON.parse(lines[0]) : {};
      const last = lines.length ? JSON.parse(lines[lines.length - 1]) : {};
      out.push({
        id: f.replace(/\.jsonl$/, ''),
        startedAt: first.at || null,
        endedAt: last.at || null,
        mode: first.meta?.mode || null,
        request: first.meta?.request || '',
        goal: first.meta?.goal || '',
        events: lines.length,
        lastType: last.type || null,
      });
    } catch {
      /* ignore corrupt */
    }
  }
  out.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  return out.slice(0, limit);
}

export function readSession(id) {
  const file = path.join(SESSIONS_DIR, String(id).replace(/[^\w-]/g, '') + '.jsonl');
  try {
    return fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } catch {
    return null;
  }
}
