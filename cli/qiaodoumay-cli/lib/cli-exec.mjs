/**
 * Agent → CLI 执行器：让智能模式通过 subprocess 真正调用 qiaodoumay CLI，
 * 保证"模型调用画布 CLI 能力"是字面意义的（单一执行路径，行为与手动敲命令完全一致）。
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export class CliExecError extends Error {
  constructor(message, { code, stdout, stderr } = {}) {
    super(message);
    this.name = 'CliExecError';
    this.code = code;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

const CLI_BIN = path.join(
  fileURLToPath(new URL('..', import.meta.url)),
  'bin',
  'qiaodoumay.mjs',
);

export function resolveCliBin() {
  return CLI_BIN;
}

function runCli(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      [CLI_BIN, ...args],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new CliExecError(
              String(stderr || err.message || '').trim() || 'CLI 执行失败',
              { code: err.code, stdout: String(stdout || ''), stderr: String(stderr || '') },
            ),
          );
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      },
    );
    child.stdin.end();
  });
}

/** 执行 CLI 并解析 --json 输出；失败抛 CliExecError，ok=false 时返回 { ok:false, error, data? } */
export async function execCli(args, opts) {
  const timeoutMs = (opts && opts.timeoutMs) || 120000;
  const { stdout } = await runCli(args, timeoutMs);
  let json = null;
  try {
    json = JSON.parse(stdout);
  } catch {
    json = null;
  }
  if (!json) {
    throw new CliExecError('CLI 输出不是有效 JSON（请用 --json）', { stdout });
  }
  return json;
}

export function makeTempJsonFile(obj) {
  const file = path.join(
    os.tmpdir(),
    'qdm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.json',
  );
  fs.writeFileSync(file, JSON.stringify(obj), 'utf8');
  return file;
}

export function removeTempFile(file) {
  try {
    fs.unlinkSync(file);
  } catch {
    /* ignore */
  }
}

/** execute_action → qiaodoumay CLI 参数（供打印与执行共用） */
export function actionToCliArgs(action, payload) {
  const p = payload || {};
  const base = ['--json'];
  switch (action) {
    case 'create_node': {
      const args = ['create', String(p.type || '')];
      if (p.nodeName) args.push('--name', String(p.nodeName));
      if (p.prompt) args.push('--prompt', String(p.prompt));
      if (p.x !== undefined && p.x !== null) args.push('--x', String(p.x));
      if (p.y !== undefined && p.y !== null) args.push('--y', String(p.y));
      if (p.width !== undefined && p.width !== null) args.push('--w', String(p.width));
      if (p.height !== undefined && p.height !== null) args.push('--h', String(p.height));
      const s = p.settings || {};
      if (s.model) args.push('--model', String(s.model));
      if (s.ratio) args.push('--ratio', String(s.ratio));
      if (s.resolution) args.push('--resolution', String(s.resolution));
      if (s.duration !== undefined && s.duration !== null) args.push('--duration', String(s.duration));
      if (s.batchCount !== undefined && s.batchCount !== null) args.push('--batch-count', String(s.batchCount));
      if (s.platformGroup) args.push('--platform-group', String(s.platformGroup));
      if (s.chatModel) args.push('--chat-model', String(s.chatModel));
      if (s.negativePrompt) args.push('--negative-prompt', String(s.negativePrompt));
      if (Object.keys(s).length) args.push('--settings-json', makeTempJsonFile(s));
      return args.concat(base);
    }
    case 'update_node': {
      const args = ['update', String(p.nodeId || '')];
      if (p.prompt) args.push('--prompt', String(p.prompt));
      const s = p.settings || {};
      if (s.model) args.push('--model', String(s.model));
      if (s.ratio) args.push('--ratio', String(s.ratio));
      if (s.resolution) args.push('--resolution', String(s.resolution));
      if (s.duration !== undefined && s.duration !== null) args.push('--duration', String(s.duration));
      if (s.batchCount !== undefined && s.batchCount !== null) args.push('--batch-count', String(s.batchCount));
      if (s.platformGroup) args.push('--platform-group', String(s.platformGroup));
      if (Object.keys(s).length) args.push('--settings-json', makeTempJsonFile(s));
      return args.concat(base);
    }
    case 'connect_nodes': {
      const args = ['connect', String(p.from || ''), String(p.to || '')];
      if (p.referenceRole) args.push('--role', String(p.referenceRole));
      if (p.inputType) args.push('--input-type', String(p.inputType));
      return args.concat(base);
    }
    case 'connect_multi_refs': {
      const args = ['connect-multi', '--to', String(p.to || '')];
      for (const f of p.fromNodes || []) args.push('--from', String(f));
      if (p.referenceRole) args.push('--role', String(p.referenceRole));
      return args.concat(base);
    }
    case 'run_generation': {
      const args = ['run', String(p.nodeId || '')];
      const prompt = p.prompt || p.text || p?.settings?.text || p.content;
      if (prompt) args.push('--prompt', String(prompt));
      return args.concat(base);
    }
    case 'select_node': {
      const args = ['select', String(p.nodeId || '')];
      if (p.focus) args.push('--focus');
      return args.concat(base);
    }
    case 'delete_node':
      return ['delete', String(p.nodeId || '')].concat(base);
    case 'cleanup_orphan_nodes': {
      const args = ['cleanup'];
      for (const id of p.nodeIds || []) args.push('--node-ids', String(id));
      return args.concat(base);
    }
    case 'batch_actions': {
      const file = makeTempJsonFile({ actions: p.actions || [] });
      return ['batch', file].concat(base);
    }
    case 'create_image_series': {
      const args = ['series', '--reference', String(p.referenceNodeId || '')];
      if (p.model) args.push('--model', String(p.model));
      if (p.ratio) args.push('--ratio', String(p.ratio));
      if (p.resolution) args.push('--resolution', String(p.resolution));
      if (p.platformGroup) args.push('--platform-group', String(p.platformGroup));
      if (p.columns !== undefined && p.columns !== null) args.push('--columns', String(p.columns));
      const file = makeTempJsonFile(p.prompts || []);
      args.push('--prompts-file', file);
      return args.concat(base);
    }
    default:
      throw new CliExecError('无法映射到 CLI 命令的动作：' + action);
  }
}

/** 从 actionToCliArgs 生成的可读命令行（临时文件路径换成 --<flag> <json>） */
export function formatCliCommand(action, payload) {
  const args = actionToCliArgs(action, payload);
  const pretty = args.map((a) => {
    if (a.endsWith('.json') && a.includes('qdm-')) return '<json>';
    return a.includes(' ') ? JSON.stringify(a) : a;
  });
  return 'qiaodoumay ' + pretty.join(' ');
}
