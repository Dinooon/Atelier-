import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAgainstGoal } from '../lib/agent.mjs';
import { summarizeForPrompt } from '../lib/capabilities.mjs';

const CAPS = {
  ok: true,
  version: '1.2',
  actions: ['create_node', 'run_generation', 'create_image_series'],
  nodes: [
    { type: 'gen-image', label: 'Image Generation', purpose: '生成图片', canCreate: true, canUpdate: true, publicParams: ['prompt', 'model'] },
    { type: 'video-input', label: 'Video Input', purpose: '视频素材', canCreate: false, canUpdate: true, publicParams: [] },
  ],
  connections: [{ from: 'input-image', to: 'gen-image', purpose: 'img2img' }],
  connectionRules: [{ to: 'gen-image', allowedFrom: ['input-image', 'preview', 'text-node'], summary: 'gen-image 参考规则' }],
  generationModes: [{ id: 'text_to_image', name: 'Text to Image', summary: '文生图', nodes: ['text-node', 'gen-image'], actions: ['create_node'] }],
  workflows: [{ id: 'reference_image_series', name: 'Reference Image Batch Series', summary: '批量图生图', steps: ['读 state', 'create_image_series'] }],
  batchExecution: { supportsBatchCreateNodes: true, safeLoopGuidance: ['多图生成首选 create_image_series'] },
  platformGroups: { options: [{ value: 'gemini-t3', label: 'gemini-t3' }] },
  agentTransportPolicy: { mode: 'localBridgeOnly', rules: ['仅使用本地 HTTP 桥接'] },
};

test('summarizeForPrompt 覆盖动作/节点/连线/批量/分组', () => {
  const s = summarizeForPrompt(CAPS);
  assert.match(s, /create_node/);
  assert.match(s, /gen-image/);
  assert.match(s, /input-image.*gen-image/);
  assert.match(s, /create_image_series/);
  assert.match(s, /gemini-t3/);
  assert.match(s, /localBridgeOnly/);
  assert.match(s, /create_node, run_generation, create_image_series/);
});

test('verifyAgainstGoal 关键词匹配与异常统计', () => {
  const state = {
    nodes: [
      { id: 'n1', type: 'gen-image', nodeName: '主图', promptPreview: '一只红色狐狸', errorMsg: '超时' },
      { id: 'n2', type: 'gen-image', nodeName: '主图2', isGenerating: true },
      { id: 'n3', type: 'input-image', nodeName: '多余参考', isOrphanRef: true },
    ],
  };
  const r = verifyAgainstGoal(state, '主图 狐狸');
  assert.equal(r.matched.length, 2);
  assert.equal(r.errors.length, 1);
  assert.equal(r.generating.length, 1);
  assert.equal(r.orphans.length, 1);
  assert.equal(r.ok, false);
});

test('verifyAgainstGoal 数量校验：要 3 张只产出 1 张 → quantityOk=false', () => {
  const state = {
    nodes: [
      { id: 'n1', type: 'input-image', nodeName: '风格参考' },
      { id: 'n2', type: 'gen-image', nodeName: '三合一', promptPreview: '小岛建设 海岛探险 副本作战', isGenerating: true },
    ],
  };
  const r = verifyAgainstGoal(state, '小岛建设 海岛探险 副本作战', { expectedMin: 3 });
  assert.equal(r.matched.length, 1);
  assert.equal(r.activeGenCount, 1);
  assert.equal(r.quantityOk, false);
  assert.equal(r.ok, false);
  // 3 个独立 gen-image 节点时通过
  const okState = { nodes: [1, 2, 3].map((i) => ({ id: 'g' + i, type: 'gen-image', nodeName: '主题' + i, isGenerating: true })) };
  const ok = verifyAgainstGoal(okState, '主题', { expectedMin: 3 });
  assert.equal(ok.quantityOk, true);
  assert.equal(ok.activeGenCount, 3);
});
