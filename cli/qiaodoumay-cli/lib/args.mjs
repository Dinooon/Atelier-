/**
 * 零依赖参数解析：支持 --flag value / --flag=value / 布尔 flag / 短 flag / 重复 flag（收集为数组）
 */
function coerceValue(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        const key = a.slice(2, eq);
        setFlag(flags, key, coerceValue(a.slice(eq + 1)));
        continue;
      }
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) {
        setFlag(flags, key, coerceValue(next));
        i += 1;
      } else {
        setFlag(flags, key, true);
      }
      continue;
    }
    if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) {
      for (const ch of a.slice(1)) setFlag(flags, ch, true);
      continue;
    }
    positionals.push(a);
  }
  return { positionals, flags };
}

function setFlag(flags, key, value) {
  if (Object.prototype.hasOwnProperty.call(flags, key)) {
    const prev = flags[key];
    flags[key] = Array.isArray(prev) ? [...prev, value] : [prev, value];
  } else {
    flags[key] = value;
  }
}

/** 取 flag 值：重复 flag 的数组原样返回；缺失返回 undefined */
export function flagValue(flags, ...keys) {
  for (const k of keys) {
    if (flags[k] !== undefined) return flags[k];
  }
  return undefined;
}

/** 把单个值规范成数组（重复 flag 已自动成数组） */
export function flagList(flags, ...keys) {
  const v = flagValue(flags, ...keys);
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}
