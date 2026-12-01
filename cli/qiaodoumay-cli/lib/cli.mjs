/**
 * CLI 入口：解析参数 → 分发命令 → 输出
 */
import { parseArgs } from './args.mjs';
import { printResult } from './output.mjs';
import { loadConfig } from './config.mjs';
import { findCommand, runCommand, CommandError } from './commands.mjs';

export async function runCli(argv) {
  const { positionals, flags } = parseArgs(argv);

  if (flags.help || flags.h) {
    flags.json = false;
    const help = await runCommand('help', { positionals, flags });
    printResult(help, flags);
    return;
  }
  if (flags.version) {
    const v = await runCommand('version', { positionals, flags });
    printResult(v, flags);
    return;
  }

  const name = positionals[0];
  if (!name) {
    const help = await runCommand('help', { positionals: [], flags });
    printResult(help, { json: false });
    return;
  }

  const cmd = findCommand(name);
  if (!cmd) {
    throw new CommandError('未知命令：' + name + '（运行 qiaodoumay help 查看全部命令）');
  }

  const config = loadConfig();
  const ctx = {
    positionals: positionals.slice(1),
    flags,
    config,
    dryRun: Boolean(flags['dry-run']),
    yes: Boolean(flags.yes || flags.y) || config.autoConfirm,
    json: Boolean(flags.json || flags.j),
  };

  const result = await runCommand(name, ctx);
  printResult(result, flags);
}
