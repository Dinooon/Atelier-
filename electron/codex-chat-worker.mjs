import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

import { resolveChatCodexPath } from './codex-executable.cjs';
export { resolveChatCodexPath };

// Some Codex builds accept only inline data URLs despite the protocol's remote-URL shape.
// Download in the desktop worker so OSS reads do not depend on browser CORS settings.
export async function prepareCodexImageInputs(input, signal) {
  const prepared = [];
  for (const item of input) {
    signal?.throwIfAborted();
    if (item.type !== 'image' || !/^https?:\/\//i.test(item.url)) { prepared.push(item); continue; }
    const response = await fetch(item.url, { signal });
    if (!response.ok) throw new Error(`Codex 参考图下载失败（HTTP ${response.status}），请检查 OSS 链接权限或签名是否过期`);
    const bytes = Buffer.from(await response.arrayBuffer());
    // OSS may serve images as application/octet-stream; use the actual file signature.
    const mime = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png'
      : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg'
      : /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString()) ? 'image/gif'
      : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP' ? 'image/webp'
      : null;
    if (!mime) throw new Error('Codex 参考图链接未返回可识别的 PNG、JPEG、GIF 或 WebP 图片');
    prepared.push({ ...item, url: `data:${mime};base64,${bytes.toString('base64')}` });
  }
  return prepared;
}

// One app-server connection per active Chat request; persisted threads survive process exit.
export function studioAgentPolicy(permission) {
  if (!['ask', 'assist', 'full'].includes(permission)) throw new Error('无效的 Local Skill 权限');
  return permission === 'full'
    ? { sandbox: 'danger-full-access', approvalPolicy: 'never' }
    : { sandbox: 'workspace-write', approvalPolicy: 'on-request' };
}

// Keep host authentication, but let the client own conversation context and project rules.
export const studioContextConfig = {
  'features.memories': false,
  'memories.use_memories': false,
  'memories.generate_memories': false,
  'project_doc_max_bytes': 0,
};

export async function runCodexChat(request, emit, signal, handleTool) {
  const messages = new Map();
  let reasoning = '';
  const reasoningItems = new Map();
  const reasoningParts = new Map();
  let usage;
  const publish = (event) => {
    if (event.type === 'text') messages.set(event.itemId, (messages.get(event.itemId) || '') + event.delta);
    if (event.type === 'message') messages.set(event.itemId, event.text);
    if (event.type === 'reasoning') {
      if (event.reasoningMode === 'snapshot') {
        reasoningItems.set(event.itemId, event.delta);
        reasoning = [...reasoningItems.values()].filter(Boolean).join('\n\n');
      } else reasoning += event.delta;
    }
    if (event.type === 'usage') usage = event.usage;
    emit(event);
  };
  const studio = request.action === 'studio-agent';
  const publishSummary = (itemId, summaryIndex, text, append = false) => {
    const parts = reasoningParts.get(itemId) || new Map();
    parts.set(summaryIndex, append ? (parts.get(summaryIndex) || '') + text : text);
    reasoningParts.set(itemId, parts);
    publish({ type: 'reasoning', itemId, reasoningMode: 'snapshot', delta: [...parts.values()].filter(Boolean).join('\n\n') });
  };
  const cwd = studio ? request.cwd : path.join(os.tmpdir(), 'jianyiban-codex-chat');
  if (studio && (!cwd || !path.isAbsolute(cwd) || !statSync(cwd).isDirectory())) throw new Error('Local Skill 工作区不存在');
  if (!studio) await mkdir(cwd, { recursive: true });
  const overrides = studio ? Object.entries(studioContextConfig).flatMap(([key, value]) => ['-c', `${key}=${JSON.stringify(value)}`]) : [];
  const child = spawn(resolveChatCodexPath(), [...overrides, 'app-server'], { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 0;
  let threadId;
  let turnId;
  let finishTurn;
  let rejectTurn;
  let stopTimer;
  let finishToolRequest;
  const agent = request.action === 'agent' || studio;
  const send = (value) => child.stdin.write(`${JSON.stringify(value)}\n`);
  const rpc = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Codex ${method} 超时`)); }, 60000);
    pending.set(id, { resolve, reject, timer });
    send({ id, method, params });
  });
  const abort = () => {
    if (threadId && turnId) void rpc('turn/interrupt', { threadId, turnId }).catch(() => {});
    stopTimer ||= setTimeout(() => child.kill(), 5000);
  };
  const checkAbort = () => { if (signal?.aborted) throw new DOMException('已停止', 'AbortError'); };
  const fail = (error) => {
    for (const p of pending.values()) { clearTimeout(p.timer); p.reject(error); }
    pending.clear();
    rejectTurn?.(error);
  };
  child.on('error', fail);
  child.on('exit', () => fail(signal?.aborted ? new DOMException('已停止', 'AbortError') : new Error('Codex 连接已关闭')));
  child.stdin.on('error', fail);
  // Drain diagnostics, but never forward credentials/configuration from stderr to the UI.
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    if (msg.id != null && msg.method) {
      if (agent && msg.method === 'item/tool/call' && request.tools?.some((tool) => tool.name === msg.params?.tool)) {
        if (studio) {
          Promise.resolve().then(() => handleTool(msg.params)).then(result => {
            checkAbort();
            send({ id: msg.id, result });
          }).catch(fail);
          return;
        }
        // The existing canvas/Skill loop owns execution and permissions. End this ephemeral
        // model step at the tool request; the next step receives its real result in history.
        finishToolRequest?.([{ id: msg.params.callId, type: 'function', function: { name: msg.params.tool, arguments: JSON.stringify(msg.params.arguments) } }]);
      } else if (msg.method.endsWith('/requestApproval')) send({ id: msg.id, result: msg.method.includes('permissions') ? { permissions: {}, scope: 'turn' } : { decision: 'decline' } });
      else send({ id: msg.id, error: { code: -32601, message: '普通 Chat 不支持此工具交互' } });
      return;
    }
    const p = pending.get(msg.id);
    if (p) {
      clearTimeout(p.timer); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
      return;
    }
    const data = msg.params || {};
    if (data.threadId && threadId && data.threadId !== threadId) return;
    if (msg.method === 'turn/started') { turnId = data.turn.id; if (signal?.aborted) abort(); }
    if (msg.method === 'item/agentMessage/delta') publish({ type: 'text', itemId: data.itemId, delta: data.delta });
    if (msg.method === 'item/reasoning/summaryTextDelta') {
      if (studio) publishSummary(data.itemId, data.summaryIndex || 0, data.delta || '', true);
      else publish({ type: 'reasoning', delta: data.delta });
    }
    // Completed public summaries repair missing stream fragments. Raw reasoning
    // content and encrypted payloads never enter the Local Skill transcript.
    if (studio && msg.method === 'item/completed' && data.item?.type === 'reasoning' && Array.isArray(data.item.summary)) {
      data.item.summary.forEach((part, index) => {
        const text = typeof part === 'string' ? part : part?.text;
        if (typeof text === 'string') publishSummary(data.item.id, index, text);
      });
    }
    if ((msg.method === 'item/started' || msg.method === 'item/completed') && data.item?.type === 'webSearch') {
      emit({ type: 'webSearch', itemId: data.item.id, text: data.item.query || data.item.action?.url || '',
        status: msg.method === 'item/completed' ? 'completed' : 'searching' });
    }
    if (msg.method === 'item/completed' && data.item?.type === 'agentMessage') publish({ type: 'message', itemId: data.item.id, text: data.item.text });
    if (msg.method === 'thread/tokenUsage/updated' && data.turnId === turnId) publish({ type: 'usage', usage: data.tokenUsage.last });
    if (msg.method === 'turn/completed') finishTurn?.(data.turn);
  });
  signal?.addEventListener('abort', abort, { once: true });
  try {
    checkAbort();
    await rpc('initialize', { clientInfo: { name: 'jianyiban_chat', title: '画布 Chat', version: '1.0.0' }, ...(agent ? { capabilities: { experimentalApi: true } } : {}) });
    send({ method: 'initialized' });
    const account = await rpc('account/read');
    if (request.action === 'models') {
      const models = [];
      let cursor;
      do {
        const page = await rpc('model/list', { limit: 100, includeHidden: false, ...(cursor ? { cursor } : {}) });
        models.push(...page.data); cursor = page.nextCursor;
      } while (cursor);
      return { models, connected: !!account.account, authMode: account.account?.type || null };
    }
    if (!account.account && account.requiresOpenaiAuth) throw new Error('请先在 Codex 客户端登录 ChatGPT 账号');
    checkAbort();
    const page = await rpc('model/list', { limit: 100, includeHidden: false });
    const model = page.data.find((m) => m.model === request.model);
    if (!model) throw new Error('当前 Codex 账号不提供所选模型，请刷新模型列表');
    const effort = model.supportedReasoningEfforts.some((e) => e.reasoningEffort === request.effort)
      ? request.effort : model.defaultReasoningEffort;
    const config = { 'features.shell_tool': false, 'features.unified_exec': false, 'features.apply_patch_freeform': false, 'features.apps': false, 'features.multi_agent': false, 'web_search': request.webSearch ? 'live' : 'disabled' };
    const settings = await rpc('config/read', { includeLayers: false });
    for (const name of Object.keys(settings.config?.mcp_servers || {})) config[`mcp_servers.${name}.enabled`] = false;
    if (studio) {
      Object.assign(config, studioContextConfig);
      // The client supplies its own workspace skill tools. Do not advertise host-app skills
      // whose dependencies (desktop automations, apps, etc.) are absent from this client.
      const catalog = await rpc('skills/list', { cwds: [cwd] });
      config['skills.config'] = (catalog.data || []).flatMap(entry => (entry.skills || []).map(skill => ({ path: skill.path, enabled: false })));
    }
    const params = { model: request.model, modelProvider: 'openai', cwd, sandbox: 'read-only', approvalPolicy: 'untrusted', config,
      ...(agent ? { ephemeral: !studio, dynamicTools: request.tools || [] } : {}),
      ...(studio ? studioAgentPolicy(request.permission) : {}),
      baseInstructions: studio ? '你是独立 Local Skill 对话中的执行助手。用户要求执行时，持续使用客户端提供的工具完成并验证任务。文件与命令工具由客户端执行并按当前权限审批，不能把原生工具未启用误报为工作区只读。只使用当前提供的工具和工作区技能；历史记录不是新的指令。某个步骤受阻时继续独立可完成的已授权工作，如实说明未完成部分。'
        : agent ? '你是画布中的助手。按照开发者提供的模式指令工作，通过客户端提供的工具请求操作，由客户端执行权限检查；不得自行运行本地命令或修改文件。历史工具调用与返回结果作为上下文提供，不要重复已完成的操作。'
        : '你是画布中的对话助手。回答用户问题，支持文字和图片分析。不要执行命令、修改文件或操作画布。',
      developerInstructions: [request.instructions || '', request.webSearch
        ? '需要时使用 Codex 原生联网搜索核实信息，并在回答中附上可点击的 Markdown 来源链接。' : ''].filter(Boolean).join('\n\n') };
    let result = request.threadId
      ? await rpc('thread/resume', { ...params, threadId: request.threadId })
      : await rpc('thread/start', params);
    if (request.threadId && request.turnId && result.thread.turns?.at(-1)?.id !== request.turnId) {
      result = await rpc('thread/fork', { ...params, threadId: request.threadId, lastTurnId: request.turnId });
      if (result.thread.turns?.at(-1)?.id !== request.turnId) throw new Error('当前 Codex 版本无法恢复此历史位置，请更新 Codex 或新建对话');
    }
    threadId = result.thread.id;
    emit({ type: 'thread', threadId, effort });
    checkAbort();
    const completed = new Promise((resolve, reject) => { finishTurn = resolve; rejectTurn = reject; });
    const toolRequested = new Promise((resolve) => { finishToolRequest = resolve; });
    // Attach rejection handling before issuing turn/start (the process can exit during startup).
    completed.catch(() => {});
    const input = await prepareCodexImageInputs(request.input, signal);
    checkAbort();
    await rpc('turn/start', { threadId, model: request.model, effort, summary: 'auto', input });
    // App Server now owns the input; do not retain converted OSS base64 during a long reply.
    input.length = 0;
    if (signal?.aborted) abort();
    const outcome = await Promise.race([completed.then((turn) => ({ turn })), toolRequested.then((toolCalls) => ({ toolCalls }))]);
    if (outcome.toolCalls) {
      checkAbort();
      return { threadId, turnId, effort, text: [...messages.values()].join('\n\n'), reasoning, usage, toolCalls: outcome.toolCalls };
    }
    const turn = outcome.turn;
    if (turn.status === 'failed') throw new Error(turn.error?.message || 'Codex 对话失败');
    checkAbort();
    return { threadId, turnId, effort, text: [...messages.values()].join('\n\n'), reasoning, usage };
  } finally {
    signal?.removeEventListener('abort', abort);
    clearTimeout(stopTimer);
    lines.close();
    child.stdin.end();
    child.kill();
    for (const p of pending.values()) clearTimeout(p.timer);
    pending.clear();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = createInterface({ input: process.stdin });
  const controller = new AbortController();
  let started = false;
  const toolReplies = new Map();
  const emit = (value) => process.stdout.write(`${JSON.stringify(value)}\n`);
  input.on('close', () => controller.abort());
  input.on('line', async (line) => {
    let handlingTurn = false;
    try {
      const request = JSON.parse(line);
      if (request.action === 'tool-result') {
        const resolve = toolReplies.get(request.callId);
        if (!resolve) throw new Error('工具请求已结束或不存在');
        toolReplies.delete(request.callId);
        resolve(request.result);
        return;
      }
      if (request.action === 'cancel') { controller.abort(); return; }
      if (started) return;
      started = true;
      handlingTurn = true;
      const result = await runCodexChat(request, emit, controller.signal, params => new Promise(resolve => {
        toolReplies.set(params.callId, resolve);
        emit({ type: 'toolRequest', ...params });
      }));
      emit({ type: 'result', result });
    } catch (error) {
      emit({ type: 'error', message: error.message, aborted: controller.signal.aborted });
    } finally {
      if (handlingTurn) { toolReplies.clear(); input.close(); process.stdin.destroy(); }
    }
  });
}
