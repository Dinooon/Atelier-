/**
 * 长任务目标（对齐 Harness goal）：跨轮次持久化、自动续跑、blocked 判定。
 * 文件：~/.qiaodoumay/goal.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from './config.mjs';

const GOAL_PATH = path.join(CONFIG_DIR, 'goal.json');

export function setGoal(objective, opts) {
  const maxGoalRounds = opts && opts.maxRounds ? Number(opts.maxRounds) : 10;
  const now = Date.now();
  const goal = {
    id: 'goal-' + now.toString(36),
    objective: String(objective || '').trim(),
    maxGoalRounds,
    rounds: 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastResult: null,
  };
  if (!goal.objective) return null;
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(GOAL_PATH, JSON.stringify(goal, null, 2) + '\n', 'utf8');
  return goal;
}

export function getGoal() {
  try {
    const g = JSON.parse(fs.readFileSync(GOAL_PATH, 'utf8'));
    if (g && g.objective && g.status !== 'complete') return g;
    return null;
  } catch {
    return null;
  }
}

export function updateGoalResult(patch) {
  const g = getGoal();
  if (!g) return null;
  const next = {
    ...g,
    ...patch,
    rounds: (g.rounds || 0) + (patch.roundsIncrement || 0),
    updatedAt: Date.now(),
  };
  if (patch.achieved) next.status = 'complete';
  else if (patch.blocked) next.status = 'blocked';
  else next.status = 'active';
  if (patch.note !== undefined) next.lastResult = { note: patch.note, at: next.updatedAt };
  fs.writeFileSync(GOAL_PATH, JSON.stringify(next, null, 2) + '\n', 'utf8');
  return next;
}

export function clearGoal() {
  try {
    fs.unlinkSync(GOAL_PATH);
  } catch {
    /* ignore */
  }
}

export function goalStatusText(g) {
  if (!g) return '暂无进行中的目标';
  const statusMap = { active: '进行中', complete: '已完成', blocked: '受阻' };
  return [
    `目标: ${g.objective}`,
    `状态: ${statusMap[g.status] || g.status}（第 ${g.rounds}/${g.maxGoalRounds} 轮）`,
    g.lastResult ? `最近结果: ${g.lastResult.note || ''}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}
