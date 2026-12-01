/**
 * 工具流水线收口：统一 审计 / 重试 / 超时 三个横切关注点。
 * dispatchTool 只负责业务；这里负责：记录调用、对可重试错误重试、超时兜底。
 */
export class PipelineError extends Error {
  constructor(message, opts) {
    super(message);
    this.name = 'PipelineError';
    this.code = opts && opts.code ? opts.code : undefined;
    this.retryable = Boolean(opts && opts.retryable);
  }
}

export function isRetryableCliError(err) {
  const msg = String((err && err.message) || '');
  const code = String((err && err.code) || '');
  return (
    code === 'CONNECTION' ||
    /failed to fetch|network|connection|econnrefused|econnreset|timed out|timeout|temporarily unavailable|bad gateway|502|503|504/i.test(
      msg,
    )
  );
}

export function withRetry(fn, opts) {
  const attempts = (opts && opts.attempts) || 2;
  const delayMs = (opts && opts.delayMs) || 1500;
  const shouldRetry = (opts && opts.shouldRetry) || isRetryableCliError;
  return async function retried() {
    let lastErr = null;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await fn(attempt);
      } catch (err) {
        lastErr = err;
        if (attempt < attempts - 1 && shouldRetry(err)) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };
}

export function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new PipelineError(`工具执行超时（${timeoutMs}ms）：${label}`, { code: 'TOOL_TIMEOUT' })), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** 审计日志：把一次工具调用写入会话日志 */
export function createAudit(session) {
  return {
    toolStart(name, args, cliCommand) {
      if (!session) return;
      session.write({
        type: 'tool_start',
        tool: name,
        args: sanitizeForLog(args),
        cliCommand: cliCommand || null,
      });
    },
    toolEnd(name, out, err, durationMs) {
      if (!session) return;
      session.write({
        type: 'tool_end',
        tool: name,
        ok: out && out.ok !== false,
        error: err ? String(err.message || err).slice(0, 500) : undefined,
        durationMs,
      });
    },
  };
}

function sanitizeForLog(args) {
  try {
    const s = JSON.stringify(args || {});
    return s.length > 2000 ? s.slice(0, 2000) + '…' : JSON.parse(s);
  } catch {
    return { _logError: 'unserializable args' };
  }
}
