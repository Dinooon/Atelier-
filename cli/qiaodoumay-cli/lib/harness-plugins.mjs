import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = path.join(process.env.LOCALAPPDATA || os.homedir(), 'qiaodoumayi', 'harness-plugins');
const uuid = /^[a-f0-9-]{36}$/i;
export function normalizePluginSource(value) {
    const spec = String(value || '').trim();
    if (path.isAbsolute(spec)) return path.resolve(spec);
    if (/^(?:https:\/\/github\.com\/|github:)?[\w.-]+\/[\w.-]+(?:#[\w./-]+)?$/.test(spec) && !spec.startsWith('@')) return spec.startsWith('https:') || spec.startsWith('github:') ? spec : `github:${spec}`;
    if (/^(?:@[a-z0-9._-]+\/)?[a-z0-9][a-z0-9._-]*(?:@[a-z0-9.*^~<>=| -]+)?$/i.test(spec)) return spec;
    throw new Error('请输入 npm 包名、GitHub 仓库地址或本地绝对目录路径');
}
export function normalizePluginRegistry(value) {
    const url = new URL(value || 'https://registry.npmjs.org');
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('安装源必须是 http/https 地址；凭据请放在本机 .npmrc 中');
    return url.href;
}
async function read(file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } }
async function write(file, data) { const temp = file + '.' + randomUUID() + '.tmp'; await fs.writeFile(temp, JSON.stringify(data, null, 2)); await fs.rename(temp, file); }
function safeChild(root, name) { const value = path.resolve(root, name); if (!value.startsWith(path.resolve(root) + path.sep)) throw new Error('插件文件路径越界'); return value; }
async function stopProcess(child) {
    if (process.platform === 'win32' && child.pid) await new Promise(resolve => { const kill = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }); kill.on('error', resolve); kill.on('exit', resolve); });
    else child.kill('SIGTERM');
}
async function npmCli() {
    const candidates = [process.env.npm_execpath, path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), path.join(process.env.APPDATA || '', 'npm/node_modules/npm/bin/npm-cli.js')].filter(Boolean);
    for (const candidate of candidates) { try { await fs.access(candidate); return candidate; } catch {} }
    throw new Error('未找到 npm，请安装包含 npm 的 Node.js 后重试');
}
async function assertInstallActive(cancelFile) {
    try { await fs.access(cancelFile); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
    throw new Error('已取消安装');
}
async function installPackage(dir, spec, registry, cancelFile, progressFile) {
    const npm = await npmCli();
    await write(path.join(dir, 'package.json'), { private: true, name: 'atelier-harness-plugin-host', version: '1.0.0' });
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [npm, 'install', '--prefix', dir, '--ignore-scripts', '--no-audit', '--no-fund', '--install-links', '--registry', registry, '--', spec], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, npm_config_ignore_scripts: 'true' } });
        let log = '', reason = '';
        const append = data => { log = (log + data.toString()).slice(-24000); void fs.appendFile(progressFile, data).catch(() => {}); };
        child.stdout.on('data', append); child.stderr.on('data', append);
        const timer = setTimeout(() => { reason = '安装超时，已停止'; void stopProcess(child); }, 240000);
        const cancel = setInterval(() => { void fs.access(cancelFile).then(() => { reason = '已取消安装'; return stopProcess(child); }).catch(() => {}); }, 500);
        const cleanup = () => { clearTimeout(timer); clearInterval(cancel); };
        child.on('error', error => { cleanup(); reject(error); });
        child.on('exit', code => { cleanup(); code === 0 && !reason ? resolve(log) : reject(new Error(reason || log || `npm 退出码 ${code}`)); });
    });
}
export function validateHarnessManifest(pkg) {
    const adapter = pkg.atelierHarness;
    if (!adapter) return { compatible: false, reason: pkg.dsh ? '已安装 Cordis 插件包；此包需要 DeepSeek 宿主服务，尚未提供画布运行适配。' : '包内缺少 atelierHarness 运行清单，尚不能在画布会话中启用。', tools: [], instructions: '' };
    if (adapter.version !== 1 || !Array.isArray(adapter.tools) || adapter.tools.length > 64 || typeof adapter.entry !== 'string') throw new Error('atelierHarness 清单无效');
    const names = new Set();
    for (const tool of adapter.tools) {
        if (!/^[a-z][a-z0-9_]{0,63}$/.test(tool.name) || names.has(tool.name) || typeof tool.description !== 'string' || tool.parameters?.type !== 'object') throw new Error('插件工具名称、说明或参数 schema 无效');
        names.add(tool.name);
    }
    return { compatible: true, tools: adapter.tools, entry: adapter.entry, instructions: String(adapter.instructions || '').slice(0, 20000) };
}
async function executePluginCommand(request, storage = base) {
    const { action, scope } = request;
    if (typeof scope !== 'string' || !scope.startsWith('studio-home:') || scope.length > 4000) throw new Error('插件需要绑定首页对话');
    const root = path.join(storage, createHash('sha256').update(scope).digest('hex'));
    await fs.mkdir(root, { recursive: true });
    const id = request.id || randomUUID();
    if (!uuid.test(id)) throw new Error('插件 ID 无效');
    const operationId = request.operationId || id;
    if (!uuid.test(operationId)) throw new Error('插件操作 ID 无效');
    const record = safeChild(root, `${id}.json`), dir = safeChild(root, id), cancel = safeChild(root, `${operationId}.cancel`), progress = safeChild(root, `${operationId}.log`);
    if (action === 'list') {
        const records = await Promise.all((await fs.readdir(root)).filter(name => /^[a-f0-9-]{36}\.json$/i.test(name)).map(name => read(safeChild(root, name))));
        return records.filter(Boolean);
    }
    if (action === 'progress') { try { const value = await fs.readFile(progress, 'utf8'); return value.slice(-24000); } catch { return ''; } }
    if (action === 'cancel') { await fs.writeFile(cancel, 'cancel'); return { cancelled: true }; }
    if (action === 'install' || action === 'update') {
        const previous = action === 'update' ? await read(record) : null;
        if (action === 'update' && !previous) throw new Error('插件不属于当前对话或已移除');
        if (action === 'install' && request.trusted !== true) throw new Error('安装插件前需要确认信任来源');
        const source = normalizePluginSource(previous?.source || request.source), registry = normalizePluginRegistry(previous?.registry || request.registry);
        const installDir = action === 'update' ? safeChild(root, `${id}-${randomUUID()}`) : dir;
        await fs.writeFile(progress, '');
        await fs.mkdir(installDir); // Stage independently; the active record changes only after validation.
        try {
            await assertInstallActive(cancel);
            const log = await installPackage(installDir, source, registry, cancel, progress);
            const host = await read(path.join(installDir, 'package.json'));
            const name = Object.keys(host.dependencies || {})[0];
            if (!name) throw new Error('安装结果没有插件包');
            const packageDir = safeChild(path.join(installDir, 'node_modules'), name);
            const pkg = await read(path.join(packageDir, 'package.json'));
            const manifest = validateHarnessManifest(pkg);
            if (manifest.compatible) await fs.access(safeChild(packageDir, manifest.entry));
            if (previous && previous.compatible && !manifest.compatible) throw new Error('新版本缺少兼容适配，已保留当前版本');
            const { previous: _older, ...rollback } = previous || {};
            const plugin = { id, name: pkg.name, version: pkg.version, source, registry, ...manifest, packageDir, enabled: previous?.enabled === true && manifest.compatible, installedAt: previous?.installedAt || Date.now(), updatedAt: Date.now(), ...(previous ? { previous: rollback } : {}) };
            await assertInstallActive(cancel);
            await write(record, plugin);
            return { plugin, log };
        } catch (error) { await fs.rm(installDir, { recursive: true, force: true }); throw error; }
        finally { await fs.rm(cancel, { force: true }); }
    }
    const plugin = await read(record);
    if (!plugin) throw new Error('插件不属于当前对话或已移除');
    if (action === 'enable') {
        if (request.enabled && !plugin.compatible) throw new Error(plugin.reason);
        plugin.enabled = request.enabled === true; await write(record, plugin); return plugin;
    }
    if (action === 'rollback') {
        if (!plugin.previous) throw new Error('没有可回退的版本');
        const { previous, ...current } = plugin;
        const packageDir = safeChild(root, path.relative(root, previous.packageDir));
        if (previous.compatible) await fs.access(safeChild(packageDir, previous.entry));
        const restored = { ...previous, enabled: plugin.enabled && previous.compatible, previous: current, updatedAt: Date.now() };
        await write(record, restored); return restored;
    }
    if (action === 'remove') {
        const names = (await fs.readdir(root, { withFileTypes: true })).filter(item => item.isDirectory() && (item.name === id || item.name.startsWith(id + '-') && uuid.test(item.name.slice(id.length + 1))));
        for (const item of names) await fs.rm(safeChild(root, item.name), { recursive: true, force: true });
        await fs.rm(record); return { removed: id };
    }
    if (action === 'run') {
        if (!uuid.test(request.jobId || '')) throw new Error('插件执行 ID 无效');
        const stopFile = safeChild(root, `${request.jobId}.cancel`);
        if (!plugin.enabled || !plugin.compatible || !plugin.tools.some(tool => tool.name === request.tool)) throw new Error('插件工具未启用');
        const [, encodedRoot] = scope.split(':');
        const cwd = decodeURIComponent(encodedRoot || '');
        if (!path.isAbsolute(cwd)) throw new Error('插件工作区无效');
        const entry = safeChild(plugin.packageDir, plugin.entry);
        return new Promise((resolve, reject) => {
            const worker = fork(fileURLToPath(new URL('./harness-plugin-worker.mjs', import.meta.url)), [], { cwd, windowsHide: true, silent: true, env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE } });
            let result, error = '', settled = false, terminated = false;
            const timer = setTimeout(() => { terminated = true; error = '插件执行超时'; void stopProcess(worker); }, 60000);
            const cancellation = setInterval(() => { void fs.access(stopFile).then(() => { terminated = true; error = '插件执行已取消'; return stopProcess(worker); }).catch(() => {}); }, 200);
            const cleanup = () => { clearTimeout(timer); clearInterval(cancellation); void fs.rm(stopFile, { force: true }).catch(() => {}); };
            worker.stdout?.resume(); worker.stderr?.on('data', data => { error = (error + data).slice(-4000); });
            worker.on('message', message => { result = message; settled = true; });
            worker.on('error', failure => { cleanup(); reject(failure); });
            worker.on('exit', () => { cleanup(); if (settled && result.ok && !terminated) resolve(result.value); else reject(new Error(result?.error || error || '插件未返回结果')); });
            worker.send({ entry, tool: request.tool, args: request.args, context: { workspaceRoot: cwd, scope } });
        });
    }
    throw new Error('未知插件操作');
}

// Commands run in separate CLI processes; serialize lifecycle changes and tool execution.
export async function harnessPluginCommand(request, storage = base) {
    if (!['install', 'update', 'enable', 'rollback', 'remove', 'run'].includes(request.action)) return executePluginCommand(request, storage);
    if (typeof request.scope !== 'string' || !request.scope.startsWith('studio-home:') || request.scope.length > 4000) throw new Error('插件需要绑定首页对话');
    const id = request.id || randomUUID();
    if (!uuid.test(id)) throw new Error('插件 ID 无效');
    const root = path.join(storage, createHash('sha256').update(request.scope).digest('hex'));
    await fs.mkdir(root, { recursive: true });
    const lock = safeChild(root, `${id}.lock`);
    let handle;
    try { handle = await fs.open(lock, 'wx'); }
    catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const owner = await read(lock).catch(() => null);
        if (!owner?.pid) throw new Error('插件正在处理另一项操作，请稍后重试');
        try { process.kill(owner.pid, 0); throw new Error('插件正在处理另一项操作，请稍后重试'); }
        catch (probe) { if (probe.code !== 'ESRCH') throw probe; }
        await fs.rm(lock); handle = await fs.open(lock, 'wx');
    }
    try { await handle.writeFile(JSON.stringify({ pid: process.pid })); return await executePluginCommand({ ...request, id }, storage); }
    finally { await handle.close(); await fs.rm(lock, { force: true }); }
}
