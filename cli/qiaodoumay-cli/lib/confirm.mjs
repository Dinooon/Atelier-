/**
 * 交互确认：TTY 下提问，非 TTY 且未 --yes 时抛错（由上层转为"需要用户确认"）
 */
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

export function isTty() {
  return Boolean(input.isTTY && output.isTTY);
}

export async function confirmOrAbort(message, { yes = false, dryRun = false } = {}) {
  if (dryRun) return true; // dry-run 不发真实请求
  if (yes) return true;
  if (!isTty()) {
    const err = new Error(`需要用户确认：${message}（非交互环境请加 --yes）`);
    err.code = 'NEEDS_CONFIRM';
    throw err;
  }
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(message + ' [y/N] ');
    if (/^(y|yes|是|确认|确定)$/i.test(answer.trim())) return true;
    const err = new Error('已取消：' + message);
    err.code = 'CANCELLED';
    throw err;
  } finally {
    rl.close();
  }
}

/** 给 LLM 的 ask_user：TTY 下展示选项，非 TTY 返回需要用户介入 */
export async function askUserChoice({ question, choices }) {
  if (!isTty()) {
    return {
      ok: false,
      needsUser: true,
      question,
      choices: (choices || []).map((c) => ({ id: c.id, label: c.label })),
      message: '需要用户在画布/终端确认后再继续',
    };
  }
  const rl = readline.createInterface({ input, output });
  try {
    output.write(question + '\n');
    (choices || []).forEach((c, i) => output.write(`  ${i + 1}. ${c.label}${c.hint ? '（' + c.hint + '）' : ''}\n`));
    const answer = await rl.question('请输入编号: ');
    const idx = Number(answer.trim()) - 1;
    const chosen = (choices || [])[idx];
    if (!chosen) {
      return { ok: false, error: `无效选择：${answer}`, question, choices };
    }
    return { ok: true, selectedId: chosen.id, label: chosen.label };
  } finally {
    rl.close();
  }
}
