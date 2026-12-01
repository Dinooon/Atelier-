#!/usr/bin/env node
import { runCli } from '../lib/cli.mjs';

runCli(process.argv.slice(2)).catch((err) => {
  const msg = err && err.message ? err.message : String(err);
  process.stderr.write('qiaodoumay: ' + msg + '\n');
  process.exitCode = 1;
});
