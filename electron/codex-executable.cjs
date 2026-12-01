const { existsSync, readdirSync, statSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

let storeDesktopCodex;

function resolveStoreDesktopCodex() {
  if (storeDesktopCodex !== undefined) return storeDesktopCodex;
  storeDesktopCodex = null;
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot) return null;
  const powershell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    const installLocation = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); ' +
      'Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation'], {
      encoding: 'utf8', windowsHide: true, timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    if (!path.isAbsolute(installLocation)) return null;
    const executable = path.join(installLocation, 'app', 'resources', 'codex.exe');
    if (existsSync(executable)) storeDesktopCodex = executable;
  } catch {
    // Keep the existing cached and bundled fallbacks on systems without AppX support.
  }
  return storeDesktopCodex;
}

function resolveChatCodexPath() {
  const windows = process.platform === 'win32';
  const executable = windows ? 'codex.exe' : 'codex';
  const desktopBin = windows && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin') : null;
  const installed = (process.env.PATH || '').split(path.delimiter).filter(Boolean).map(dir => path.join(dir, executable)).find(p => existsSync(p));
  const installedIsDesktopCache = installed && desktopBin &&
    path.resolve(installed).toLowerCase().startsWith(path.resolve(desktopBin).toLowerCase() + path.sep);
  if (installed && !installedIsDesktopCache) return installed;
  const store = windows ? resolveStoreDesktopCodex() : null;
  if (store) return store;
  if (installed) return installed;
  // Desktop launches do not necessarily inherit the Codex CLI PATH.
  if (desktopBin) {
    if (existsSync(desktopBin)) {
      const candidates = readdirSync(desktopBin, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
        .map(entry => path.join(desktopBin, entry.name, executable))
        .filter(file => existsSync(file) && statSync(file).isFile())
        .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
      if (candidates.length) return candidates[0];
    }
  }
  const triples = { win32: { x64: 'x86_64-pc-windows-msvc', arm64: 'aarch64-pc-windows-msvc' }, darwin: { x64: 'x86_64-apple-darwin', arm64: 'aarch64-apple-darwin' }, linux: { x64: 'x86_64-unknown-linux-musl', arm64: 'aarch64-unknown-linux-musl' } };
  const pkg = require.resolve(`@openai/codex-${process.platform}-${process.arch}/package.json`);
  const exe = path.join(path.dirname(pkg), 'vendor', triples[process.platform]?.[process.arch] || '', 'bin', executable).replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
  if (!existsSync(exe)) throw new Error('未找到 Codex CLI，请检查桌面端安装');
  return exe;
}
module.exports = { resolveChatCodexPath };
