/**
 * 命令注册表：qiaodoumay 全部子命令
 * 约定：成功返回 { ok, data?, text?, request? }；失败抛 CommandError
 */
import fs from 'node:fs';
import { Bridge, BridgeError, validateInstructions, parseInstructions, normalizeInstructions } from './bridge.mjs';
import { loadConfig, saveConfig, maskToken, loadGenPrefs, saveGenPrefs, loadLastPlan, saveLastPlan } from './config.mjs';
import { openSession, listSessions, readSession } from './session.mjs';
import { setGoal, getGoal, updateGoalResult, clearGoal, goalStatusText } from './goal.mjs';
import { createAudit, withRetry } from './pipeline.mjs';
import { printResult, table, truncate } from './output.mjs';
import { flagValue, flagList } from './args.mjs';
import * as actions from './actions.mjs';
import { listCapabilitiesText, getWorkflowHint } from './capabilities.mjs';
import { findNodes, getNode, lineage, compactState, summarizeState } from './state.mjs';
import { runAgent, verifyAgainstGoal, AgentError } from './agent.mjs';
import { confirmOrAbort } from './confirm.mjs';

export class CommandError extends Error {
  constructor(message, { code } = {}) {
    super(message);
    this.name = 'CommandError';
    this.code = code;
  }
}

function newBridge(config) {
  return new Bridge({ baseUrl: config.baseUrl, token: config.token });
}

function requireToken(config) {
  if (!config.token) {
    throw new CommandError('尚未连接画布：请先运行 `qiaodoumay link "<画布复制连接说明全文>"`');
  }
}

function readJsonFile(path) {
  try {
    return JSON.parse(fs.readFileSync(path, 'utf8'));
  } catch (err) {
    throw new CommandError(`读取 JSON 文件失败 ${path}：${err.message}`);
  }
}

function parseKeyValueFilter(flag) {
  const out = {};
  for (const f of flagList(flag, 'filter')) {
    const eq = String(f).indexOf('=');
    if (eq === -1) out[String(f).trim()] = true;
    else out[String(f).slice(0, eq).trim()] = String(f).slice(eq + 1).trim();
  }
  return out;
}

function settingsFromFlags(flags) {
  const map = {
    model: 'model', ratio: 'ratio', resolution: 'resolution', duration: 'duration',
    'batch-count': 'batchCount', 'batch-size': 'batchSize', platformGroup: 'platformGroup',
    'platform-group': 'platformGroup', chatModel: 'chatModel', 'chat-model': 'chatModel',
    useOss: 'useOss', isAsync: 'isAsync', negativePrompt: 'negativePrompt',
  };
  const settings = {};
  for (const [flag, key] of Object.entries(map)) {
    const v = flagValue(flags, flag);
    if (v !== undefined && v !== null && v !== false && v !== '') settings[key] = v;
  }
  if (flags['use-oss']) settings.useOss = true;
  if (flags['no-oss']) settings.useOss = false;
  if (flags.async) settings.isAsync = true;
  if (flags['no-async']) settings.isAsync = false;
  const extra = flagValue(flags, 'settings-json');
  if (extra) {
    let obj = extra;
    if (typeof extra === 'string' && (extra.startsWith('{') || extra.startsWith('['))) {
      try { obj = JSON.parse(extra); } catch { obj = readJsonFile(extra); }
    } else if (typeof extra === 'string') {
      obj = readJsonFile(extra);
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new CommandError('--settings-json 必须是 JSON 对象或 JSON 文件路径');
    }
    Object.assign(settings, obj);
  }
  return settings;
}

function readPromptsFromFlags(flags, positionals) {
  const inline = flagValue(flags, 'prompts-json');
  if (inline !== undefined) {
    let arr = inline;
    if (typeof inline === 'string') {
      try {
        arr = JSON.parse(inline);
      } catch {
        throw new CommandError('--prompts-json 不是合法 JSON 数组');
      }
    }
    if (!Array.isArray(arr)) throw new CommandError('--prompts-json 必须是 JSON 数组');
    return arr;
  }
  const file = flagValue(flags, 'prompts-file', 'prompts');
  if (file) {
    const arr = readJsonFile(file);
    if (!Array.isArray(arr)) throw new CommandError('prompts 文件必须是 JSON 数组');
    return arr;
  }
  const list = flagList(flags, 'prompt');
  if (list.length) return list;
  const rest = positionals.filter((p) => p && String(p).trim());
  if (rest.length) return rest;
  throw new CommandError('需要 prompts：用 --prompt 重复传，或 --prompts-file <json数组文件>');
}

/* ------------------------------------------------------------------ */
/* 命令实现                                                            */
/* ------------------------------------------------------------------ */

const COMMANDS = [];

function register(cmd) {
  COMMANDS.push(cmd);
  return cmd;
}

register({
  name: 'help',
  usage: 'qiaodoumay help [command]',
  description: '显示帮助',
  async run({ positionals }) {
    if (positionals[0]) {
      const c = COMMANDS.find((x) => x.name === positionals[0] || x.aliases?.includes(positionals[0]));
      if (!c) throw new CommandError(`未知命令：${positionals[0]}`);
      return { ok: true, text: `用法: ${c.usage}\n\n${c.description}` };
    }
    const lines = ['qiaodoumay — 桥豆麻衣画布 Agent CLI', '', '用法: qiaodoumay <命令> [参数] [--json|--dry-run|--yes]', '', '命令:'];
    for (const c of COMMANDS) {
      lines.push(`  ${c.name.padEnd(14)} ${c.description}`);
    }
    lines.push('', '全局参数: --json 输出稳定 JSON；--dry-run 只打印信封不发送；--yes 跳过确认；--help');
    return { ok: true, text: lines.join('\n') };
  },
});

register({
  name: 'version',
  aliases: ['v'],
  usage: 'qiaodoumay version',
  description: '显示版本',
  async run() {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return { ok: true, data: { name: pkg.name, version: pkg.version }, text: pkg.version };
  },
});

register({
  name: 'link',
  aliases: ['connect-bridge'],
  usage: 'qiaodoumay link "<画布复制连接说明全文>"',
  description: '连接画布本地桥（粘贴画布「复制连接说明」的 4 行原文）',
  async run({ positionals, flags }) {
    const config = loadConfig();
    const raw = flagValue(flags, 'instructions') || positionals.join(' ') || '';
    const text = normalizeInstructions(raw);
    if (!text) {
      throw new CommandError('缺少连接说明：请从画布「Codex 本地桥接」处复制 4 行说明，作为参数传入');
    }
    const parsed = parseInstructions(text);
    if (!parsed.token || !parsed.baseUrl) {
      throw new CommandError('连接说明格式不完整：需要 Base URL 行与 Authorization Bearer 行');
    }
    const expected = config.token ? { token: config.token, baseUrl: config.baseUrl } : parsed;
    const v = validateInstructions(text, expected);
    if (!v.ok) throw new CommandError(v.error);
    const bridge = new Bridge({ baseUrl: parsed.baseUrl, token: parsed.token });
    const res = await bridge.connect(text);
    if (res?.linked !== true) throw new CommandError('画布返回连接失败');
    saveConfig({ baseUrl: parsed.baseUrl, token: parsed.token, linked: true });
    const data = { linked: true, baseUrl: parsed.baseUrl, tokenMasked: maskToken(parsed.token) };
    return { ok: true, data, text: `已链接画布：${parsed.baseUrl}（token ${maskToken(parsed.token)}）` };
  },
});

register({
  name: 'logout',
  usage: 'qiaodoumay logout',
  description: '清除本地保存的桥接 token',
  async run() {
    saveConfig({ token: '', linked: false });
    return { ok: true, data: { loggedOut: true }, text: '已清除连接信息' };
  },
});

register({
  name: 'status',
  usage: 'qiaodoumay status',
  description: '查看桥接与配置状态',
  async run() {
    const config = loadConfig();
    const bridge = newBridge(config);
    let health = null;
    try {
      health = await bridge.health();
    } catch (err) {
      health = { error: err.message };
    }
    const data = {
      bridgeRunning: health?.ok === true,
      health,
      baseUrl: config.baseUrl,
      tokenMasked: maskToken(config.token),
      linked: config.linked,
      llmConfigured: Boolean(config.llm?.apiKey),
      llmModel: config.llm?.model,
    };
    const text = [
      `桥接地址: ${config.baseUrl}`,
      `桥接状态: ${data.bridgeRunning ? '运行中' : '未运行（请启动桥豆麻衣画布桌面端）'}`,
      `token: ${data.tokenMasked}`,
      `已链接: ${config.linked ? '是' : '否'}`,
      `LLM 配置: ${data.llmConfigured ? `已配置（${config.llm.model}）` : '未配置（智能模式需要）'}`,
    ].join('\n');
    return { ok: true, data, text };
  },
});

register({
  name: 'doctor',
  usage: 'qiaodoumay doctor',
  description: '自检：health → capabilities → connect → state',
  async run() {
    const config = loadConfig();
    const bridge = newBridge(config);
    const steps = [];
    const add = (name, ok, detail) => steps.push({ name, ok, detail });

    try {
      const h = await bridge.health();
      add('health', h?.ok === true, JSON.stringify(h));
    } catch (err) {
      add('health', false, err.message);
    }

    let capsOk = false;
    try {
      const c = await bridge.capabilities('quick');
      capsOk = c?.ok === true && Array.isArray(c?.actions);
      add('capabilities', capsOk, capsOk ? `actions=${c.actions.length}` : 'capabilities 未就绪');
    } catch (err) {
      add('capabilities', false, err.message);
    }

    if (config.token) {
      try {
        const instructions = (await import('./bridge.mjs')).buildInstructions(config.token, config.baseUrl);
        const r = await bridge.connect(instructions);
        add('connect', r?.linked === true, r?.linked === true ? '链接校验通过' : '连接失败');
      } catch (err) {
        add('connect', false, err.message);
      }
      try {
        const s = await bridge.state();
        add('state', s?.ok === true && Array.isArray(s?.nodes), `nodes=${s?.nodes?.length ?? 0}`);
      } catch (err) {
        add('state', false, err.message);
      }
    } else {
      add('connect', false, '未配置 token（先运行 qiaodoumay link）');
      add('state', false, '未配置 token');
    }

    const allOk = steps.every((s) => s.ok);
    const text = steps
      .map((s) => `${s.ok ? '✓' : '✗'} ${s.name.padEnd(14)} ${s.detail}`)
      .join('\n');
    return { ok: allOk, data: { allOk, steps }, text: text + (allOk ? '\n全部通过' : '\n存在异常，请按提示修复') };
  },
});

register({
  name: 'capabilities',
  aliases: ['caps'],
  usage: 'qiaodoumay capabilities [--quick] [--node <type>]',
  description: '读取画布能力清单',
  async run({ flags }) {
    const config = loadConfig();
    const bridge = newBridge(config);
    const caps = await bridge.capabilities(flags.quick ? 'quick' : undefined);
    if (caps?.ok !== true) throw new CommandError('capabilities 未就绪');
    const nodeType = flagValue(flags, 'node');
    const text = listCapabilitiesText(caps, { nodeType });
    return { ok: true, data: caps, text };
  },
});

register({
  name: 'models',
  usage: 'qiaodoumay models [--media image|video|all]',
  description: '列出画布当前可见的生成模型',
  async run({ flags }) {
    const config = loadConfig();
    requireToken(config);
    const bridge = newBridge(config);
    const state = await bridge.state();
    const media = String(flagValue(flags, 'media') || 'all').toLowerCase();
    const models = (state.visibleModels || []).filter((m) => {
      const t = String(m.type || '').toLowerCase();
      if (media === 'all') return true;
      if (media === 'image') return t.includes('image') || t.includes('img');
      if (media === 'video') return t.includes('video');
      return true;
    });
    const text = models.length
      ? table(['id', 'modelName', 'provider', 'type'], models.map((m) => [m.id, m.modelName, m.provider, m.type]))
      : '当前没有可见模型';
    return { ok: true, data: { count: models.length, models }, text };
  },
});

register({
  name: 'state',
  usage: 'qiaodoumay state [--scope overview|selection|viewport|lineage|all] [--node-ids ...] [--filter type=gen-image] [--json]',
  description: '读取画布安全摘要',
  async run({ positionals, flags }) {
    const config = loadConfig();
    requireToken(config);
    const bridge = newBridge(config);
    const state = await bridge.state();
    const filters = parseKeyValueFilter(flags);
    let compact;
    const scope = flagValue(flags, 'scope') || 'overview';
    const nodeIds = flagList(flags, 'node-ids', 'nodeIds');

    if (scope === 'selection') compact = compactState(state, { filters: { ...filters, onlySelected: true } });
    else if (scope === 'viewport') compact = compactState(state, { filters: { ...filters, onlyInViewport: true } });
    else if (scope === 'lineage') {
      const id = positionals[0] || nodeIds[0];
      if (!id) throw new CommandError('lineage 需要节点 id（positional 或 --node-ids）');
      compact = lineage(state, id, Number(flagValue(flags, 'max-hops') || 2));
    } else if (scope === 'all') compact = compactState(state, { filters });
    else if (nodeIds.length) compact = compactState({ ...state, nodes: (state.nodes || []).filter((n) => nodeIds.includes(n.id)) }, { filters });
    else compact = compactState(state, { filters });

    if (flags.json) return { ok: true, data: compact };
    return { ok: true, data: compact, text: summarizeState(state) };
  },
});

register({
  name: 'find',
  usage: 'qiaodoumay find <关键词> [--type gen-image] [--limit 20]',
  description: '按名称/提示词片段搜索节点，返回真实 nodeId',
  async run({ positionals, flags }) {
    const config = loadConfig();
    requireToken(config);
    const query = positionals.join(' ');
    if (!query) throw new CommandError('缺少搜索关键词');
    const bridge = newBridge(config);
    const state = await bridge.state();
    const types = flagList(flags, 'type');
    const matches = findNodes(state, { query, types, limit: Number(flagValue(flags, 'limit') || 20) });
    const rows = matches.map((n) => [
      n.id, n.type, n.nodeName || '', `(${n.x},${n.y})`,
      n.isGenerating ? '生成中' : n.hasOutput ? '有成图' : '', truncate(n.promptPreview, 40),
    ]);
    const text = rows.length
      ? table(['id', 'type', 'name', 'pos', '状态', 'prompt'], rows)
      : `未找到匹配节点：${query}`;
    return { ok: true, data: { count: matches.length, matches }, text };
  },
});

register({
  name: 'show',
  usage: 'qiaodoumay show <nodeId> [--lineage]',
  description: '查看节点详情与上下游关系',
  async run({ positionals, flags }) {
    const config = loadConfig();
    requireToken(config);
    const id = positionals[0];
    if (!id) throw new CommandError('缺少 nodeId');
    const bridge = newBridge(config);
    const state = await bridge.state();
    const node = getNode(state, id);
    if (!node) throw new CommandError(`节点不存在：${id}`);
    const data = { node };
    if (flags.lineage) data.lineage = lineage(state, id, Number(flagValue(flags, 'max-hops') || 2));
    const lines = [`[${node.type}] ${node.nodeName || node.id}`, `id: ${node.id}`, `pos: (${node.x},${node.y}) size: ${node.width}×${node.height}`];
    for (const k of ['model', 'ratio', 'resolution', 'duration', 'platformGroup']) {
      if (node[k] !== undefined) lines.push(`${k}: ${node[k]}`);
    }
    for (const k of ['isGenerating', 'hasOutput', 'hasMedia', 'isOrphanRef', 'linkCount', 'isSelected', 'isInViewport']) {
      if (node[k] !== undefined) lines.push(`${k}: ${node[k]}`);
    }
    if (node.promptPreview) lines.push(`prompt: ${node.promptPreview}`);
    if (node.errorMsg) lines.push(`error: ${node.errorMsg}`);
    if (data.lineage) {
      lines.push(`连线: ${data.lineage.connections.length}`);
      for (const c of data.lineage.connections) lines.push(`  ${c.direction === 'out' ? '→' : '←'} ${c.from === id ? c.to : c.from}（${c.id}）${c.referenceRole ? ' role=' + c.referenceRole : ''}`);
      if (data.lineage.lineage.length) lines.push('上下游节点: ' + data.lineage.lineage.map((n) => `${n.nodeName || n.id}[${n.type}]`).join(', '));
    }
    return { ok: true, data, text: lines.join('\n') };
  },
});

/* ---------------- 写操作 ---------------- */

register({
  name: 'create',
  usage: 'qiaodoumay create <type> [--name 名称] [--prompt 提示词] [--model ..] [--ratio ..] [--resolution ..] [--x 0 --y 0 --w 400 --h 300] [--settings-json file.json]',
  description: '创建节点（input-image / text-node / gen-image / gen-video / preview / custom-agent）',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const type = flagValue(flags, 'type') || positionals[0];
    if (!type) throw new CommandError('缺少节点类型：create <type>');
    actions.assertCreatableType(type);
    const envelope = actions.createNode({
      type,
      nodeName: flagValue(flags, 'name', 'node-name'),
      prompt: flagValue(flags, 'prompt'),
      x: flagValue(flags, 'x'),
      y: flagValue(flags, 'y'),
      width: flagValue(flags, 'w', 'width'),
      height: flagValue(flags, 'h', 'height'),
      settings: settingsFromFlags(flags),
    });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    const nodeId = res?.nodeId || null;
    return {
      ok: true,
      request: envelope,
      data: { ok: true, nodeId, response: res },
      text: `已创建 ${type} 节点：${nodeId || '(响应无 nodeId，请用 state 确认)'}`,
    };
  },
});

register({
  name: 'update',
  usage: 'qiaodoumay update <nodeId> [--prompt ..] [--model ..] [--settings-json file.json]',
  description: '更新节点参数/提示词',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const nodeId = positionals[0];
    if (!nodeId) throw new CommandError('缺少 nodeId');
    const envelope = actions.updateNode({
      nodeId,
      prompt: flagValue(flags, 'prompt'),
      settings: settingsFromFlags(flags),
    });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已更新节点 ${nodeId}` };
  },
});

register({
  name: 'connect',
  usage: 'qiaodoumay connect <fromId> <toId> [--role primary|character|style|...]',
  description: '连接两个节点（from → to）',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const from = positionals[0];
    const to = positionals[1];
    if (!from || !to) throw new CommandError('需要 fromId 与 toId');
    const envelope = actions.connectNodes({
      from,
      to,
      referenceRole: flagValue(flags, 'role'),
      inputType: flagValue(flags, 'input-type'),
    });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已连接 ${from} → ${to}` };
  },
});

register({
  name: 'connect-multi',
  aliases: ['connect-multi-refs'],
  usage: 'qiaodoumay connect-multi --to <id> --from <id1> --from <id2> [--role ..]',
  description: '多参考图连线到同一目标节点',
  async run({ flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const to = flagValue(flags, 'to');
    const fromNodes = flagList(flags, 'from');
    if (!to) throw new CommandError('缺少 --to');
    const envelope = actions.connectMultiRefs({
      to,
      fromNodes,
      referenceRole: flagValue(flags, 'role'),
    });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已多参考连线 → ${to}（${fromNodes.length} 条）` };
  },
});

register({
  name: 'run',
  usage: 'qiaodoumay run <nodeId> [--prompt 提示词]',
  description: '运行节点的生成任务',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const nodeId = positionals[0];
    if (!nodeId) throw new CommandError('缺少 nodeId');
    const envelope = actions.runGeneration({ nodeId, prompt: flagValue(flags, 'prompt') });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已提交生成：${nodeId}` };
  },
});

register({
  name: 'select',
  usage: 'qiaodoumay select <nodeId> [--focus]',
  description: '选中/聚焦节点',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const nodeId = positionals[0];
    if (!nodeId) throw new CommandError('缺少 nodeId');
    const envelope = actions.selectNode({ nodeId, focus: flagValue(flags, 'focus') });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已选中 ${nodeId}` };
  },
});

register({
  name: 'delete',
  usage: 'qiaodoumay delete <nodeId> [--yes]',
  description: '删除节点（破坏性，需确认）',
  async run({ positionals, flags, dryRun, yes }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const nodeId = positionals[0];
    if (!nodeId) throw new CommandError('缺少 nodeId');
    await confirmOrAbort(`确认删除节点 ${nodeId}？`, { yes, dryRun });
    const envelope = actions.deleteNode({ nodeId });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已删除 ${nodeId}` };
  },
});

register({
  name: 'cleanup',
  aliases: ['cleanup-orphans'],
  usage: 'qiaodoumay cleanup [--node-ids ...] [--yes]',
  description: '清理孤立参考图（破坏性，需确认）',
  async run({ flags, dryRun, yes }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    await confirmOrAbort('确认清理孤立参考图？', { yes, dryRun });
    const envelope = actions.cleanupOrphanNodes({ nodeIds: flagList(flags, 'node-ids') });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: '已清理孤立参考图' };
  },
});

register({
  name: 'batch',
  usage: "qiaodoumay batch <file.json|--inline '<json>'> [--yes]",
  description: '批量动作：文件或 --inline 传 { actions: [{action,payload},...] }',
  async run({ positionals, flags, dryRun, yes }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const inline = flagValue(flags, 'inline');
    let raw;
    if (inline !== undefined) {
      if (typeof inline === 'string') {
        try {
          raw = JSON.parse(inline);
        } catch {
          throw new CommandError('--inline 不是合法 JSON');
        }
      } else {
        raw = inline;
      }
    } else {
      const file = positionals[0];
      if (!file) throw new CommandError('缺少批量动作文件（或用 --inline \'<json>\'）');
      raw = readJsonFile(file);
    }
    const list = Array.isArray(raw) ? raw : raw.actions;
    if (!Array.isArray(list) || !list.length) throw new CommandError('批量数据需要 actions 数组');
    const hasDestructive = list.some((a) => ['delete_node', 'cleanup_orphan_nodes'].includes(a?.action));
    if (hasDestructive) await confirmOrAbort('批量动作包含删除/清理，确认执行？', { yes, dryRun });
    const envelope = actions.batchActions({ actions: list });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope } };
    const res = await bridge.action(envelope.action, envelope.payload);
    return { ok: true, request: envelope, data: { ok: true, response: res }, text: `已提交 ${list.length} 条批量动作` };
  },
});

register({
  name: 'series',
  usage: 'qiaodoumay series --reference <nodeId> [--model ..] [--ratio ..] [--resolution ..] --prompt "p1" --prompt "p2"',
  description: '同一参考图批量图生图（create_image_series）',
  async run({ positionals, flags, dryRun }) {
    const config = loadConfig();
    if (!dryRun) requireToken(config);
    const referenceNodeId = flagValue(flags, 'reference', 'ref');
    if (!referenceNodeId) throw new CommandError('缺少 --reference 参考图 nodeId');
    const prompts = readPromptsFromFlags(flags, positionals);
    const envelope = actions.createImageSeries({
      referenceNodeId,
      prompts,
      model: flagValue(flags, 'model'),
      ratio: flagValue(flags, 'ratio'),
      resolution: flagValue(flags, 'resolution'),
      platformGroup: flagValue(flags, 'platform-group'),
      columns: flagValue(flags, 'columns'),
    });
    const bridge = newBridge(config);
    if (dryRun) return { ok: true, request: envelope, data: { dryRun: true, envelope, count: prompts.length } };
    const res = await bridge.action(envelope.action, envelope.payload);
    const count = res?.count ?? prompts.length;
    return {
      ok: true,
      request: envelope,
      data: { ok: true, count, nodeIds: res?.nodeIds || [], response: res },
      text: `已提交图生图系列 ${count} 张（参考 ${referenceNodeId}）`,
    };
  },
});

register({
  name: 'schema',
  usage: 'qiaodoumay schema [action]',
  description: '查看动作的信封模板（默认 create_image_series）',
  async run({ positionals, flags }) {
    const config = loadConfig();
    const bridge = newBridge(config);
    const caps = await bridge.capabilities();
    const action = positionals[0] || 'create_image_series';
    const envelope = caps?.actionEnvelope || null;
    let template = { action, payload: {} };
    if (action === 'create_image_series' && envelope?.createImageSeries?.template) {
      template = envelope.createImageSeries.template;
    }
    const hint = getWorkflowHint(caps, action);
    const data = { action, template, hint };
    const lines = [`动作: ${action}`];
    lines.push('模板: ' + JSON.stringify(template, null, 2));
    if (hint) lines.push(`工作流: ${hint.summary || ''}`);
    return { ok: true, data, text: lines.join('\n') };
  },
});

/* ---------------- 智能模式 ---------------- */

function llmFromFlags(flags, config) {
  return {
    baseUrl: flagValue(flags, 'llm-base-url') || config.llm.baseUrl,
    apiKey: flagValue(flags, 'llm-api-key') || config.llm.apiKey,
    model: flagValue(flags, 'llm-model') || config.llm.model,
  };
}

async function fetchAgentContext(config) {
  requireToken(config);
  const bridge = newBridge(config);
  const [caps, state] = await Promise.all([
    bridge.capabilities().catch((e) => { throw new CommandError(`读取 capabilities 失败：${e.message}`); }),
    bridge.state().catch((e) => { throw new CommandError(`读取 state 失败：${e.message}`); }),
  ]);
  return { bridge, caps, state };
}

function makeSessionOnStep(baseOnStep, session) {
  const audit = createAudit(session);
  return (step) => {
    if (baseOnStep) baseOnStep(step);
    if (!session) return;
    const name = step.kind === 'action' ? 'execute_action' : step.name || 'tool';
    const args = step.kind === 'action' ? (step.envelope || {}) : (step.args || {});
    session.write({
      type: 'tool',
      tool: name,
      args,
      cliCommand: step.cliCommand || null,
      ok: step.ok !== false,
      error: step.error || undefined,
    });
    void audit;
  };
}

function printAgentStep(step) {
  if (step.cliCommand) {
    process.stdout.write('  → ' + step.cliCommand + (step.ok === false ? '  ✗ ' + (step.error || '') : '') + '\n');
    return;
  }
  if (step.kind === 'action') {
    const p = step.envelope?.payload || {};
    process.stdout.write(`  → execute_action ${step.action}${p.nodeId ? ' ' + p.nodeId : ''}${p.type ? ' (' + p.type + ')' : ''}\n`);
  } else if (step.kind === 'tool' && step.name !== 'execute_action') {
    process.stdout.write(`  → ${step.name}${step.ok ? '' : ' ✗ ' + (step.error || '')}\n`);
  }
}

register({
  name: 'plan',
  usage: 'qiaodoumay plan "<用户需求>" [--llm-model ..]',
  description: '让画布模型理解需求并产出可执行的步骤计划（不修改画布）',
  async run({ positionals, flags }) {
    const config = loadConfig();
    const userRequest = positionals.join(' ');
    if (!userRequest) throw new CommandError('缺少用户需求描述');
    const session = openSession({ mode: 'plan', request: userRequest });
    try {
      const { bridge, caps, state } = await fetchAgentContext(config);
      const llm = llmFromFlags(flags, config);
      const result = await runAgent({
        userRequest,
        mode: 'plan',
        bridge,
        caps,
        state,
        llm,
        maxRounds: Number(flagValue(flags, 'max-rounds') || 8),
        onStep: makeSessionOnStep(printAgentStep, session),
      });
      saveLastPlan({ kind: 'plan', goal: userRequest, answer: result.answer, createdAt: Date.now() });
      session.write({ type: 'answer', content: result.answer });
      session.write({ type: 'session_end', rounds: result.rounds });
      const data = { mode: 'plan', answer: result.answer, rounds: result.rounds, plan: result.plan, usage: result.usage, sessionId: session.id };
      return { ok: true, data, text: result.answer };
    } catch (err) {
      session.write({ type: 'session_end', error: String(err.message || err) });
      throw err;
    }
  },
});

register({
  name: 'agent',
  usage: 'qiaodoumay agent "<用户需求>" [--yes] [--dry-run] [--use-plan] [--max-rounds 12] [--llm-*]',
  description: '智能模式（对齐画布 Chat Agent）：意图识别→计划→确认→执行→校验修复，模型调用画布 CLI 能力',
  async run({ positionals, flags, dryRun, yes }) {
    const config = loadConfig();
    let userRequest = positionals.join(' ');
    const goal = getGoal();
    if (!userRequest && flags.goal && goal) {
      userRequest = goal.objective + '（继续上次目标，目标未完成自动续跑）';
    }
    if (!userRequest) throw new CommandError('缺少用户需求描述');
    const session = openSession({ mode: 'agent', request: userRequest, goal: goal ? goal.objective : null });
    process.stdout.write('qiaodoumay agent：画布模型正在理解需求并规划…（工具动作将通过 qiaodoumay CLI 执行）\n');
    let result;
    try {
      const { bridge, caps, state } = await fetchAgentContext(config);
      const llm = llmFromFlags(flags, config);
      let usePlan = null;
      if (flags['use-plan']) {
        const lp = loadLastPlan();
        if (lp) usePlan = '目标：' + (lp.goal || '') + '\n' + (lp.answer || JSON.stringify(lp));
      }
      result = await runAgent({
        userRequest,
        mode: 'agent',
        bridge,
        caps,
        state,
        llm,
        yes,
        dryRun,
        maxRounds: Number(flagValue(flags, 'max-rounds') || 12),
        onStep: makeSessionOnStep(printAgentStep, session),
        usePlan,
      });
      session.write({ type: 'answer', content: result.answer });
      session.write({ type: 'session_end', rounds: result.rounds });
    } catch (err) {
      session.write({ type: 'session_end', error: String(err.message || err) });
      // 有进行中目标时，标记 blocked（连续受阻由用户决定是否继续）
      if (goal) {
        updateGoalResult({ roundsIncrement: 1, blocked: true, note: '执行失败：' + String(err.message || err).slice(0, 200) });
      }
      throw err;
    }
    // goal 状态推进：以画布实际校验为准
    let goalNote = null;
    if (goal) {
      const report = result.report;
      const achieved = report && report.errors.length === 0 && report.quantityOk && report.matched.length > 0;
      goalNote = achieved
        ? '目标已达成（画布校验通过）'
        : (report && report.matched.length === 0)
          ? '尚未找到与目标匹配的节点，继续推进'
          : '目标部分完成，继续推进';
      const updated = updateGoalResult({
        roundsIncrement: 1,
        achieved,
        note: goalNote,
      });
      if (updated && achieved) {
        process.stdout.write('\n✓ 目标已达成：' + updated.objective + '\n');
      } else if (updated) {
        process.stdout.write(
          '\n⏳ 目标继续中（第 ' + updated.rounds + '/' + updated.maxGoalRounds + ' 轮）：' + goalNote + '\n' +
          '   下次执行：qiaodoumay agent --goal --yes\n',
        );
      }
    }
    const data = {
      mode: 'agent',
      answer: result.answer,
      rounds: result.rounds,
      actionsTaken: result.actionsTaken,
      usage: result.usage,
      dryRun: result.dryRun,
      sessionId: session.id,
      goal: goalNote ? { note: goalNote } : undefined,
    };
    const text = [
      result.dryRun ? '（dry-run：未发送任何写操作）' : '',
      result.answer,
      result.actionsTaken.length ? '' : '',
      result.actionsTaken.length
        ? '\n执行动作: ' + result.actionsTaken.map((a) => `${a.action}${a.nodeId ? ' ' + a.nodeId : ''}`).join('；')
        : '',
      goalNote ? '\n目标状态: ' + goalNote : '',
    ].filter(Boolean).join('\n');
    return { ok: true, data, text };
  },
});

register({
  name: 'verify',
  usage: 'qiaodoumay verify "<目标描述>" [--expected N]',
  description: '按目标关键词核对画布结果（节点/生成状态/异常/孤立参考/数量）',
  async run({ positionals, flags }) {
    const config = loadConfig();
    const goal = positionals.join(' ');
    if (!goal) throw new CommandError('缺少目标描述');
    const { bridge } = await fetchAgentContext(config);
    const state = await bridge.state();
    const expected = flagValue(flags, 'expected');
    const report = verifyAgainstGoal(state, goal, { expectedMin: expected ? Number(expected) : undefined });
    const lines = [
      `节点总数: ${report.nodeCount}`,
      report.expectedMin > 1 ? `期望产出: ≥${report.expectedMin} 张（当前生成/已成图 gen-image：${report.activeGenCount}）${report.quantityOk ? ' ✓' : ' ✗ 数量不足'}` : null,
      report.matched.length ? '匹配节点: ' + report.matched.map((m) => `${m.nodeName || m.nodeId}[${m.type}]`).join(', ') : '未找到与目标匹配的节点',
      report.generating.length ? '生成中: ' + report.generating.join(', ') : '无生成中任务',
      report.errors.length ? '异常: ' + report.errors.map((e) => `${e.node}（${e.error}）`).join('; ') : '无异常节点',
      report.orphans.length ? '孤立参考图: ' + report.orphans.join(', ') : '无孤立参考图',
    ];
    return { ok: true, data: report, text: lines.join('\n') };
  },
});

register({
  name: 'llm-config',
  usage: 'qiaodoumay llm-config [--base-url ..] [--api-key ..] [--model ..]',
  description: '保存智能模式的 LLM 配置（画布 Chat 模型 API）',
  async run({ flags }) {
    const config = loadConfig();
    const patch = {};
    const baseUrl = flagValue(flags, 'base-url');
    const apiKey = flagValue(flags, 'api-key');
    const model = flagValue(flags, 'model');
    if (baseUrl) patch.baseUrl = baseUrl;
    if (apiKey) patch.apiKey = apiKey;
    if (model) patch.model = model;
    if (Object.keys(patch).length === 0) {
      throw new CommandError('请至少提供 --base-url / --api-key / --model 之一');
    }
    saveConfig({ llm: patch });
    const next = loadConfig();
    const data = {
      baseUrl: next.llm.baseUrl,
      apiKeyMasked: maskToken(next.llm.apiKey),
      model: next.llm.model,
    };
    return {
      ok: true,
      data,
      text: `LLM 配置已保存：${data.baseUrl} 模型=${data.model} key=${data.apiKeyMasked}\n（也可用环境变量 QDMY_LLM_BASE_URL / QDMY_LLM_API_KEY / QDMY_LLM_MODEL 覆盖）`,
    };
  },
});


register({
  name: 'prefs',
  aliases: ['gen-prefs'],
  usage: 'qiaodoumay prefs [--model ..] [--ratio ..] [--resolution ..] [--batch-count N] [--duration N] [--platform-group ..]',
  description: '查看/设置生成偏好（智能模式 create/update 未显式指定时自动套用）',
  async run({ flags }) {
    const patch = {};
    const model = flagValue(flags, 'model');
    const ratio = flagValue(flags, 'ratio');
    const resolution = flagValue(flags, 'resolution');
    const batchCount = flagValue(flags, 'batch-count');
    const duration = flagValue(flags, 'duration');
    const platformGroup = flagValue(flags, 'platform-group');
    if (model !== undefined) patch.model = model;
    if (ratio !== undefined) patch.ratio = ratio;
    if (resolution !== undefined) patch.resolution = resolution;
    if (batchCount !== undefined) patch.batchCount = batchCount === '' ? '' : Number(batchCount);
    if (duration !== undefined) patch.duration = duration === '' ? '' : Number(duration);
    if (platformGroup !== undefined) patch.platformGroup = platformGroup;
    const prefs = Object.keys(patch).length ? saveGenPrefs(patch) : loadGenPrefs();
    const keys = Object.keys(prefs);
    const text = keys.length
      ? '当前生成偏好:\n' + keys.map((k) => '  ' + k + ' = ' + prefs[k]).join('\n')
      : '未设置生成偏好（用 --model/--ratio/--resolution/--batch-count/--duration/--platform-group 设置）';
    return { ok: true, data: { prefs }, text };
  },
});

register({
  name: 'project',
  usage: 'qiaodoumay project [--json]',
  description: '查看上次保存的创作计划（plan 或 agent 生成的）',
  async run({ flags }) {
    const plan = loadLastPlan();
    if (!plan) {
      return { ok: true, data: { plan: null }, text: '暂无保存的计划（先运行 qiaodoumay plan 或 agent）' };
    }
    if (flags.json) return { ok: true, data: { plan } };
    const lines = [];
    if (plan.kind === 'creative_project') {
      lines.push('创作计划: ' + (plan.name || plan.goal || ''));
      lines.push('目标: ' + plan.goal);
      if (plan.styleBible) {
        lines.push('风格基准: ' + (plan.styleBible.summary || ''));
        for (const k of ['visualLanguage', 'palette', 'composition', 'materials', 'atmosphere']) {
          if (plan.styleBible[k]) lines.push('  ' + k + ': ' + plan.styleBible[k]);
        }
        if (plan.styleBible.mustKeep?.length) lines.push('  保留: ' + plan.styleBible.mustKeep.join('、'));
        if (plan.styleBible.avoid?.length) lines.push('  避免: ' + plan.styleBible.avoid.join('、'));
      }
      if (Array.isArray(plan.tasks)) {
        lines.push('任务:');
        for (const t of plan.tasks) {
          lines.push('  - [' + (t.status || 'pending') + '] ' + (t.title || t.id) + (t.quantity ? ' ×' + t.quantity : ''));
        }
      }
    } else {
      lines.push('目标: ' + (plan.goal || ''));
      lines.push('');
      lines.push(String(plan.answer || '').slice(0, 4000));
    }
    lines.push('');
    lines.push('（agent 加 --use-plan 可参考本计划执行）');
    return { ok: true, data: { plan }, text: lines.join('\n') };
  },
});


register({
  name: 'session',
  usage: 'qiaodoumay session [ls|show <id>]',
  description: '查看 agent/plan 的会话日志（JSONL，可回放/审计）',
  async run({ positionals, flags }) {
    const sub = positionals[0] || 'ls';
    if (sub === 'ls' || sub === 'list') {
      const sessions = listSessions(Number(flagValue(flags, 'limit') || 20));
      if (!sessions.length) {
        return { ok: true, data: { sessions: [] }, text: '暂无会话记录（先运行 qiaodoumay plan / agent）' };
      }
      const rows = sessions.map((s) => [
        s.id, s.mode || '-', (s.request || s.goal || '').slice(0, 28), s.events, s.lastType || '-',
      ]);
      const { table } = await import('./output.mjs');
      return { ok: true, data: { sessions }, text: table(['id', 'mode', '请求', '事件数', '最后'], rows) };
    }
    if (sub === 'show') {
      const id = positionals[1];
      if (!id) throw new CommandError('缺少 session id（qiaodoumay session ls 查看）');
      const events = readSession(id);
      if (!events) throw new CommandError(`会话不存在：${id}`);
      const lines = events.map((e) => {
        const t = new Date(e.at || 0).toLocaleTimeString();
        if (e.type === 'tool') {
          return `[${t}] tool ${e.tool}${e.cliCommand ? ' ' + e.cliCommand : ''}${e.ok === false ? ' ✗ ' + (e.error || '') : ''}`;
        }
        if (e.type === 'answer') return `[${t}] answer: ${String(e.content || '').slice(0, 400)}`;
        if (e.type === 'session_end') return `[${t}] end${e.error ? ' ✗ ' + e.error : ''}`;
        return `[${t}] ${e.type}`;
      });
      return { ok: true, data: { id, events }, text: lines.join('\n') };
    }
    throw new CommandError('用法：qiaodoumay session ls | show <id>');
  },
});

register({
  name: 'goal',
  usage: 'qiaodoumay goal set "<目标>" [--max-rounds N] | status | clear | done',
  description: '长任务目标：跨轮次持久化，agent --goal 自动续跑',
  async run({ positionals, flags }) {
    const sub = positionals[0] || 'status';
    if (sub === 'set') {
      const objective = positionals.slice(1).join(' ');
      if (!objective) throw new CommandError('缺少目标描述');
      const g = setGoal(objective, { maxRounds: flagValue(flags, 'max-rounds') });
      return { ok: true, data: { goal: g }, text: '目标已设置（active）：\n' + goalStatusText(g) };
    }
    if (sub === 'status') {
      const g = getGoal();
      return { ok: true, data: { goal: g }, text: goalStatusText(g) };
    }
    if (sub === 'clear') {
      clearGoal();
      return { ok: true, data: { cleared: true }, text: '已清除目标' };
    }
    if (sub === 'done') {
      const g = getGoal();
      if (!g) throw new CommandError('没有进行中的目标');
      updateGoalResult({ achieved: true, note: '用户手动标记完成' });
      return { ok: true, data: { done: true }, text: '已将目标标记为完成' };
    }
    throw new CommandError('用法：qiaodoumay goal set "<目标>" [--max-rounds N] | status | clear | done');
  },
});

/* ------------------------------------------------------------------ */

register({
  name: 'harness-plugin', usage: 'qiaodoumay harness-plugin --request <json> --json', description: '管理当前首页对话的插件',
  async run({ flags, dryRun }) {
    if (dryRun) return { ok: true, data: { dryRun: true } };
    const { harnessPluginCommand } = await import('./harness-plugins.mjs');
    return { ok: true, data: await harnessPluginCommand(JSON.parse(flagValue(flags, 'request') || '{}')) };
  },
});

register({
  name: 'photoshop', usage: 'qiaodoumay photoshop --request <json> --json', description: '连接并控制本机 Photoshop',
  async run({ flags, dryRun }) {
    if (dryRun) return { ok: true, data: { dryRun: true } };
    const { runPhotoshopCommand } = await import('./photoshop-connector.mjs');
    return { ok: true, data: await runPhotoshopCommand(JSON.parse(flagValue(flags, 'request') || '{}')) };
  },
});

export function findCommand(name) {
  return COMMANDS.find((c) => c.name === name || c.aliases?.includes(name));
}

export function listCommands() {
  return COMMANDS.map((c) => c.name);
}

export async function runCommand(name, ctx) {
  const cmd = findCommand(name);
  if (!cmd) throw new CommandError('未知命令：' + name + '（运行 qiaodoumay help 查看全部命令）');
  return cmd.run(ctx);
}
