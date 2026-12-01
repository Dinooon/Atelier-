import { pathToFileURL } from 'node:url';
process.once('message', async ({ entry, tool, args, context }) => {
    try {
        const plugin = await import(pathToFileURL(entry).href);
        if (typeof plugin.runTool !== 'function') throw new Error('插件入口未导出 runTool');
        const value = await plugin.runTool(tool, args, Object.freeze(context));
        if (JSON.stringify(value)?.length > 2000000) throw new Error('插件结果超过 2 MB');
        process.send({ ok: true, value }, () => process.exit(0));
    } catch (error) { process.send({ ok: false, error: String(error) }, () => process.exit(1)); }
});
