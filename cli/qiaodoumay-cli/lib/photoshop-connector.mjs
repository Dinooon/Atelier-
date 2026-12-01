import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const storage = path.join(process.env.LOCALAPPDATA || os.homedir(), 'qiaodoumayi', 'photoshop-connector');
const uuid = /^[a-f0-9-]{36}$/i;
const runner = fileURLToPath(new URL('./photoshop-connector.ps1', import.meta.url));
const forward = value => value.replace(/\\/g, '/');
async function readJson(file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } }

export function validatePhotoshopRequest(request) {
    if (!request || !['status', 'connect', 'inspect', 'execute', 'preview', 'cancel'].includes(request.action)) throw new Error('未知 Photoshop 操作');
    if (!uuid.test(request.requestId || '')) throw new Error('Photoshop 请求 ID 无效');
    if (['execute', 'preview'].includes(request.action) && (!path.isAbsolute(request.workspaceRoot || '') || !request.workspaceRoot.trim())) throw new Error('请先选择当前对话的工作区');
    if (request.action === 'execute' && (typeof request.code !== 'string' || !request.code.trim() || request.code.length > 60000)) throw new Error('Photoshop 脚本不能为空，且不能超过 60000 字符');
    if (['execute', 'preview'].includes(request.action) && !Number.isInteger(request.documentId)) throw new Error('请先读取 Photoshop 文档，并提供 documentId；新建文档使用 0');
    if (request.documentId != null && (!Number.isInteger(request.documentId) || request.documentId < 0)) throw new Error('Photoshop 文档 ID 无效');
}

// This is an independent Windows COM bridge. No third-party connector code is loaded.
// The JSX runtime is shared with the desktop app (src-tauri/src/photoshop_connector.rs embeds the same file).
const runtime = readFileSync(fileURLToPath(new URL('./photoshop-runtime.jsx', import.meta.url)), 'utf8');
export function photoshopScript(request, resultFile, previewPath = '') {
    const config = JSON.stringify({ action: request.action, code: request.code || '', documentId: request.documentId || 0, workspace: forward(request.workspaceRoot || ''), previewPath: forward(previewPath), resultFile: forward(resultFile) })
        .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return runtime.replace('__ATELIER_CONFIG__', () => config);
}

export async function runPhotoshopCommand(request) {
    validatePhotoshopRequest(request);
    if (process.platform !== 'win32') throw new Error('此 Photoshop 连接器当前支持 Windows 桌面版');
    await fs.mkdir(storage, { recursive: true });
    const job = path.join(storage, request.requestId), receipt = job + '.json', cancel = job + '.cancel';
    if (request.action === 'cancel') { await fs.writeFile(cancel, 'cancel'); return { cancelled: true, note: '已停止等待；已经提交给 Photoshop 的脚本可能仍在执行，请读取文档核对后再操作。' }; }
    const previous = await readJson(receipt);
    if (previous) {
        if (previous.ok === false) throw new Error(previous.error);
        if (request.action === 'preview' && previous.value?.previewPath) previous.preview = { path: previous.value.previewPath, dataUrl: 'data:image/png;base64,' + (await fs.readFile(previous.value.previewPath)).toString('base64') };
        return { ...previous, requestId: request.requestId };
    }
    if (request.workspaceRoot) await fs.access(request.workspaceRoot);
    const lockFile = path.join(storage, 'active.lock');
    let lock;
    if (request.action !== 'status') {
        try { lock = await fs.open(lockFile, 'wx'); }
        catch (error) {
            if (error.code !== 'EEXIST') throw error;
            const owner = await readJson(lockFile);
            if (!owner?.pid) throw new Error('Photoshop 正在处理另一项请求，请稍后再试');
            try { process.kill(owner.pid, 0); throw new Error('Photoshop 正在处理另一项请求，请等待完成'); }
            catch (probe) { if (probe.code !== 'ESRCH') throw probe; }
            if (!await readJson(owner.receipt) && !['connect', 'inspect'].includes(request.action)) throw new Error('上次 Photoshop 操作结果未确认。请重新连接并读取文档，核对后再操作，不要重复提交脚本。');
            await fs.unlink(lockFile); lock = await fs.open(lockFile, 'wx');
        }
        await lock.writeFile(JSON.stringify({ pid: process.pid, receipt }));
    }
    const input = job + '.request.json', script = job + '.jsx';
    let previewPath = '', submitted = false;
    try {
        if (await fs.access(cancel).then(() => true, () => false)) throw new Error('Photoshop 请求在提交前已取消');
        if (request.action === 'preview') {
            const previews = path.join(request.workspaceRoot, '.atelier', 'photoshop');
            await fs.mkdir(previews, { recursive: true }); previewPath = path.join(previews, request.requestId + '.png');
        }
        await fs.writeFile(input, JSON.stringify(request));
        if (request.action !== 'status') await fs.writeFile(script, photoshopScript(request, receipt, previewPath), 'utf8');
        const stdout = await new Promise((resolve, reject) => {
            submitted = true;
            const child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-STA', '-File', runner, '-RequestFile', input, '-ScriptFile', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
            let out = '', err = '', stopped = '';
            child.stdout.on('data', data => { out = (out + data).slice(-100000); });
            child.stderr.on('data', data => { err = (err + data).slice(-8000); });
            const stop = reason => { if (!stopped) { stopped = reason; child.kill(); } };
            const timer = setTimeout(() => stop('Photoshop 执行等待超时'), 120000);
            const cancellation = setInterval(() => { void fs.access(cancel).then(() => stop('已取消等待 Photoshop')).catch(() => {}); }, 200);
            const cleanup = () => { clearTimeout(timer); clearInterval(cancellation); };
            child.on('error', error => { cleanup(); reject(error); });
            child.on('close', code => { cleanup(); if (stopped) reject(new Error(stopped + '；脚本可能仍在 PS 执行，先重新连接并核对文档，勿重复提交。')); else if (code) reject(new Error(err || '无法连接 Photoshop，请确认已安装并启动桌面版')); else resolve(out); });
        });
        const result = request.action === 'status' ? JSON.parse(stdout.trim()) : await readJson(receipt);
        if (!result) throw new Error('Photoshop 未返回执行回执，请核对文档后再继续');
        if (previewPath && result.ok) {
            const bytes = await fs.readFile(previewPath);
            result.preview = { path: previewPath, dataUrl: 'data:image/png;base64,' + bytes.toString('base64') };
        }
        if (result.ok === false) throw new Error(result.error);
        return { ...result, requestId: request.requestId };
    } finally {
        if (lock) {
            await lock.close();
            if (!submitted || await readJson(receipt)) await fs.unlink(lockFile).catch(() => {});
        }
        await Promise.all([input, script, cancel].map(file => fs.unlink(file).catch(() => {})));
    }
}
