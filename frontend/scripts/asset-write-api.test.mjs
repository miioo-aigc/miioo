import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { createAssetManagementApi } = await server.ssrLoadModule('/src/api/assetManagement.js');

test('正式 API 写入携带稳定 Header，账号隔离且保存成功后可以再次保存', async () => {
  let owner = 'a'; let fail = true; const keys = []; const storage = new Map();
  const api = createAssetManagementApi({ getWriteScope: () => owner, writeStorage: () => ({ getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) }), request: async (_path, options) => {
    keys.push(options.headers['Idempotency-Key']);
    if (fail) throw new TypeError('network');
    return { status: 'succeeded' };
  } });
  const items = [{ resource_type: 'generation_history', resource_id: 'a' }];
  await assert.rejects(api.library.save(items));
  owner = 'b'; fail = false; await api.library.save(items);
  owner = 'a'; await api.library.save(items); await api.library.save(items);
  assert.equal(keys[0], keys[2]); assert.notEqual(keys[0], keys[1]); assert.notEqual(keys[2], keys[3]);
});

test('正式画布 API 在操作查询失败后只恢复查询，调用方拿到项目和画布终态', async () => {
  let posts = 0; let reads = 0;
  const api = createAssetManagementApi({ getWriteScope: () => 'canvas-test', writeStorage: () => undefined, request: async (path) => {
    if (path === '/canvas-project-imports') { posts++; return { operation_id: 'operation' }; }
    reads++; if (reads === 1) throw new TypeError('network');
    return { status: 'succeeded', result: { project_id: 'p', canvas_id: 'c' } };
  } });
  const body = { projectName: '未命名项目', items: [{ resource_id: 'a', resource_type: 'library_item' }] };
  await assert.rejects(api.canvas.importProject(body));
  assert.deepEqual(await api.canvas.importProject(body), { project_id: 'p', canvas_id: 'c' });
  assert.equal(posts, 1); assert.equal(reads, 2);
});
