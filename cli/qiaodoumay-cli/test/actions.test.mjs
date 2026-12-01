import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_ACTIONS, CREATABLE_TYPES,
  createNode, updateNode, connectNodes, connectMultiRefs,
  runGeneration, deleteNode, selectNode, batchActions,
  createImageSeries, buildEnvelope, ActionError,
} from '../lib/actions.mjs';

test('ALLOWED_ACTIONS 覆盖桥接白名单', () => {
  for (const a of ['create_node','update_node','connect_nodes','connect_multi_refs','select_node','run_generation','delete_node','cleanup_orphan_nodes','batch_actions','create_image_series']) {
    assert.ok(ALLOWED_ACTIONS.includes(a), a);
  }
});

test('create_node 生成正确信封且业务字段在 payload 内', () => {
  const e = createNode({
    type: 'gen-image',
    nodeName: '测试图',
    prompt: '一只猫',
    x: 100, y: 200, width: 400, height: 300,
    settings: { model: 'nano-banana', ratio: '16:9' },
  });
  assert.equal(e.action, 'create_node');
  assert.equal(e.payload.type, 'gen-image');
  assert.equal(e.payload.prompt, '一只猫');
  assert.equal(e.payload.settings.model, 'nano-banana');
  assert.equal(e.payload.nodeName, '测试图');
  assert.equal(e.payload.x, 100);
});

test('create_node 拒绝不可创建类型与私有 settings', () => {
  assert.throws(() => createNode({ type: 'video-input' }), ActionError);
  assert.throws(() => createNode({ type: 'gen-image', settings: { apiKey: 'x' } }), ActionError);
  assert.throws(() => createNode({ type: 'gen-image', settings: { _hidden: true } }), ActionError);
});

test('create_node 可创建类型齐全', () => {
  for (const t of ['input-image','text-node','gen-image','gen-video','preview','custom-agent']) {
    assert.ok(CREATABLE_TYPES.includes(t));
  }
});

test('update_node / run / delete / select 需要 nodeId', () => {
  assert.throws(() => updateNode({}), ActionError);
  assert.throws(() => runGeneration({}), ActionError);
  assert.throws(() => deleteNode({}), ActionError);
  assert.throws(() => selectNode({}), ActionError);
  const e = updateNode({ nodeId: 'n1', prompt: '新提示词', settings: { model: 'nano-banana' } });
  assert.equal(e.action, 'update_node');
  assert.equal(e.payload.nodeId, 'n1');
  const run = runGeneration({ nodeId: 'n1', prompt: '完整提示词' });
  assert.deepEqual(run.payload, { nodeId: 'n1', prompt: '完整提示词' });
});

test('connect_nodes / connect_multi_refs 信封正确', () => {
  const c = connectNodes({ from: 'a', to: 'b', referenceRole: 'style' });
  assert.equal(c.action, 'connect_nodes');
  assert.deepEqual(c.payload, { from: 'a', to: 'b', referenceRole: 'style' });
  const m = connectMultiRefs({ to: 'b', fromNodes: ['a1', 'a2'] });
  assert.equal(m.action, 'connect_multi_refs');
  assert.deepEqual(m.payload.fromNodes, ['a1', 'a2']);
  assert.throws(() => connectMultiRefs({ to: 'b', fromNodes: [] }), ActionError);
});

test('create_image_series 校验 referenceNodeId 与 prompts', () => {
  assert.throws(() => createImageSeries({ referenceNodeId: '', prompts: ['x'] }), ActionError);
  assert.throws(() => createImageSeries({ referenceNodeId: 'r1', prompts: [] }), ActionError);
  const e = createImageSeries({
    referenceNodeId: 'r1',
    prompts: ['第一张', { prompt: '第二张', nodeName: '图2' }],
    model: 'nano-banana',
    ratio: '16:9',
    resolution: '1K',
  });
  assert.equal(e.action, 'create_image_series');
  assert.equal(e.payload.referenceNodeId, 'r1');
  assert.equal(e.payload.prompts.length, 2);
  assert.equal(e.payload.prompts[0].prompt, '第一张');
  assert.equal(e.payload.prompts[1].nodeName, '图2');
});

test('batch_actions 限制 32 条', () => {
  assert.throws(() => batchActions({ actions: [] }), ActionError);
  assert.throws(() => batchActions({ actions: Array.from({ length: 33 }, () => ({ action: 'create_node' })) }), ActionError);
  const e = batchActions({ actions: [{ action: 'create_node', payload: { type: 'text-node' } }] });
  assert.equal(e.action, 'batch_actions');
});

test('buildEnvelope 拒绝白名单外动作', () => {
  assert.throws(() => buildEnvelope('evil_action', {}), ActionError);
});
