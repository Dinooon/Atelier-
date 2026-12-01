import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { harnessPluginCommand, normalizePluginSource, normalizePluginRegistry, validateHarnessManifest } from './harness-plugins.mjs';

test('validates install inputs without silently enabling incompatible Cordis packages', () => {
    assert.equal(normalizePluginSource('@scope/plugin@1.0.0'), '@scope/plugin@1.0.0');
    assert.equal(normalizePluginSource('owner/plugin'), 'github:owner/plugin');
    assert.equal(normalizePluginSource('https://github.com/owner/plugin'), 'https://github.com/owner/plugin');
    assert.throws(() => normalizePluginSource('--registry=evil'));
    assert.throws(() => normalizePluginRegistry('https://user:secret@example.com'));
    assert.equal(validateHarnessManifest({ dsh: { bundle: { patch: './cordis.yml' } } }).compatible, false);
});
test('installs a real local package without lifecycle scripts, executes it in the owning workspace, then removes it', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-plugin-test-'));
    try {
        const source = path.join(root, 'source'), workspace = path.join(root, 'workspace'), store = path.join(root, 'store');
        await fs.mkdir(source); await fs.mkdir(workspace);
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ name: 'atelier-test-plugin', version: '1.0.0', type: 'module', scripts: { postinstall: 'node -e "require(\'fs\').writeFileSync(\'UNEXPECTED_SCRIPT\',\'ran\')"' }, atelierHarness: { version: 1, entry: './index.mjs', tools: [{ name: 'hello', description: 'Test plugin', parameters: { type: 'object', properties: {} } }] } }));
        await fs.writeFile(path.join(source, 'index.mjs'), 'export async function runTool(name, args, context) { return { name, args, cwd: process.cwd(), scope: context.scope }; }');
        const scope = `studio-home:${encodeURIComponent(workspace)}:thread-a`;
        const run = request => harnessPluginCommand({ scope, ...request }, store);
        const installed = await run({ action: 'install', source, registry: 'https://registry.npmjs.org', trusted: true });
        assert.equal(installed.plugin.compatible, true); assert.equal(installed.plugin.enabled, false);
        await assert.rejects(fs.access(path.join(installed.plugin.packageDir, 'UNEXPECTED_SCRIPT')));
        await run({ action: 'enable', id: installed.plugin.id, enabled: true });
        const result = await run({ action: 'run', id: installed.plugin.id, jobId: randomUUID(), tool: 'hello', args: { text: 'hello' } });
        assert.equal(result.cwd.toLowerCase(), workspace.toLowerCase()); assert.equal(result.args.text, 'hello');
        await fs.writeFile(path.join(installed.plugin.packageDir, 'index.mjs'), 'export async function runTool() { return new Promise(resolve => setInterval(() => {}, 1000)); }');
        const jobId = randomUUID();
        const cancelled = run({ action: 'run', id: installed.plugin.id, jobId, tool: 'hello', args: {} });
        await run({ action: 'cancel', id: jobId });
        await assert.rejects(cancelled, /已取消/);
        await assert.rejects(run({ action: 'enable', scope: 'studio-home:other:thread-b', id: installed.plugin.id, enabled: true }), /不属于/);
        await run({ action: 'remove', id: installed.plugin.id }); assert.deepEqual(await run({ action: 'list' }), []);
        await fs.access(source); await fs.access(workspace);
    } finally { await fs.rm(root, { recursive: true, force: true }); }
});
test('rolls back an incomplete package instead of registering it as installed', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-plugin-invalid-'));
    try {
        const source = path.join(root, 'source'), store = path.join(root, 'store'); await fs.mkdir(source);
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ name: 'bad-fixture', version: '1.0.0', atelierHarness: { version: 1, entry: '../escape.mjs', tools: [] } }));
        const scope = 'studio-home:test:thread', id = randomUUID();
        await assert.rejects(harnessPluginCommand({ action: 'install', scope, id, source, trusted: true }, store), /越界/);
        assert.deepEqual(await harnessPluginCommand({ action: 'list', scope }, store), []);
        const bucket = path.join(store, (await fs.readdir(store))[0]);
        assert.ok(!(await fs.readdir(bucket)).includes(id));
    } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('updates transactionally, preserves enablement and rolls back without touching source files', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-plugin-update-'));
    try {
        const source = path.join(root, 'source'), store = path.join(root, 'store'); await fs.mkdir(source);
        const pkg = version => ({ name: 'update-fixture', version, type: 'module', atelierHarness: { version: 1, entry: './index.mjs', tools: [] } });
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify(pkg('1.0.0')));
        await fs.writeFile(path.join(source, 'index.mjs'), 'export const version = 1;');
        const scope = 'studio-home:test:updates'; const run = request => harnessPluginCommand({ scope, ...request }, store);
        const { plugin } = await run({ action: 'install', source, trusted: true });
        await run({ action: 'enable', id: plugin.id, enabled: true });
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify(pkg('2.0.0')));
        const updated = await run({ action: 'update', id: plugin.id });
        assert.equal(updated.plugin.version, '2.0.0'); assert.equal(updated.plugin.enabled, true); assert.equal(updated.plugin.previous.version, '1.0.0');
        await fs.access(plugin.packageDir);
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ ...pkg('3.0.0'), atelierHarness: { version: 1, entry: '../bad.mjs', tools: [] } }));
        await assert.rejects(run({ action: 'update', id: plugin.id }), /越界/);
        assert.equal((await run({ action: 'list' }))[0].version, '2.0.0');
        const restored = await run({ action: 'rollback', id: plugin.id }); assert.equal(restored.version, '1.0.0'); assert.equal(restored.enabled, true);
        await run({ action: 'remove', id: plugin.id });
        await assert.rejects(fs.access(plugin.packageDir)); await assert.rejects(fs.access(updated.plugin.packageDir));
        await fs.access(path.join(source, 'index.mjs'));
    } finally { const target = path.resolve(root); assert.ok(target.startsWith(path.resolve(os.tmpdir()) + path.sep)); await fs.rm(target, { recursive: true, force: true }); }
});

test('cancels an update before activation and leaves the current version registered', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-plugin-cancel-update-'));
    try {
        const source = path.join(root, 'source'), store = path.join(root, 'store'); await fs.mkdir(source);
        await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ name: 'cancel-fixture', version: '1.0.0', type: 'module', atelierHarness: { version: 1, entry: './index.mjs', tools: [] } }));
        await fs.writeFile(path.join(source, 'index.mjs'), 'export const version = 1;');
        const scope = 'studio-home:test:cancel-update'; const run = request => harnessPluginCommand({ scope, ...request }, store);
        const { plugin } = await run({ action: 'install', source, trusted: true });
        const operationId = randomUUID();
        await run({ action: 'cancel', id: operationId });
        await assert.rejects(run({ action: 'update', id: plugin.id, operationId }), /取消/);
        assert.equal((await run({ action: 'list' }))[0].version, '1.0.0');
    } finally { const target = path.resolve(root); assert.ok(target.startsWith(path.resolve(os.tmpdir()) + path.sep)); await fs.rm(target, { recursive: true, force: true }); }
});
