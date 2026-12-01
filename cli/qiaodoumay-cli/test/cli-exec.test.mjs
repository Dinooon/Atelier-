import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  actionToCliArgs,
  formatCliCommand,
  execCli,
  makeTempJsonFile,
  removeTempFile,
} from '../lib/cli-exec.mjs';

test('actionToCliArgs：create_node 映射到 qiaodoumay create', () => {
  const args = actionToCliArgs('create_node', {
    type: 'gen-image',
    nodeName: '主图',
    prompt: '一只猫',
    x: 100, y: 200,
    settings: { model: 'nano-banana', ratio: '16:9' },
  });
  assert.equal(args[0], 'create');
  assert.equal(args[1], 'gen-image');
  assert.ok(args.includes('--name'));
  assert.ok(args.includes('主图'));
  assert.ok(args.includes('--prompt'));
  assert.ok(args.includes('--model'));
  assert.ok(args.includes('--ratio'));
  assert.ok(args.some((a) => a.endsWith('.json') && a.includes('qdm-')));
  // 清理临时文件
  for (const a of args) if (a.endsWith('.json') && a.includes('qdm-')) removeTempFile(a);
});

test('actionToCliArgs：run / connect / connect-multi / series 映射', () => {
  assert.deepEqual(actionToCliArgs('run_generation', { nodeId: 'n1' }), ['run', 'n1', '--json']);
  assert.deepEqual(
    actionToCliArgs('run_generation', { nodeId: 'n1', text: '完整提示词' }),
    ['run', 'n1', '--prompt', '完整提示词', '--json'],
  );
  const c = actionToCliArgs('connect_nodes', { from: 'a', to: 'b', referenceRole: 'style' });
  assert.deepEqual(c.slice(0, 4), ['connect', 'a', 'b', '--role']);
  const m = actionToCliArgs('connect_multi_refs', { to: 'b', fromNodes: ['a1', 'a2'] });
  assert.deepEqual(m.slice(0, 4), ['connect-multi', '--to', 'b', '--from']);
  const s = actionToCliArgs('create_image_series', {
    referenceNodeId: 'r1',
    prompts: ['图1', '图2'],
    model: 'nano-banana',
  });
  assert.equal(s[0], 'series');
  assert.ok(s.includes('--reference'));
  assert.ok(s.includes('r1'));
  assert.ok(s.some((a) => a.endsWith('.json') && a.includes('qdm-')));
  for (const a of s) if (a.endsWith('.json') && a.includes('qdm-')) removeTempFile(a);
});

test('actionToCliArgs：delete/cleanup/batch 映射', () => {
  assert.deepEqual(actionToCliArgs('delete_node', { nodeId: 'n9' }), ['delete', 'n9', '--json']);
  const c = actionToCliArgs('cleanup_orphan_nodes', { nodeIds: ['x1'] });
  assert.equal(c[0], 'cleanup');
  const b = actionToCliArgs('batch_actions', { actions: [{ action: 'create_node', payload: { type: 'text-node' } }] });
  assert.equal(b[0], 'batch');
  assert.ok(b[1].endsWith('.json'));
  removeTempFile(b[1]);
});

test('formatCliCommand：临时文件显示为 <json>', () => {
  const cmd = formatCliCommand('create_image_series', {
    referenceNodeId: 'r1',
    prompts: ['图1'],
  });
  assert.match(cmd, /^qiaodoumay series --reference r1/);
  assert.match(cmd, /<json>/);
});

test('makeTempJsonFile / removeTempFile', () => {
  const f = makeTempJsonFile({ a: 1 });
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).a, 1);
  removeTempFile(f);
  assert.equal(fs.existsSync(f), false);
});

test('execCli 真实调用 CLI（version）', async () => {
  const r = await execCli(['version', '--json'], { timeoutMs: 30000 });
  assert.equal(r.ok, true);
  assert.equal(r.data.name, 'qiaodoumay-cli');
  assert.equal(r.data.version, '0.1.0');
});
