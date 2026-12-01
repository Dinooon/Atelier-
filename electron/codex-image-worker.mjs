import { existsSync } from 'node:fs';
import { mkdir, open, readFile, readdir, realpath, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Codex } from '@openai/codex-sdk';
import { resolveChatCodexPath, runCodexChat } from './codex-chat-worker.mjs';

const RESULT_MARKER = 'QDM_CODEX_RESULT:';
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

async function runCodexLoginStatus(codexPath) {
  if (!codexPath) {
    return { code: null, stdout: '', stderr: '未找到 Codex CLI' };
  }
  return new Promise((resolve) => {
    const child = spawn(codexPath, ['login', 'status'], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout = (stdout + chunk.toString('utf8')).slice(-32_000); });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString('utf8')).slice(-32_000); });
    child.once('error', (error) => resolve({ code: null, stdout, stderr: error.message }));
    child.once('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function probeConnection() {
  const codexPath = resolveChatCodexPath();
  const status = await runCodexLoginStatus(codexPath);
  const combined = `${status.stdout}\n${status.stderr}`.trim();
  const accountConnected = status.code === 0 && /logged in/i.test(combined);
  const authMode = /chatgpt/i.test(combined)
    ? 'ChatGPT'
    : /api\s*key/i.test(combined)
      ? 'API Key'
      : accountConnected
        ? 'Codex'
        : '';
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  const imagegenAvailable = existsSync(path.join(codexHome, 'skills', '.system', 'imagegen', 'SKILL.md'));
  return {
    ok: accountConnected && imagegenAvailable,
    probe: true,
    accountConnected,
    imagegenAvailable,
    authMode,
    message: accountConnected
      ? imagegenAvailable
        ? `${authMode || 'Codex'} 已连接，Codex 生图可用`
        : `${authMode || 'Codex'} 已连接，但生图能力不可用`
      : combined || 'Codex 账号未登录',
  };
}

function extensionForMime(mime = '') {
  const value = String(mime).toLowerCase();
  if (value.includes('jpeg') || value.includes('jpg')) return '.jpg';
  if (value.includes('webp')) return '.webp';
  if (value.includes('gif')) return '.gif';
  if (value.includes('avif')) return '.avif';
  return '.png';
}

function decodeDataUrl(value) {
  const match = String(value || '').match(/^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i);
  if (!match) return null;
  return { mimeType: match[1], bytes: Buffer.from(match[2], 'base64') };
}

function findMediaCandidate(value, seen = new Set()) {
  if (!value) return null;
  if (typeof value === 'string') {
    const data = decodeDataUrl(value);
    if (data) return { kind: 'bytes', ...data };
    const fileMatch = value.match(/(?:[A-Za-z]:[\\/]|\/)[^\r\n"'<>]+\.(?:png|jpe?g|webp|gif|avif)/i);
    return fileMatch ? { kind: 'path', path: fileMatch[0].trim() } : null;
  }
  if (typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  if (value.type === 'image' && typeof value.data === 'string') {
    return {
      kind: 'bytes',
      bytes: Buffer.from(value.data.replace(/^data:image\/[^;]+;base64,/i, ''), 'base64'),
      mimeType: value.mimeType || value.mime_type || 'image/png',
    };
  }
  if (typeof value.blob === 'string' && String(value.mimeType || value.mime_type || '').startsWith('image/')) {
    return {
      kind: 'bytes',
      bytes: Buffer.from(value.blob, 'base64'),
      mimeType: value.mimeType || value.mime_type,
    };
  }
  for (const key of ['saved_path', 'savedPath', 'image_url', 'imageUrl', 'output_hint', 'outputHint', 'url', 'path', 'content', 'resource', 'structured_content', 'structuredContent', 'result']) {
    if (key in value) {
      const found = findMediaCandidate(value[key], seen);
      if (found) return found;
    }
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findMediaCandidate(entry, seen);
      if (found) return found;
    }
  }
  return null;
}

async function materializeReference(reference, refDir, index) {
  const raw = String(reference || '').trim();
  if (!raw) return null;
  const decoded = decodeDataUrl(raw);
  if (decoded) {
    const target = path.join(refDir, `reference-${index + 1}${extensionForMime(decoded.mimeType)}`);
    await writeFile(target, decoded.bytes);
    return target;
  }
  if (raw.toLowerCase().startsWith('file://')) {
    return fileURLToPath(raw);
  }
  return raw;
}

async function newestImage(dir, since, generatedOnly = false) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  const candidates = [];
  for (const entry of entries) {
    if (!entry.isFile() || !IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    if (generatedOnly && !/^exec-[\da-f-]+\./i.test(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const info = await stat(fullPath);
    if (info.mtimeMs >= since - 2000) candidates.push({ fullPath, mtimeMs: info.mtimeMs });
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.fullPath || null;
}

async function findThreadImage(threadId, startedAt, generatedOnly = false) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(threadId)) return null;
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  // Codex saves built-in image outputs here even when the SDK stream omits the image item.
  return newestImage(path.join(codexHome, 'generated_images', threadId), startedAt, generatedOnly);
}

async function saveCandidate(candidate, outputDir, taskId) {
  if (!candidate) return null;
  if (candidate.kind === 'path') {
    try {
      const info = await stat(candidate.path);
      if (info.isFile()) return path.resolve(candidate.path);
    } catch {
      return null;
    }
  }
  if (candidate.kind === 'bytes' && candidate.bytes?.length) {
    const target = path.join(outputDir, `${taskId}${extensionForMime(candidate.mimeType)}`);
    await writeFile(target, candidate.bytes);
    return target;
  }
  return null;
}

async function isCompleteBuiltInImage(filePath, size) {
  if (size < 24) return false;
  const file = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(12);
    await file.read(header, 0, header.length, 0);
    if (header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
      const trailer = Buffer.alloc(12);
      const { bytesRead } = await file.read(trailer, 0, trailer.length, size - trailer.length);
      return bytesRead === trailer.length && trailer.equals(Buffer.from('0000000049454e44ae426082', 'hex'));
    }
    if (header[0] === 0xff && header[1] === 0xd8) {
      const trailer = Buffer.alloc(2);
      const { bytesRead } = await file.read(trailer, 0, 2, size - 2);
      return bytesRead === 2 && trailer[0] === 0xff && trailer[1] === 0xd9;
    }
    return header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WEBP' && header.readUInt32LE(4) + 8 === size;
  } finally {
    await file.close();
  }
}

async function waitForThreadImage(getThreadId, startedAt, signal) {
  let previous;
  while (!signal.aborted) {
    try {
      const imagePath = await findThreadImage(getThreadId(), startedAt, true);
      if (signal.aborted) break;
      if (imagePath) {
        const info = await stat(imagePath);
        const observed = `${imagePath}:${info.size}:${info.mtimeMs}`;
        if (observed === previous && await isCompleteBuiltInImage(imagePath, info.size)) return imagePath;
        previous = observed;
      } else {
        previous = undefined;
      }
    } catch (error) {
      if (!['ENOENT', 'EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
      previous = undefined;
    }
    try {
      await delay(350, undefined, { signal });
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
  }
  return null;
}

export async function runCodexImageGeneration(request, { fast = false } = {}) {
  if (request?.action === 'probe') return probeConnection();

  const { connected, models } = await runCodexChat({ action: 'models' }, () => {});
  if (!connected) throw new Error('请先在 Codex 客户端登录 ChatGPT 账号');
  const imageModels = models.filter(model => !model.hidden && model.inputModalities?.includes('image'));
  const model = imageModels.find(model => model.isDefault) || imageModels[0];
  if (!model) throw new Error('当前 Codex 未提供支持图片输入的模型，请更新 Codex 桌面端后重试');

  const startedAt = Date.now();
  const taskId = String(request.taskId || `codex-${startedAt}`).replace(/[^\w.-]+/g, '-');
  const root = request.outputDir || path.join(os.tmpdir(), 'jianyiban-codex-images');
  let outputDir = path.resolve(root, taskId);
  await mkdir(path.join(outputDir, 'references'), { recursive: true });
  if (fast) outputDir = await realpath(outputDir);
  const refDir = path.join(outputDir, 'references');

  const referencePaths = [];
  for (const [index, reference] of (request.references || []).entries()) {
    const localPath = await materializeReference(reference, refDir, index);
    if (localPath) referencePaths.push(localPath);
  }

  const requestedBackground = String(request.background || 'auto').toLowerCase();
  const backgroundInstruction = requestedBackground === 'transparent'
    ? 'Requested background: transparent. Generate a true transparent alpha background, not a white, solid-color, or checkerboard background. Return the final image as PNG (or WebP if PNG is unavailable) and preserve transparency.'
    : '';

  const prompt = [
    '$imagegen',
    'Generate exactly one finished raster image for a design canvas.',
    `User prompt: ${String(request.prompt || '').trim()}`,
    `Requested aspect ratio: ${String(request.ratio || 'Auto')}.`,
    backgroundInstruction,
    referencePaths.length ? `Use the ${referencePaths.length} attached local image(s) as visual references.` : '',
    fast
      ? 'Call the built-in image tool first, using the attached images already available in this turn. The application reads the tool’s automatically saved file. Use exactly one successful image generation. Do not use a shell to find, copy, move, or inspect image files. After the tool succeeds, finish with a brief confirmation.'
      : `Return the generated image through the image tool result. If a file must be saved, save the single final image inside: ${outputDir}`,
    fast ? '' : 'Do not only describe the image. Complete the image generation now.',
  ].filter(Boolean).join('\n');

  const codex = new Codex({
    codexPathOverride: resolveChatCodexPath(),
    config: { model_provider: 'openai' },
  });
  const thread = codex.startThread({
    model: model.model,
    modelReasoningEffort: model.defaultReasoningEffort,
    workingDirectory: outputDir,
    skipGitRepoCheck: true,
    sandboxMode: 'workspace-write',
    approvalPolicy: 'never',
    networkAccessEnabled: true,
    ...(!fast ? { additionalDirectories: [outputDir] } : {}),
  });
  const input = [{ type: 'text', text: prompt }, ...referencePaths.map((imagePath) => ({ type: 'local_image', path: imagePath }))];
  const controller = fast ? new AbortController() : null;
  const streamed = await thread.runStreamed(input, controller ? { signal: controller.signal } : undefined);
  let threadId = thread.id || '';
  let finalResponse = '';
  let mediaCandidate = null;
  const drain = async () => {
    for await (const event of streamed.events) {
      if (event.type === 'thread.started') threadId = event.thread_id;
      if (event.type === 'item.completed') {
        if (event.item.type === 'agent_message') finalResponse = event.item.text || finalResponse;
        mediaCandidate = mediaCandidate || findMediaCandidate(event.item);
      }
      if (event.type === 'turn.failed') throw new Error(event.error?.message || 'Codex turn failed');
      if (event.type === 'error') throw new Error(event.message || 'Codex stream failed');
    }
    return null;
  };
  if (controller) {
    try {
      const imagePath = await Promise.race([
        drain(), waitForThreadImage(() => threadId, startedAt, controller.signal),
      ]);
      if (imagePath) return { ok: true, imagePath, threadId, finalResponse };
    } finally {
      controller.abort();
    }
  } else {
    await drain();
  }

  let imagePath = await saveCandidate(mediaCandidate, outputDir, taskId);
  if (!imagePath) imagePath = await newestImage(outputDir, startedAt);
  if (!imagePath) imagePath = await findThreadImage(threadId, startedAt);
  if (!imagePath) {
    const responseCandidate = findMediaCandidate(finalResponse);
    imagePath = await saveCandidate(responseCandidate, outputDir, taskId);
  }
  if (!imagePath) throw new Error('Codex 已完成，但生图工具没有返回可导入的图片');
  return { ok: true, imagePath, threadId, finalResponse };
}

export async function runCodexImageWorker(options) {
  const index = process.argv.indexOf('--request-file');
  if (index < 0 || !process.argv[index + 1]) throw new Error('Missing --request-file');
  const request = JSON.parse(await readFile(process.argv[index + 1], 'utf8'));
  return runCodexImageGeneration(request, options);
}

export function startCodexImageWorker(options) {
  return runCodexImageWorker(options)
    .then((result) => process.stdout.write(`${RESULT_MARKER}${JSON.stringify(result)}\n`))
    .catch((error) => {
      const result = { ok: false, error: error instanceof Error ? error.message : String(error) };
      process.stdout.write(`${RESULT_MARKER}${JSON.stringify(result)}\n`);
      process.exitCode = 1;
    });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) startCodexImageWorker();
