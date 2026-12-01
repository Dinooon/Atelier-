/**
 * 智能 Agent 循环 —— 与画布内置 Chat Agent（canvasChatAgent.service.ts）对齐：
 * 意图识别 → 创作计划（styleBible + tasks）→ 生成偏好 → 方向门禁 → 计划确认 →
 * 规则内执行（模型调用画布 CLI/桥接能力）→ 执行后校验与一次自动修复。
 * mode='agent'：完整工具循环（读 + 写）；mode='plan'：只读 + 输出计划（禁止改画布）。
 */
import { chatCompletions, LlmError } from './llm.mjs';
import { compactState, findNodes, lineage, summarizeState, getNode } from './state.mjs';
import {
  summarizeForPrompt,
  digestCapabilities,
  getWorkflowHint,
  isConnectionAllowed,
  connectionRule,
} from './capabilities.mjs';
import {
  buildEnvelope,
  assertActionAllowed,
  assertCreatableType,
  assertPublicSettings,
  assertNodeId,
  assertPromptsList,
  ALLOWED_ACTIONS,
} from './actions.mjs';
import { confirmOrAbort, askUserChoice } from './confirm.mjs';
import {
  summarizeIntent,
  requiresRedesignDirectionGate,
  isRedesignExecutionApproved,
  detectBatchTaskIntent,
} from './intent.mjs';
import { loadGenPrefs, saveGenPrefs, saveLastPlan } from './config.mjs';
import { execCli, actionToCliArgs, removeTempFile } from './cli-exec.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export class AgentError extends Error {
  constructor(message, opts) {
    super(message);
    this.name = 'AgentError';
    this.code = opts && opts.code ? opts.code : undefined;
  }
}

const MAX_TOOL_RESULT_CHARS = 6000;
const MAX_ROUNDS_DEFAULT = 14;
const MAX_AUTO_REPAIR_ROUNDS = 1;
const MAX_SKILL_CONTENT_CHARS = 4000;

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

function toolResultText(value) {
  let s;
  try {
    s = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    s = String(value);
  }
  const chars = Array.from(String(s));
  return chars.length > MAX_TOOL_RESULT_CHARS
    ? chars.slice(0, MAX_TOOL_RESULT_CHARS).join('') + '\n…（结果过长已截断）'
    : s;
}

/* ---------------- Skill 加载（对齐 load_skill） ---------------- */

function findSkill(name) {
  const key = String(name || '').trim();
  if (!key) return null;
  const dirs = [
    path.join(REPO_ROOT, 'skills'),
    path.join(REPO_ROOT, '.cursor', 'skills'),
    path.join(os.homedir(), '.qiaodoumay', 'skills'),
  ];
  if (key.includes('/') || key.includes(path.sep)) {
    try {
      if (fs.statSync(key).isFile()) {
        return { name: path.basename(key), path: key, content: fs.readFileSync(key, 'utf8') };
      }
    } catch {
      /* ignore */
    }
  }
  for (const dir of dirs) {
    for (const cand of [
      path.join(dir, key, 'SKILL.md'),
      path.join(dir, key + '.md'),
      path.join(dir, key, 'README.md'),
    ]) {
      try {
        if (fs.statSync(cand).isFile()) {
          return { name: key, path: cand, content: fs.readFileSync(cand, 'utf8') };
        }
      } catch {
        /* ignore */
      }
    }
  }
  return null;
}


/* ---------------- 工具定义（对齐画布 Chat Agent 工具面） ---------------- */

function buildToolDefinitions(mode) {
  const tools = [
    {
      type: 'function',
      function: {
        name: 'read_state',
        description:
          '读取画布最新安全摘要。默认 overview；selection 读取当前选择；viewport 读取当前视口；lineage 读取指定节点上下游子图；all 读取整张画布；可用 nodeIds 精确查询。每次调用都会拉取最新状态。',
        parameters: {
          type: 'object',
          properties: {
            scope: { type: 'string', enum: ['overview', 'selection', 'viewport', 'lineage', 'all'] },
            nodeIds: { type: 'array', items: { type: 'string' }, maxItems: 40 },
            includeConnections: { type: 'boolean' },
          },
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'find_nodes',
        description: '按名称、技术 ID 或提示词片段搜索画布节点，返回可用于后续操作的真实 nodeId。',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', minLength: 1, maxLength: 160 },
            types: { type: 'array', items: { type: 'string' }, maxItems: 8 },
            limit: { type: 'number', minimum: 1, maximum: 20 },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'list_models',
        description: '列出画布当前可见的图片/视频生成模型（来自 state.visibleModels）。',
        parameters: {
          type: 'object',
          properties: {
            mediaType: { type: 'string', enum: ['image', 'video', 'all'] },
          },
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_workflow_hint',
        description: '获取内置工作流/生成模式的步骤说明（如 reference_image_series、image_to_image）。',
        parameters: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
          },
          required: ['workflowId'],
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_project_report',
        description:
          '读取当前项目的结构化审查报告（阶段、资产索引、质量检查、风险、下一步）。只读，不修改画布。',
        parameters: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'upsert_creative_project_plan',
        description:
          '保存本次创作的风格基准与任务计划。quantity/张数必须服从用户原话；多张附件只表示参考节点，不表示要出同样多张成品。确认前不得生成。',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 100 },
            goal: { type: 'string', maxLength: 500 },
            styleBible: {
              type: 'object',
              properties: {
                summary: { type: 'string', maxLength: 500 },
                visualLanguage: { type: 'string', maxLength: 280 },
                palette: { type: 'string', maxLength: 200 },
                composition: { type: 'string', maxLength: 200 },
                materials: { type: 'string', maxLength: 200 },
                atmosphere: { type: 'string', maxLength: 160 },
                mustKeep: { type: 'array', items: { type: 'string' }, maxItems: 12 },
                avoid: { type: 'array', items: { type: 'string' }, maxItems: 12 },
                referenceNodeIds: { type: 'array', items: { type: 'string' }, maxItems: 8 },
                confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
              },
              required: ['summary'],
            },
            tasks: {
              type: 'array',
              minItems: 1,
              maxItems: 24,
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  category: { type: 'string' },
                  description: { type: 'string' },
                  quantity: { type: 'number', minimum: 1, maximum: 20 },
                  priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                  dependsOn: { type: 'array', items: { type: 'string' }, maxItems: 8 },
                },
                required: ['id', 'title', 'category', 'description'],
              },
            },
          },
          required: ['goal', 'styleBible', 'tasks'],
          additionalProperties: false,
        },
      },
    },

    {
      type: 'function',
      function: {
        name: 'advance_creative_project_task',
        description: '推进已保存创作计划中的一个任务。生成已提交时写 generating 和 generationNodeIds；产出待看图时写 review；视觉验收通过后写 completed。',
        parameters: {
          type: 'object',
          properties: {
            taskId: { type: 'string' },
            status: {
              type: 'string',
              enum: ['pending', 'approved', 'generating', 'review', 'completed', 'blocked'],
            },
            note: { type: 'string', maxLength: 240 },
            generationNodeIds: { type: 'array', items: { type: 'string' }, maxItems: 20 },
          },
          required: ['taskId', 'status'],
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'load_skill',
        description:
          '按需加载 Skill 工作流正文（仓库 skills/、.cursor/skills/ 或 ~/.qiaodoumay/skills/ 下的 SKILL.md）。需要按某条 Skill 执行时先调用本工具，禁止猜测未加载的步骤。',
        parameters: {
          type: 'object',
          properties: {
            skillId: { type: 'string' },
            name: { type: 'string' },
          },
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'set_gen_prefs',
        description:
          '设置本次创作的生成偏好（模型/比例/分辨率/张数/时长/Key 分组），后续 create/update 未显式指定时自动套用。',
        parameters: {
          type: 'object',
          properties: {
            model: { type: 'string' },
            ratio: { type: 'string' },
            resolution: { type: 'string' },
            batchCount: { type: 'number', minimum: 1, maximum: 20 },
            duration: { type: 'number' },
            platformGroup: { type: 'string' },
          },
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_gen_prefs',
        description: '读取当前生成偏好（模型/比例/分辨率/张数/时长/Key 分组）。',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'ask_user',
        description:
          '需要用户澄清/选择时调用。choiceType 示例：generation_model（生成模型）、reference_source（参考图来源）、platform_group（Key 分组）、confirm_action（危险操作确认）、design_direction（设计方向征询）、creative_project_approval（创作计划确认）、destruction_level（删除范围）、other。必须提供 2–6 个 choices。终端交互时展示选项；非交互环境返回 needsUser=true，此时应立即停止并直接在回复中向用户提问。',
        parameters: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            choiceType: {
              type: 'string',
              enum: [
                'generation_model',
                'reference_source',
                'platform_group',
                'confirm_action',
                'design_direction',
                'creative_project_approval',
                'destruction_level',
                'other',
              ],
            },
            choices: {
              type: 'array',
              minItems: 2,
              maxItems: 6,
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  hint: { type: 'string' },
                },
                required: ['id', 'label'],
              },
            },
          },
          required: ['question', 'choices'],
          additionalProperties: false,
        },
      },
    },
  ];
  if (mode === 'agent') {
    tools.push({
      type: 'function',
      function: {
        name: 'execute_action',
        description:
          '执行画布动作。请求体必须是 action + payload 信封；业务字段全部放 payload 内。多图图生图优先 create_image_series（payload.referenceNodeId + payload.prompts[]）。禁止 gen-image→gen-image、input-image→input-image。破坏性操作（delete_node/cleanup_orphan_nodes）必须先确认。',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: [...ALLOWED_ACTIONS] },
            payload: {
              type: 'object',
              description: '动作参数。create_node 需要 type；run_generation/update_node/select_node/delete_node 需要 nodeId；connect_nodes 需要 from/to；create_image_series 需要 referenceNodeId + prompts[]。',
              properties: {
                type: { type: 'string' },
                nodeId: { type: 'string' },
                from: { type: 'string' },
                to: { type: 'string' },
                referenceRole: { type: 'string' },
                fromNodes: { type: 'array', items: { type: 'string' }, maxItems: 16 },
                referenceNodeId: { type: 'string' },
                prompt: { type: 'string' },
                nodeName: { type: 'string' },
                model: { type: 'string' },
                ratio: { type: 'string' },
                resolution: { type: 'string' },
                duration: { type: 'number' },
                platformGroup: { type: 'string' },
                x: { type: 'number' },
                y: { type: 'number' },
                width: { type: 'number' },
                height: { type: 'number' },
                settings: { type: 'object' },
                prompts: { type: 'array', maxItems: 24, items: { type: 'object' } },
                actions: { type: 'array', maxItems: 32, items: { type: 'object' } },
              },
              additionalProperties: true,
            },
          },
          required: ['action', 'payload'],
          additionalProperties: false,
        },
      },
    });
  }
  return tools;
}


/* ---------------- 系统提示词 ---------------- */

function buildSystemPrompt(opts) {
  const mode = opts.mode;
  const caps = opts.caps;
  const state = opts.state;
  const userRequest = opts.userRequest;
  const intentBlock = opts.intentBlock;
  const prefsBlock = opts.prefsBlock;
  const usePlan = opts.usePlan;
  const lines = [];
  lines.push('你是「桥豆麻衣画布 Agent」，通过画布本地桥接控制无限画布，帮用户完成 AI 图片/视频创作任务。');
  lines.push('');
  lines.push('## 工作方式');
  lines.push('1. 先理解用户的真实目标（要什么图/视频、几张、什么参考、什么风格）。');
  lines.push('2. 用 read_state 查看画布现状（已有节点、参考图、模型、连线）。');
  lines.push('3. 匹配最合适的生成模式/工作流（见能力摘要）；资产类任务先 upsert_creative_project_plan 建计划。');
  lines.push('4. 信息不足时用 ask_user 向用户澄清（模型、数量、参考图、Key 分组、方向等），不要瞎猜。');
  lines.push('5. 逐步执行并每次用 read_state 确认结果，最后用中文总结。');
  lines.push('');
  if (mode === 'plan') {
    lines.push('## 当前模式：计划模式（plan）');
    lines.push('- 禁止执行任何写操作（没有 execute_action 工具）。');
    lines.push('- 输出一份可执行的步骤计划：列出每步要用的动作、节点 id、参数，引用真实 nodeId。');
    lines.push('- 计划要遵守画布规则（连线规则、批量指导、破坏性操作确认）。');
  } else {
    lines.push('## 当前模式：执行模式（agent）');
    lines.push('- 先规划再执行；每一步用真实 nodeId，不要编造 id。');
    lines.push('- 写操作统一走 execute_action（action + payload 信封，业务字段必须在 payload 内）。');
    lines.push('- 多图图生图（同一参考图 + 多 prompt）首选 create_image_series，不要自己循环 create/connect/run。');
    lines.push('- 不要先批量创建一堆空节点再统一运行；按 创建→连线→运行 的顺序逐张推进。');
    lines.push('- delete_node / cleanup_orphan_nodes 是破坏性操作，先 ask_user 确认再执行。');
    lines.push('- 中文 prompt 必须 UTF-8；不要用 PowerShell ConvertTo-Json 发送。');
    lines.push('- 每完成一个任务用 advance_creative_project_task 更新计划状态。');
  }
  lines.push('');
  lines.push(summarizeForPrompt(caps));
  lines.push('');
  lines.push('## 当前画布状态');
  lines.push(summarizeState(state));
  lines.push('');
  if (intentBlock) lines.push(intentBlock);
  lines.push('');
  if (prefsBlock) lines.push(prefsBlock);
  if (usePlan) {
    lines.push('');
    lines.push('## 上次计划（可参考，不要盲目照搬）');
    lines.push(String(usePlan).slice(0, 3000));
  }
  lines.push('');
  lines.push('## 用户需求');
  lines.push(userRequest || '（未提供）');
  lines.push('');
  lines.push('请直接开始：先简短说明你的理解，然后按需调用工具。全部完成后用中文总结结果与建议。');
  return lines.join('\n');
}

function prefsBlockText() {
  const prefs = loadGenPrefs();
  const keys = Object.keys(prefs);
  if (!keys.length) {
    return '## 生成偏好（未设置：create/update 时请显式给 model/ratio/resolution 等，或先调用 set_gen_prefs）';
  }
  const parts = keys.map(function (k) { return k + '=' + prefs[k]; });
  return '## 当前生成偏好（create/update 未显式指定时自动套用）\n- ' + parts.join('\n- ');
}

/* ---------------- 动作校验与偏好合并 ---------------- */

function mergePrefsIntoPayload(action, payload) {
  const prefs = loadGenPrefs();
  if (!Object.keys(prefs).length) return payload;
  const p = payload || {};
  const merged = Object.assign({}, p);
  if (action === 'create_node') {
    const type = String(p.type || '');
    if (type === 'gen-image' || type === 'gen-video') {
      const settings = Object.assign({}, prefs, p.settings || {});
      if (Object.keys(settings).length) merged.settings = settings;
    }
  } else if (action === 'update_node') {
    const settings = Object.assign({}, prefs, p.settings || {});
    if (Object.keys(settings).length) merged.settings = settings;
  } else if (action === 'create_image_series') {
    ['model', 'ratio', 'resolution', 'platformGroup'].forEach(function (k) {
      if (merged[k] === undefined && prefs[k] !== undefined) merged[k] = prefs[k];
    });
    if (merged.batchCount === undefined && prefs.batchCount !== undefined) merged.batchCount = prefs.batchCount;
  } else if (action === 'batch_actions') {
    merged.actions = (p.actions || []).map(function (item) {
      const innerAction = item && item.action;
      const innerPayload = item && item.payload;
      if (!innerAction || !innerPayload) return item;
      const mm = mergePrefsIntoPayload(innerAction, innerPayload);
      return mm === innerPayload ? item : Object.assign({}, item, { payload: mm });
    });
  }
  return merged;
}

function validateExecutePayload(action, payload, caps, state) {
  const p = payload || {};
  switch (action) {
    case 'create_node': {
      assertCreatableType(p.type);
      assertPublicSettings(p.settings);
      break;
    }
    case 'update_node':
      assertNodeId(p.nodeId);
      assertPublicSettings(p.settings);
      break;
    case 'connect_nodes':
      assertNodeId(p.from);
      assertNodeId(p.to);
      if (caps) {
        const fromNode = getNode(state, p.from);
        const toNode = getNode(state, p.to);
        if (fromNode && toNode && !isConnectionAllowed(caps, fromNode.type, toNode.type)) {
          throw new AgentError('连线规则不允许：' + fromNode.type + ' → ' + toNode.type + '（请先读 capabilities 或换正确的目标节点）');
        }
      }
      break;
    case 'connect_multi_refs':
      assertNodeId(p.to);
      if (!Array.isArray(p.fromNodes) || !p.fromNodes.length) {
        throw new AgentError('connect_multi_refs 需要 fromNodes 数组');
      }
      break;
    case 'run_generation':
    case 'delete_node':
    case 'select_node':
      assertNodeId(p.nodeId);
      break;
    case 'create_image_series':
      assertNodeId(p.referenceNodeId);
      assertPromptsList(p.prompts);
      break;
    case 'batch_actions':
      if (!Array.isArray(p.actions) || !p.actions.length) {
        throw new AgentError('batch_actions 需要 actions 数组');
      }
      if (p.actions.length > 32) throw new AgentError('batch_actions 最多 32 条');
      break;
    case 'cleanup_orphan_nodes':
      break;
    default:
      assertActionAllowed(action);
  }
}



/* ---------------- 工具分发 ---------------- */

async function dispatchTool(name, args, ctx, opts) {
  const mode = opts.mode;
  const bridge = opts.bridge;
  const caps = opts.caps;
  const yes = opts.yes;
  const dryRun = opts.dryRun;
  const onStep = opts.onStep;
  const p = args || {};
  switch (name) {
    case 'read_state': {
      const cliArgs = ['state', '--json'];
      if (p.scope === 'selection') cliArgs.push('--scope', 'selection');
      else if (p.scope === 'viewport') cliArgs.push('--scope', 'viewport');
      else if (p.scope === 'lineage' && p.nodeIds && p.nodeIds.length) cliArgs.push('--scope', 'lineage', String(p.nodeIds[0]));
      else if (p.scope === 'all') cliArgs.push('--scope', 'all');
      else if (Array.isArray(p.nodeIds) && p.nodeIds.length) {
        for (const id of p.nodeIds) cliArgs.push('--node-ids', String(id));
      }
      const r = await execCli(cliArgs, { timeoutMs: 60000 });
      const out = (r && r.data) ? r.data : {};
      if (!p.includeConnections) {
        delete out.connections;
        if (out.projectIntelligence) delete out.projectIntelligence;
      }
      out.cliCommand = 'qiaodoumay ' + cliArgs.join(' ');
      ctx.stateCache = out;
      return out;
    }
    case 'find_nodes': {
      const cliArgs = ['find', String(p.query || '')];
      for (const t of p.types || []) cliArgs.push('--type', String(t));
      if (p.limit) cliArgs.push('--limit', String(p.limit));
      const r = await execCli(cliArgs, { timeoutMs: 60000 });
      const out = (r && r.data && r.data.count !== undefined) ? r.data : { count: 0, matches: [] };
      out.cliCommand = 'qiaodoumay ' + cliArgs.join(' ');
      return out;
    }
    case 'list_models': {
      const media = String(p.mediaType || 'all').toLowerCase();
      const cliArgs = ['models', '--media', media, '--json'];
      const r = await execCli(cliArgs, { timeoutMs: 60000 });
      const out = (r && r.data && Array.isArray(r.data.models)) ? r.data : { count: 0, models: [] };
      out.cliCommand = 'qiaodoumay ' + cliArgs.join(' ');
      return out;
    }
    case 'get_workflow_hint': {
      const cliArgs = ['schema', String(p.workflowId || ''), '--json'];
      const r = await execCli(cliArgs, { timeoutMs: 60000 }).catch(function () { return null; });
      const out = (r && r.data && r.data.hint) ? r.data.hint : { ok: false, error: '未找到工作流：' + (p.workflowId || '') };
      out.cliCommand = 'qiaodoumay ' + cliArgs.join(' ');
      return out;
    }
    case 'get_project_report': {
      const state = await ctx.refreshState();
      const nodes = state.nodes || [];
      const byType = {};
      for (const n of nodes) byType[n.type] = (byType[n.type] || 0) + 1;
      return {
        projectName: state.projectName || '未命名项目',
        phase: state.projectIntelligence ? state.projectIntelligence.phase : null,
        summary: state.projectIntelligence ? state.projectIntelligence.summary : null,
        nodeCount: nodes.length,
        byType,
        generationTasks: state.generationTasks || [],
        recentChanges: (state.recentChanges || []).slice(0, 8),
        risks: []
          .concat(nodes.filter(function (n) { return n.errorMsg; }).map(function (n) {
            return { type: 'error', node: n.nodeName || n.id, detail: n.errorMsg };
          }))
          .concat(nodes.filter(function (n) { return n.isOrphanRef; }).map(function (n) {
            return { type: 'orphanRef', node: n.nodeName || n.id };
          })),
      };
    }

    case 'upsert_creative_project_plan': {
      if (!p.goal || !p.styleBible || !p.styleBible.summary || !Array.isArray(p.tasks) || !p.tasks.length) {
        throw new AgentError('upsert_creative_project_plan 需要 goal、styleBible.summary、tasks[]');
      }
      ctx.plan = {
        name: p.name || '',
        goal: p.goal,
        styleBible: p.styleBible,
        tasks: p.tasks.map(function (t) { return Object.assign({}, t, { status: 'pending' }); }),
        updatedAt: Date.now(),
      };
      saveLastPlan(Object.assign({ kind: 'creative_project' }, ctx.plan));
      return {
        ok: true,
        planId: 'plan-' + ctx.plan.updatedAt,
        taskCount: ctx.plan.tasks.length,
        tasks: ctx.plan.tasks.map(function (t) { return { id: t.id, title: t.title, status: t.status }; }),
      };
    }
    case 'advance_creative_project_task': {
      if (!ctx.plan) throw new AgentError('还没有创作计划，请先 upsert_creative_project_plan');
      const task = ctx.plan.tasks.find(function (t) { return t.id === p.taskId; });
      if (!task) throw new AgentError('计划中不存在任务：' + p.taskId);
      if (p.status) task.status = p.status;
      if (p.note) task.note = p.note;
      if (Array.isArray(p.generationNodeIds)) task.generationNodeIds = p.generationNodeIds;
      saveLastPlan(Object.assign({ kind: 'creative_project' }, ctx.plan));
      return { ok: true, taskId: task.id, status: task.status, generationNodeIds: task.generationNodeIds || [] };
    }
    case 'load_skill': {
      const found = findSkill(p.name || p.skillId);
      if (!found) {
        return { ok: false, error: '未找到 Skill：' + (p.name || p.skillId) + '（可试仓库 skills/、.cursor/skills/、~/.qiaodoumay/skills/）' };
      }
      return {
        ok: true,
        name: found.name,
        path: found.path,
        content: Array.from(found.content).slice(0, MAX_SKILL_CONTENT_CHARS).join(''),
      };
    }
    case 'set_gen_prefs': {
      const next = saveGenPrefs({
        model: p.model,
        ratio: p.ratio,
        resolution: p.resolution,
        batchCount: p.batchCount,
        duration: p.duration,
        platformGroup: p.platformGroup,
      });
      return { ok: true, prefs: next };
    }
    case 'get_gen_prefs': {
      return { ok: true, prefs: loadGenPrefs() };
    }
    case 'ask_user': {
      return askUserChoice({ question: p.question, choices: p.choices });
    }

    case 'execute_action': {
      if (mode !== 'agent') {
        throw new AgentError('计划模式禁止写操作');
      }
      const action = p.action;
      let payload = mergePrefsIntoPayload(action, p.payload || {});
      // 画布规则：gen-image 最多 maxReferenceIncoming（默认 4）条入线，超出会「未能触发生成」，按优先级截断
      if ((action === 'connect_multi_refs' || action === 'connect_nodes') && caps) {
        const to = String(payload.to || payload.nodeId || '');
        const toNode = getNode(ctx.stateCache, to);
        const rule = toNode ? connectionRule(caps, toNode.type) : null;
        const cap = (rule && rule.maxReferenceIncoming) || 4;
        if (action === 'connect_multi_refs' && Array.isArray(payload.fromNodes) && payload.fromNodes.length > cap) {
          payload = Object.assign({}, payload, { fromNodes: payload.fromNodes.slice(0, cap) });
        }
      }
      validateExecutePayload(action, payload, caps, ctx.stateCache);
      const envelope = buildEnvelope(action, payload);
      const isGenerationWrite =
        action === 'run_generation' ||
        action === 'create_image_series' ||
        (action === 'batch_actions' &&
          (payload.actions || []).some(function (a) {
            return a && (a.action === 'run_generation' || a.action === 'create_image_series');
          }));

      if (!ctx.planApproved) {
        await confirmOrAbort('Agent 将修改画布，确认执行计划？', { yes, dryRun });
        ctx.planApproved = true;
      }
      if (ctx.directionGate && !ctx.approved && isGenerationWrite) {
        await confirmOrAbort('设计方向尚未确认，是否按当前理解直接生成？', { yes, dryRun });
        ctx.approved = true;
      }

      const destructive = action === 'delete_node' || action === 'cleanup_orphan_nodes';
      const batchDestructive =
        action === 'batch_actions' &&
        (payload.actions || []).some(function (a) {
          return a && (a.action === 'delete_node' || a.action === 'cleanup_orphan_nodes');
        });
      if (destructive || batchDestructive) {
        const label = destructive
          ? '执行 ' + action + '（' + (payload.nodeId || payload.nodeIds || '多个节点') + '）'
          : '执行 batch_actions（含删除/清理）';
        await confirmOrAbort(label, { yes, dryRun });
      }
      const cliArgs = actionToCliArgs(action, payload);
      const cliDisplay = cliArgs
        .map(function (a) { return /qdm-.*\.json$/.test(a) ? '<json>' : (a.indexOf(' ') !== -1 ? JSON.stringify(a) : a); })
        .join(' ');
      const cliCommand = 'qiaodoumay ' + cliDisplay;
      if (onStep) onStep({ kind: 'action', action, envelope, cliCommand: cliCommand });
      if (dryRun) {
        for (const a of cliArgs) if (/qdm-.*\.json$/.test(a)) removeTempFile(a);
        return { ok: true, dryRun: true, action, envelope, cliCommand: cliCommand };
      }
      let result = null;
      try {
        result = await execCli(cliArgs.concat(yes ? ['--yes'] : []), { timeoutMs: 180000 });
      } finally {
        for (const a of cliArgs) if (/qdm-.*\.json$/.test(a)) removeTempFile(a);
      }
      if (!result || result.ok === false) {
        return { ok: false, action: action, error: (result && result.error) || 'CLI 返回失败', response: result, cliCommand: cliCommand };
      }
      await ctx.refreshState();
      return {
        ok: true,
        action: action,
        response: result.data !== undefined ? result.data : result,
        nodeId: (result.data && result.data.nodeId) || payload.nodeId || null,
        cliCommand: cliCommand,
      };
    }
    default:
      throw new AgentError('未知工具：' + name);
  }
}


/* ---------------- 主循环 ---------------- */

export async function runAgent(opts) {
  const userRequest = opts.userRequest;
  const mode = opts.mode || 'agent';
  const bridge = opts.bridge;
  const caps = opts.caps;
  const state = opts.state;
  const llm = opts.llm;
  const yes = Boolean(opts.yes);
  const dryRun = Boolean(opts.dryRun);
  const maxRounds = opts.maxRounds || MAX_ROUNDS_DEFAULT;
  const onStep = opts.onStep;
  const usePlan = opts.usePlan;

  if (!llm || !llm.apiKey) {
    throw new AgentError(
      '智能模式需要 LLM 配置：请运行 qiaodoumay llm-config 或设置 QDMY_LLM_API_KEY / QDMY_LLM_BASE_URL / QDMY_LLM_MODEL',
    );
  }
  if (!caps || caps.ok === false) {
    throw new AgentError('无法获取画布能力（请确认画布桌面端已启动，且已运行 qiaodoumay link）');
  }

  const chatImageCount = (state && state.nodes ? state.nodes : []).filter(function (n) {
    return (n.type === 'input-image' || n.type === 'preview') && (n.hasMedia || n.referenceAssetId);
  }).length;
  const intentBlock = summarizeIntent(userRequest, chatImageCount);
  const batchInfo = detectBatchTaskIntent(userRequest, chatImageCount);
  const expectedMin = batchInfo && batchInfo.minExpected > 1 ? batchInfo.minExpected : 1;
  const directionGate = requiresRedesignDirectionGate(userRequest);
  const approved = yes || isRedesignExecutionApproved(userRequest);

  const ctx = {
    stateCache: state,
    plan: null,
    planApproved: yes,
    directionGate: directionGate,
    approved: approved,
    async refreshState() {
      try {
        const r = await execCli(['state', '--json'], { timeoutMs: 60000 });
        if (r && r.data) this.stateCache = r.data;
      } catch {
        // 保留旧快照
      }
      return this.stateCache;
    },
  };

  const messages = [
    {
      role: 'system',
      content: buildSystemPrompt({
        mode: mode,
        caps: caps,
        state: state,
        userRequest: userRequest,
        intentBlock: intentBlock,
        prefsBlock: prefsBlockText(),
        usePlan: usePlan,
      }),
    },
    { role: 'user', content: userRequest || '请帮我看看当前画布并给出建议' },
  ];
  const tools = buildToolDefinitions(mode);
  const actionsTaken = [];
  let repairRounds = 0;


  for (let round = 0; round < maxRounds; round++) {
    const res = await chatCompletions({
      baseUrl: llm.baseUrl,
      apiKey: llm.apiKey,
      model: llm.model,
      messages: messages,
      tools: tools,
      temperature: 0.3,
    });
    const msg = res.message || {};
    if (!Array.isArray(msg.tool_calls) || msg.tool_calls.length === 0) {
      if (mode === 'agent' && !dryRun && repairRounds < MAX_AUTO_REPAIR_ROUNDS) {
        const report = verifyAgainstGoal(ctx.stateCache, userRequest, { expectedMin: expectedMin });
        const problem =
          report.errors.length > 0 ||
          report.quantityOk === false ||
          (actionsTaken.length > 0 && report.matched.length === 0);
        if (problem) {
          repairRounds += 1;
          messages.push({
            role: 'user',
            content:
              '【执行后校验未通过】' +
              JSON.stringify(report) +
              '\n请检查并修复：重试失败/遗漏的动作、纠正错误，然后总结。不要重复已经成功的操作。',
          });
          continue;
        }
      }
      return {
        ok: true,
        mode: mode,
        answer: msg.content || '',
        rounds: round + 1,
        actionsTaken: actionsTaken,
        plan: ctx.plan,
        prefs: loadGenPrefs(),
        usage: res.usage || null,
        dryRun: dryRun,
        report: verifyAgainstGoal(ctx.stateCache, userRequest, { expectedMin: expectedMin }),
      };
    }
    messages.push(msg);
    for (const tc of msg.tool_calls) {
      const name = tc.function ? tc.function.name : '';
      let args = {};
      try {
        args = JSON.parse(tc.function ? tc.function.arguments || '{}' : '{}');
      } catch {
        args = { _parseError: String(tc.function ? tc.function.arguments || '' : '').slice(0, 200) };
      }
      let out;
      try {
        out = await dispatchTool(name, args, ctx, { mode, bridge, caps, yes, dryRun, onStep });
        if (name === 'execute_action' && out && !out.dryRun) {
          actionsTaken.push({ action: out.action, nodeId: out.nodeId || null, ok: out.ok !== false });
        }
      } catch (err) {
        out = {
          ok: false,
          error: err.message,
          code: err.code,
          hint:
            err.code === 'NEEDS_CONFIRM'
              ? '需要用户确认后重试（可加 --yes 自动确认）'
              : err.code === 'CANCELLED'
                ? '用户取消了该操作'
                : undefined,
        };
      }
      if (onStep && name !== 'execute_action') {
        onStep({ kind: 'tool', name, args, ok: out && out.ok !== false, error: out && out.error, cliCommand: out && out.cliCommand });
      }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: toolResultText(out) });
    }
  }
  throw new AgentError('超过 ' + maxRounds + ' 轮工具循环仍未结束，已停止');
}


/** 简单执行后校验：按关键词匹配节点 + 生成状态 + 异常 + 孤立参考；expectedMin>=2 时校验产出数量 */
export function verifyAgainstGoal(state, goal, opts) {
  const expectedMin = opts && opts.expectedMin ? opts.expectedMin : 1;
  const nodes = state && state.nodes ? state.nodes : [];
  const keywords = String(goal || '')
    .split(/[，。；、,;.\s]+/)
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length >= 2; });
  const matched = [];
  for (const n of nodes) {
    const hay = [n.nodeName || '', n.promptPreview || '', n.textPreview || '', n.type || '']
      .join(' ')
      .toLowerCase();
    const hits = keywords.filter(function (k) { return hay.includes(k.toLowerCase()); });
    if (hits.length) matched.push({ nodeId: n.id, type: n.type, nodeName: n.nodeName, hits: hits });
  }
  const generating = nodes.filter(function (n) { return n.isGenerating; });
  const errors = nodes.filter(function (n) { return n.errorMsg; });
  const orphans = nodes.filter(function (n) { return n.isOrphanRef; });
  const genMatches = matched.filter(function (m) { return m.type === 'gen-image'; });
  const activeGenCount = nodes.filter(function (n) {
    return n.type === 'gen-image' && (n.isGenerating || n.hasOutput);
  }).length;
  const quantityOk = !(expectedMin >= 2 && activeGenCount < expectedMin);
  return {
    nodeCount: nodes.length,
    expectedMin: expectedMin,
    activeGenCount: activeGenCount,
    quantityOk: quantityOk,
    matched: matched,
    genMatches: genMatches,
    generating: generating.map(function (n) { return n.nodeName || n.id; }),
    errors: errors.map(function (n) { return { node: n.nodeName || n.id, error: n.errorMsg }; }),
    orphans: orphans.map(function (n) { return n.nodeName || n.id; }),
    ok: errors.length === 0 && quantityOk,
  };
}

export { digestCapabilities, LlmError };

