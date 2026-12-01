import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findNodes, getNode, lineage, compactState, summarizeState } from '../lib/state.mjs';

const STATE = {
  ok: true,
  version: 1,
  projectName: '测试项目',
  nodes: [
    { id: 'n1', type: 'input-image', nodeName: 'logo', x: 0, y: 0, hasMedia: true, isOrphanRef: false, promptPreview: '' },
    { id: 'n2', type: 'gen-image', nodeName: '主图', x: 100, y: 100, isGenerating: true, promptPreview: '一只红色狐狸', model: 'nano-banana' },
    { id: 'n3', type: 'input-image', nodeName: '风格参考', x: 0, y: 200, isOrphanRef: true },
  ],
  connections: [
    { id: 'c1', from: 'n1', to: 'n2' },
    { id: 'c2', from: 'n3', to: 'n2', referenceRole: 'style' },
  ],
  visibleModels: [{ id: 'nano-banana', type: 'Image', modelName: 'nano-banana' }],
};

test('findNodes 按名称/提示词搜索', () => {
  assert.equal(findNodes(STATE, { query: 'logo' })[0].id, 'n1');
  assert.equal(findNodes(STATE, { query: '狐狸' })[0].id, 'n2');
  assert.equal(findNodes(STATE, { query: '不存在' }).length, 0);
  const byType = findNodes(STATE, { query: '', types: ['input-image'] });
  assert.equal(byType.length, 2);
});

test('getNode 返回节点或 null', () => {
  assert.equal(getNode(STATE, 'n2').nodeName, '主图');
  assert.equal(getNode(STATE, 'nope'), null);
});

test('lineage 返回上下游与连线', () => {
  const l = lineage(STATE, 'n2', 2);
  assert.equal(l.node.id, 'n2');
  assert.equal(l.connections.length, 2);
  const names = l.lineage.map((n) => n.id).sort();
  assert.deepEqual(names, ['n1', 'n3']);
  assert.ok(l.connections.some((c) => c.direction === 'in' && c.referenceRole === 'style'));
});

test('compactState 过滤与字段白名单', () => {
  const c = compactState(STATE, { filters: { type: 'input-image' } });
  assert.equal(c.nodeCount, 3);
  assert.equal(c.nodes.length, 2);
  assert.ok(c.nodes.every((n) => n.id !== 'n2'));
  assert.ok(!('settings' in c.nodes[0]));
  const orphan = compactState(STATE, { filters: { onlyOrphan: true } });
  assert.equal(orphan.nodes.length, 1);
  assert.equal(orphan.nodes[0].id, 'n3');
});

test('summarizeState 包含类型分布与生成中信息', () => {
  const s = summarizeState(STATE);
  assert.match(s, /input-image×2/);
  assert.match(s, /gen-image×1/);
  assert.match(s, /生成中/);
  assert.match(s, /孤立参考图/);
});
