/**
 * 画布本地桥接客户端：http://127.0.0.1:47328/agent/*
 * 协议与 src-tauri/src/extension_bridge.rs、electron/extension-bridge.cjs 保持一致
 */
export const INSTRUCTION_HEAD = '我的桥豆麻衣画布已开启 Codex 本地桥接：';
export const INSTRUCTION_TAIL = '请先 GET /health 和 /capabilities?mode=quick。';
export const BASE_URL_LABEL = 'Base URL: ';
export const AUTH_LABEL = 'Authorization: Bearer ';
export const INSTRUCTION_LINE_COUNT = 4;

export function normalizeInstructions(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

export function buildInstructions(token, baseUrl) {
  return [
    INSTRUCTION_HEAD,
    BASE_URL_LABEL + String(baseUrl).trim(),
    AUTH_LABEL + String(token).trim(),
    INSTRUCTION_TAIL,
  ].join('\n');
}

/** 与 Rust validate_connect_instructions 完全一致：逐字校验 4 行 */
export function validateInstructions(text, { token, baseUrl }) {
  const normalized = normalizeInstructions(text);
  const expected = buildInstructions(token, baseUrl);
  if (normalized === expected) return { ok: true };

  const lines = normalized.split('\n');
  if (lines.length !== INSTRUCTION_LINE_COUNT) {
    return { ok: false, error: `连接说明必须为 ${INSTRUCTION_LINE_COUNT} 行（当前 ${lines.length} 行）` };
  }
  if (lines[0] !== INSTRUCTION_HEAD) {
    return { ok: false, error: `首行必须为：${INSTRUCTION_HEAD}` };
  }
  if (lines[1] !== BASE_URL_LABEL + String(baseUrl).trim()) {
    return { ok: false, error: `第二行必须为：${BASE_URL_LABEL}${String(baseUrl).trim()}` };
  }
  if (lines[2] !== AUTH_LABEL + String(token).trim()) {
    return { ok: false, error: 'Authorization Bearer token 与当前画布 token 不匹配' };
  }
  if (lines[3] !== INSTRUCTION_TAIL) {
    return { ok: false, error: `第四行必须为：${INSTRUCTION_TAIL}` };
  }
  return { ok: true };
}

/** 从 4 行说明里提取 baseUrl 与 token（用于 link 保存配置） */
export function parseInstructions(text) {
  const lines = normalizeInstructions(text).split('\n');
  let baseUrl = '';
  let token = '';
  if (lines[1]?.startsWith(BASE_URL_LABEL)) baseUrl = lines[1].slice(BASE_URL_LABEL.length).trim();
  if (lines[2]?.startsWith(AUTH_LABEL)) token = lines[2].slice(AUTH_LABEL.length).trim();
  return { baseUrl, token };
}

export class BridgeError extends Error {
  constructor(message, { status, code, data } = {}) {
    super(message);
    this.name = 'BridgeError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export class Bridge {
  constructor({ baseUrl, token }) {
    this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
    this.token = String(token || '');
  }

  authHeaders() {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {};
  }

  async request(method, pathname, { body, auth = true, timeoutMs = 30000 } = {}) {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' };
    if (auth) Object.assign(headers, this.authHeaders());
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(this.baseUrl + pathname, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (err) {
      throw new BridgeError(
        err.name === 'AbortError'
          ? `请求超时（${timeoutMs}ms）：${this.baseUrl}${pathname}`
          : `无法连接本地桥：${this.baseUrl}${pathname}（请确认桥豆麻衣画布桌面端已启动）`,
        { code: 'CONNECTION' },
      );
    } finally {
      clearTimeout(timer);
    }

    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }

    if (!res.ok) {
      const msg = json?.error || json?.message || `HTTP ${res.status}`;
      const hint =
        res.status === 401
          ? '（token 缺失或不匹配：请运行 qiaodoumay link 重新连接）'
          : res.status === 403
            ? '（未链接：请先运行 qiaodoumay link，全文须与画布「复制连接说明」逐字一致）'
            : '';
      throw new BridgeError(`${msg}${hint}`, { status: res.status, code: 'HTTP_' + res.status, data: json });
    }
    return json;
  }

  health() {
    return this.request('GET', '/health', { auth: false });
  }

  capabilities(mode) {
    const q = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    return this.request('GET', '/capabilities' + q, { auth: false });
  }

  state() {
    return this.request('GET', '/state');
  }

  action(action, payload, { requestId } = {}) {
    const body = { action, payload };
    if (requestId) body.requestId = String(requestId);
    return this.request('POST', '/action', { body });
  }

  connect(instructions) {
    return this.request('POST', '/connect', { body: { instructions } });
  }
}
