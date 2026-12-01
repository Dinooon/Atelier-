/**
 * 输出约定：默认人类可读文本；--json 输出稳定 JSON { ok, command, request?, data?, error? }
 */
export function printResult(result, flags) {
  const data = result && typeof result === 'object' ? result.data : result;
  if (flags.json) {
    const payload = {
      ok: result?.ok !== false,
      command: result?.command,
      ...(result?.request ? { request: result.request } : {}),
      ...(result?.data !== undefined ? { data: result.data } : {}),
      ...(result?.error ? { error: result.error } : {}),
    };
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    return;
  }
  if (result?.text) {
    process.stdout.write(result.text + '\n');
    return;
  }
  process.stdout.write(JSON.stringify(data ?? result, null, 2) + '\n');
}

export function table(headers, rows) {
  const widths = headers.map((h, i) => {
    let w = h.length;
    for (const row of rows) {
      const cell = String(row[i] ?? '');
      const len = [...cell].length; // 按字符数（中文友好）
      if (len > w) w = len;
    }
    return w;
  });
  const fmt = (row) => row.map((cell, i) => String(cell ?? '').padEnd(widths[i])).join('  ');
  const sep = widths.map((w) => '-'.repeat(w)).join('  ');
  const out = [fmt(headers), sep, ...rows.map(fmt)];
  return out.join('\n');
}

export function truncate(text, max = 60) {
  const s = String(text ?? '');
  return [...s].length > max ? [...s].slice(0, max).join('') + '…' : s;
}
