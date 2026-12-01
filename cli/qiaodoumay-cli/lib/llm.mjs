/**
 * OpenAI 兼容 Chat Completions 客户端（零依赖，支持 function calling）
 * 与画布 Chat 侧栏同一协议（webSearchChat.ts 的 'chat' 协议）
 */
export class LlmError extends Error {
  constructor(message, { status, data } = {}) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
    this.data = data;
  }
}

export async function chatCompletions({
  baseUrl,
  apiKey,
  model,
  messages,
  tools,
  temperature = 0.3,
  maxTokens,
  timeoutMs = 180000,
  signal,
}) {
  const url = String(baseUrl || '').replace(/\/+$/, '') + '/chat/completions';
  const body = { model, messages, temperature };
  if (Array.isArray(tools) && tools.length) body.tools = tools;
  if (maxTokens) body.max_tokens = maxTokens;

  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  let res;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
  } catch (err) {
    throw new LlmError(
      err.name === 'AbortError'
        ? `LLM 请求超时（${timeoutMs}ms）：${url}`
        : `无法连接 LLM：${url}（${err.message}）`,
    );
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new LlmError(
      json?.error?.message || json?.message || `LLM HTTP ${res.status}`,
      { status: res.status, data: json },
    );
  }
  const choice = json?.choices?.[0];
  if (!choice) throw new LlmError('LLM 返回空 choices');
  return {
    message: choice.message || { role: 'assistant', content: null },
    finishReason: choice.finish_reason || null,
    usage: json.usage || null,
  };
}
