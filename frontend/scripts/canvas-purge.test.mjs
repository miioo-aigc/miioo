import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

test('永久删除只携带目标画布的编辑凭证，真实占用时保留错误码并显示中文', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)), configFile: false, envFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { canvasEditors } = await server.ssrLoadModule('/src/api/canvasEditors.js');
  const { apiPurgeCanvasDocument } = await server.ssrLoadModule('/src/api/canvas.js');
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, location: new URL('http://localhost/'),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  });
  t.after(() => { delete globalThis.window; });
  const id = 'cde090fc-531a-499c-8e97-9e035778df94';
  const other = '84aa6f30-baf8-47ed-a4db-08a461741c86';
  const calls = [];
  canvasEditors.set(id, { token: 'test-editor', writable: () => true });
  t.after(() => canvasEditors.delete(id));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([new URL(url, 'http://localhost').pathname, options.method, new Headers(options.headers).get('X-Canvas-Editor')]);
    if (calls.length === 1) return Response.json({ id, purged: true });
    return Response.json({ error: { code: 'CANVAS_EDIT_OCCUPIED', message: 'CANVAS_EDIT_OCCUPIED' } }, { status: 409 });
  });
  await apiPurgeCanvasDocument(id);
  await assert.rejects(apiPurgeCanvasDocument(other), { code: 'CANVAS_EDIT_OCCUPIED', message: /其他页面或设备/ });
  assert.deepEqual(calls, [
    [`/api/v1/canvases/${id}/purge`, 'POST', 'test-editor'],
    [`/api/v1/canvases/${other}/purge`, 'POST', null],
  ]);
});
