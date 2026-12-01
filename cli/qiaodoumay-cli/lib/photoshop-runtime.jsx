// Atelier Photoshop runtime. Shared by the desktop app (compiled into the exe) and the CLI.
// The config placeholder below is replaced with a JSON literal: { action, code, documentId, workspace, previewPath, resultFile }.
(function () {
    var atelier = __ATELIER_CONFIG__;
    function encode(value) {
        if (value === null || typeof value === 'undefined') return 'null';
        if (typeof value === 'string') return '"' + value.replace(/[\\"\u0000-\u001f\u007f-\uffff]/g, function (c) {
            if (c === '"' || c === '\\') return '\\' + c;
            return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4);
        }) + '"';
        if (typeof value === 'number') return isFinite(value) ? String(value) : 'null';
        if (typeof value === 'boolean') return String(value);
        if (typeof value === 'function') return 'null';
        var values = [], i, key;
        if (value instanceof Array) { for (i = 0; i < value.length; i++) values.push(encode(value[i])); return '[' + values.join(',') + ']'; }
        for (key in value) if (value.hasOwnProperty(key)) values.push(encode(key) + ':' + encode(value[key]));
        return '{' + values.join(',') + '}';
    }
    function state() {
        var documents = [], i, count = 0;
        function layers(parent, depth) {
            var items = [], j, layer;
            if (depth > 10) return items;
            for (j = 0; j < parent.layers.length && count < 300; j++) {
                layer = parent.layers[j]; count++;
                var item = { id: layer.id, name: layer.name, visible: layer.visible, opacity: layer.opacity, type: layer.typename };
                if (layer.typename === 'LayerSet') item.layers = layers(layer, depth + 1);
                else if (layer.kind === LayerKind.TEXT) item.text = layer.textItem.contents.slice(0, 16000);
                items.push(item);
            }
            return items;
        }
        for (i = 0; i < app.documents.length; i++) {
            var doc = app.documents[i];
            documents.push({ id: doc.id, name: doc.name, width: doc.width.as('px'), height: doc.height.as('px'), saved: doc.saved });
        }
        var result = { version: app.version, documents: documents, activeDocumentId: app.documents.length ? app.activeDocument.id : null };
        if (app.documents.length) { result.layers = layers(app.activeDocument, 0); result.layersTruncated = count >= 300; }
        return result;
    }
    // Retarget by id instead of failing when the user merely switched tabs in Photoshop.
    function target(id) {
        for (var i = 0; i < app.documents.length; i++) if (app.documents[i].id === id) { app.activeDocument = app.documents[i]; return; }
        throw new Error('目标文档已关闭或活动文档已经变化，请先重新读取 Photoshop 文档');
    }
    function preview() {
        if (!app.documents.length) throw new Error('Photoshop 中没有打开的文档');
        var original = app.activeDocument, copy;
        try {
            copy = original.duplicate();
            if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
            copy.bitsPerChannel = BitsPerChannelType.EIGHT;
            if (Math.max(copy.width.as('px'), copy.height.as('px')) > 1600) {
                if (copy.width > copy.height) copy.resizeImage(UnitValue(1600, 'px'), null);
                else copy.resizeImage(null, UnitValue(1600, 'px'));
            }
            var previewFile = new File(atelier.previewPath);
            copy.saveAs(previewFile, new PNGSaveOptions(), true, Extension.LOWERCASE);
            while (previewFile.length > 900000 && Math.max(copy.width.as('px'), copy.height.as('px')) > 400) {
                copy.resizeImage(UnitValue(Math.round(copy.width.as('px') * 0.7), 'px'), null);
                copy.saveAs(previewFile, new PNGSaveOptions(), true, Extension.LOWERCASE);
            }
            return { previewPath: atelier.previewPath, documentId: original.id };
        } finally { if (copy) copy.close(SaveOptions.DONOTSAVECHANGES); app.activeDocument = original; }
    }
    // Compiling inside try turns a syntax error in model code into a receipt instead of a bare COM failure.
    function run(atelier) { return new Function('atelier', atelier.code)(atelier); }
    var value = null, result;
    var dialogs = app.displayDialogs, units = app.preferences.rulerUnits, typeUnits = app.preferences.typeUnits;
    var host = $.global, hostAlert = host.alert, hostConfirm = host.confirm, hostPrompt = host.prompt;
    try {
        // Any modal left open blocks COM until a human clicks it; route them to the console instead.
        host.alert = function (message) { $.writeln(String(message)); };
        host.confirm = function () { return true; };
        host.prompt = function (message, fallback) { return fallback; };
        app.displayDialogs = DialogModes.NO; app.preferences.rulerUnits = Units.PIXELS; app.preferences.typeUnits = TypeUnits.POINTS;
        if (atelier.documentId) target(atelier.documentId);
        if (atelier.action === 'execute') value = run(atelier);
        else if (atelier.action === 'preview') value = preview();
        result = { ok: true, state: state(), value: value };
    } catch (error) { result = { ok: false, error: String(error), line: error.line }; }
    finally {
        host.alert = hostAlert; host.confirm = hostConfirm; host.prompt = hostPrompt;
        app.displayDialogs = dialogs; app.preferences.rulerUnits = units; app.preferences.typeUnits = typeUnits;
    }
    var receipt = encode(result);
    // The desktop app reads the DoJavaScript return value; the CLI's PowerShell runner reads this file.
    if (atelier.resultFile) {
        var file = new File(atelier.resultFile); file.encoding = 'UTF-8';
        if (!file.open('w')) throw new Error('无法写入 Photoshop 执行回执');
        try { file.write(receipt); } finally { file.close(); }
    }
    return receipt;
})();
