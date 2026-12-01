import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePhotoshopRequest, photoshopScript, runPhotoshopCommand } from '../lib/photoshop-connector.mjs';
import { promises as fs } from 'node:fs';
import path from 'node:path';

test('rejects unsupported actions and malformed execution requests before dispatch', () => {
    const requestId = crypto.randomUUID();
    for (const request of [{ action: 'quit', requestId }, { action: 'execute', requestId, workspaceRoot: 'relative', code: 'return 1;' }, { action: 'execute', requestId, workspaceRoot: process.cwd(), code: '' }, { action: 'inspect', requestId, documentId: -1 }, { action: 'cancel', requestId: '../../bad' }]) assert.throws(() => validatePhotoshopRequest(request));
    validatePhotoshopRequest({ action: 'execute', requestId, workspaceRoot: process.cwd(), code: 'return 1;', documentId: 0 });
    const script = photoshopScript({ action: 'execute', code: 'return "独立桥接";', workspaceRoot: process.cwd(), documentId: 42 }, 'C:/result.json');
    assert.doesNotMatch(script, /__ATELIER_CONFIG__/);
    assert.match(script, /var atelier = \{"action":"execute"/);
    assert.match(script, /if \(atelier.documentId\) target\(atelier.documentId\)/);
    assert.match(script, /app.displayDialogs = dialogs/);
    // ES3 rejects raw U+2028 inside string literals, so it must stay escaped.
    assert.doesNotMatch(photoshopScript({ action: 'execute', code: 'return "\u2028";', workspaceRoot: process.cwd(), documentId: 0 }, 'C:/r.json'), /\u2028/);
});

test('live Photoshop: editable PSD, PNG, stale-document protection and real preview', { skip: process.env.ATELIER_PS_LIVE !== '1', timeout: 180000 }, async () => {
    const workspaceRoot = path.resolve(process.env.ATELIER_PS_OUTPUT || '.perf/photoshop-connector');
    await fs.mkdir(workspaceRoot, { recursive: true });
    const call = (action, args = {}) => runPhotoshopCommand({ action, requestId: crypto.randomUUID(), workspaceRoot, ...args });
    const before = await call('connect');
    const requestId = crypto.randomUUID();
    const code = `
        var doc = app.documents.add(960, 640, 72, 'Atelier Photoshop Connector', NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
        var background = doc.artLayers.add(); background.name = '背景';
        var color = new SolidColor(); color.rgb.hexValue = '15191F'; doc.selection.selectAll(); doc.selection.fill(color); doc.selection.deselect();
        var block = doc.artLayers.add(); block.name = '可编辑色块'; color.rgb.hexValue = 'C9DCB9';
        doc.selection.select([[70,80],[890,80],[890,230],[70,230]]); doc.selection.fill(color); doc.selection.deselect();
        var title = doc.artLayers.add(); title.kind = LayerKind.TEXT; title.name = '可编辑标题';
        title.textItem.contents = 'Atelier × Photoshop'; title.textItem.size = 52; title.textItem.position = [72,355]; color.rgb.hexValue = 'E8EBF0'; title.textItem.color = color;
        var subtitle = doc.artLayers.add(); subtitle.kind = LayerKind.TEXT; subtitle.name = '连接器说明';
        subtitle.textItem.contents = 'REAL DOCUMENT · EDITABLE LAYERS'; subtitle.textItem.size = 21; subtitle.textItem.position = [76,420]; subtitle.textItem.color = color;
        var psd = atelier.workspace + '/photoshop-connector-test.psd';
        doc.saveAs(new File(psd), new PhotoshopSaveOptions(), false, Extension.LOWERCASE);
        doc.saveAs(new File(atelier.workspace + '/photoshop-connector-test.png'), new PNGSaveOptions(), true, Extension.LOWERCASE);
        return { documentId: doc.id, psd: psd };
    `;
    const created = await runPhotoshopCommand({ action: 'execute', requestId, workspaceRoot, documentId: 0, code });
    const id = created.value.documentId;
    assert.ok(created.state.layers.some(layer => layer.text === 'Atelier × Photoshop'));
    const repeated = await runPhotoshopCommand({ action: 'execute', requestId, workspaceRoot, documentId: 0, code });
    assert.equal(repeated.value.documentId, id);
    assert.equal(repeated.state.documents.length, before.state.documents.length + 1);
    await assert.rejects(call('execute', { documentId: id + 100000, code: 'app.activeDocument.name="WRONG";' }), /活动文档已经变化/);
    const preview = await call('preview', { documentId: id });
    assert.ok(preview.preview.dataUrl.startsWith('data:image/png;base64,'));
    assert.equal(preview.state.activeDocumentId, id);
    assert.equal(preview.state.documents.length, before.state.documents.length + 1);
    const psd = await fs.readFile(path.join(workspaceRoot, 'photoshop-connector-test.psd'));
    const png = await fs.readFile(path.join(workspaceRoot, 'photoshop-connector-test.png'));
    assert.equal(psd.subarray(0, 4).toString(), '8BPS');
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    await fs.writeFile(path.join(workspaceRoot, 'native-verification.json'), JSON.stringify({ version: created.state.version, documentId: id, documentsBefore: before.state.documents.length, documentsAfter: preview.state.documents.length, layers: created.state.layers, psdBytes: psd.length, pngBytes: png.length, idempotent: true, staleDocumentRejected: true, preview: preview.preview.path }, null, 2));
});
