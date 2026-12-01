import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Bridge, BridgeError, buildInstructions, validateInstructions, parseInstructions } from '../lib/bridge.mjs';

const TOKEN = 'test-token-123456';
const BASE = 'http://127.0.0.1:47328/agent';

test('buildInstructions 生成严格 4 行说明', () => {
  const text = buildInstructions(TOKEN, BASE);
  const lines = text.split('\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], '我的桥豆麻衣画布已开启 Codex 本地桥接：');
  assert.equal(lines[1], 'Base URL: ' + BASE);
  assert.equal(lines[2], 'Authorization: Bearer ' + TOKEN);
  assert.equal(lines[3], '请先 GET /health 和 /capabilities?mode=quick。');
});

test('validateInstructions 逐字严格：缺字/换行/改 token 均失败', () => {
  const good = buildInstructions(TOKEN, BASE);
  assert.equal(validateInstructions(good, { token: TOKEN, baseUrl: BASE }).ok, true);
  assert.equal(validateInstructions(good.replace('Codex', 'codex'), { token: TOKEN, baseUrl: BASE }).ok, false);
  // 尾部换行会被 normalize（与 Rust 一致）→ 仍有效；多出一行才算失败
  assert.equal(validateInstructions(good + '\n', { token: TOKEN, baseUrl: BASE }).ok, true);
  assert.equal(validateInstructions(good + '\n多余的一行', { token: TOKEN, baseUrl: BASE }).ok, false);
  assert.equal(validateInstructions(good, { token: 'wrong', baseUrl: BASE }).ok, false);
  const crlf = good.replace(/\n/g, '\r\n');
  assert.equal(validateInstructions(crlf, { token: TOKEN, baseUrl: BASE }).ok, true);
});

test('parseInstructions 提取 baseUrl 与 token', () => {
  const p = parseInstructions(buildInstructions(TOKEN, BASE));
  assert.equal(p.baseUrl, BASE);
  assert.equal(p.token, TOKEN);
});

test('Bridge 客户端请求与错误分类', async () => {
  let lastPath = '';
  let lastAuth = '';
  const server = http.createServer((req, res) => {
    lastPath = req.url;
    lastAuth = req.headers.authorization || '';
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/health') {
      res.end(JSON.stringify({ ok: true, service: 'tuai-canvas-agent' }));
    } else if (req.url === '/state') {
      if (lastAuth !== 'Bearer ' + TOKEN) {
        res.statusCode = 401;
        res.end(JSON.stringify({ ok: false, error: 'missing or invalid bearer token' }));
        return;
      }
      res.end(JSON.stringify({ ok: true, version: 1, nodes: [], connections: [] }));
    } else if (req.url === '/action') {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        const json = JSON.parse(body);
        res.end(JSON.stringify({ ok: true, nodeId: json.payload?.nodeId || 'n-1' }));
      });
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: 'not found' }));
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;
  const bridge = new Bridge({ baseUrl: url, token: TOKEN });
  try {
    const h = await bridge.health();
    assert.equal(h.ok, true);

    const s = await bridge.state();
    assert.ok(Array.isArray(s.nodes));

    await assert.rejects(() => new Bridge({ baseUrl: url, token: 'bad' }).state(), (err) => {
      assert.ok(err instanceof BridgeError);
      assert.equal(err.status, 401);
      return true;
    });

    const a = await bridge.action('run_generation', { nodeId: 'n9' });
    assert.equal(a.ok, true);
    assert.equal(a.nodeId, 'n9');
  } finally {
    server.close();
  }
});
