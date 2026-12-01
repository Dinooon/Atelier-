import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 用临时配置目录隔离测试（须在任何 qiaodoumay 模块 import 之前设置）
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'qdm-test-'));
process.env.QDMY_CONFIG_DIR = TMP;

const { openSession, listSessions, readSession } = await import('../lib/session.mjs');
const { setGoal, getGoal, updateGoalResult, clearGoal, goalStatusText } = await import('../lib/goal.mjs');
const { withRetry, withTimeout, isRetryableCliError, PipelineError } = await import('../lib/pipeline.mjs');

after(() => {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

test('session：写 JSONL、列表、读取回放', () => {
  const s = openSession({ mode: 'agent', request: '生成3张图' });
  s.write({ type: 'tool', tool: 'execute_action', cliCommand: 'qiaodoumay run n1 --json', ok: true });
  s.write({ type: 'answer', content: '完成' });
  s.write({ type: 'session_end', rounds: 2 });

  const sessions = listSessions();
  const found = sessions.find((x) => x.id === s.id);
  assert.ok(found, 'session 应在列表中');
  assert.equal(found.mode, 'agent');
  assert.equal(found.events, 4);

  const events = readSession(s.id);
  assert.equal(events.length, 4);
  assert.equal(events[1].type, 'tool');
  assert.match(events[1].cliCommand, /qiaodoumay run/);
  assert.equal(events[2].type, 'answer');
  assert.ok(fs.existsSync(s.file));
});

test('goal：set/get/推进/完成/清除 生命周期', () => {
  clearGoal();
  assert.equal(getGoal(), null);

  const g = setGoal('用参考图批量生成4张角色图', { maxRounds: 5 });
  assert.ok(g);
  assert.equal(g.status, 'active');
  assert.equal(getGoal().objective, '用参考图批量生成4张角色图');

  const active = updateGoalResult({ roundsIncrement: 1, achieved: false, note: '已提交2张，继续' });
  assert.equal(active.status, 'active');
  assert.equal(active.rounds, 1);

  const done = updateGoalResult({ roundsIncrement: 1, achieved: true, note: '画布校验通过' });
  assert.equal(done.status, 'complete');
  // 完成后 getGoal 不再返回（视为完成，不再续跑）
  assert.equal(getGoal(), null);

  clearGoal();
  assert.equal(getGoal(), null);
  assert.match(goalStatusText(null), /暂无/);
});

test('pipeline：withRetry 对可重试错误重试后成功', async () => {
  let calls = 0;
  const fn = withRetry(async () => {
    calls += 1;
    if (calls < 2) throw new Error('connection refused: econnrefused');
    return 'ok';
  }, { attempts: 3, delayMs: 1 });
  assert.equal(await fn(), 'ok');
  assert.equal(calls, 2);
});

test('pipeline：不可重试错误不重试；超时生效', async () => {
  let calls = 0;
  const fn = withRetry(async () => {
    calls += 1;
    throw new Error('确定错误');
  }, { attempts: 3, delayMs: 1 });
  await assert.rejects(fn(), /确定错误/);
  assert.equal(calls, 1);

  await assert.rejects(
    withTimeout(new Promise((r) => setTimeout(r, 200)), 20, 'slow'),
    (err) => err instanceof PipelineError && err.code === 'TOOL_TIMEOUT',
  );
});

test('pipeline：可重试错误判定', () => {
  assert.equal(isRetryableCliError(new Error('ECONNRESET')), true);
  assert.equal(isRetryableCliError(new Error('timeout')), true);
  assert.equal(isRetryableCliError(new Error('bad gateway 502')), true);
  assert.equal(isRetryableCliError(new Error('用户取消')), false);
});
