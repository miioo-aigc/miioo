import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { createAssetManagementApi } = await server.ssrLoadModule('/src/api/assetManagement.js');

test('保存请求编号重试稳定，账号隔离且保存成功后可以再次保存', async () => {
  let owner = 'a'; let fail = true; const keys = []; const storage = new Map();
  const api = createAssetManagementApi({ getWriteScope: () => owner, writeStorage: () => ({ getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) }), request: async (_path, options) => {
    assert.equal(_path, '/v1/personal-library/saves');
    assert.deepEqual(options.body.sources, [{ kind: 'generation_history', historyId: 'a' }]);
    keys.push(options.body.requestId);
    if (fail) throw new TypeError('network');
    return { items: [{ libraryItemId: 'copy' }] };
  } });
  const items = [{ resource_type: 'generation_history', resource_id: 'a' }];
  await assert.rejects(api.library.save(items));
  owner = 'b'; fail = false; await api.library.save(items);
  owner = 'a'; await api.library.save(items); await api.library.save(items);
  assert.equal(keys[0], keys[2]); assert.notEqual(keys[0], keys[1]); assert.notEqual(keys[2], keys[3]);
});

test('画布导入以原请求号恢复丢失响应，确认节点映射后才允许新建',async()=>{
  const keys=[];
  const api=createAssetManagementApi({getWriteScope:()=> 'canvas-test',writeStorage:()=>undefined,request:async(path,{body,method})=>{
    assert.equal(path,'/v1/canvas-project-imports');assert.equal(method,'POST');
    assert.deepEqual(body.items,[{type:'libraryItem',libraryItemId:'a'}]);
    assert.equal(body.projectName,'未命名项目');assert.ok(body.requestId);keys.push(body.requestId);
    if(keys.length===1)throw new TypeError('网络中断');
    return {projectId:'p',canvasId:'c',inputToNode:[{...body.items[0],nodeId:'n'}]};
  }});
  const input={projectName:'未命名项目',items:[{resource_id:'a',resource_type:'library_item'}]};
  await assert.rejects(api.canvas.importProject(input),/网络中断/);
  const result=await api.canvas.importProject(input);
  assert.deepEqual([result.project_id,result.canvas_id,result.input_to_node[0].node_id],['p','c','n']);
  await api.canvas.importProject(input);assert.equal(keys[0],keys[1]);assert.notEqual(keys[1],keys[2]);
});

test('完成响应丢失后只用原资产编号确认，不再上传', async () => {
  let puts = 0;
  let attempts = 0;
  const api = createAssetManagementApi({ uploadContent: async () => { puts++; }, request: async (path, options) => {
    assert.equal(path, '/v1/personal-library/uploads/asset/complete');
    assert.deepEqual(options.body, {});
    if (++attempts === 1) throw new TypeError('network');
    return { status: 'completed', item: { assetId: 'asset', libraryItemId: 'logical' } };
  } });
  const item = await api.library.uploadContent({ uploadId: 'asset' });
  assert.equal(item.id, 'logical');
  assert.equal(puts, 1);
  assert.equal(attempts, 2);
});

test('历史按类型传游标，目录副本保持独立身份且共用一次预览解析', async () => {
  const api = createAssetManagementApi({ request: async (path, options) => {
    if (path.startsWith('/v1/asset-history?')) {
      const params = new URL(path, 'https://test.invalid').searchParams;
      assert.equal(params.get('mediaType'), 'video');
      assert.equal(params.get('cursor'), 'x+y');
      return { items: [{ historyId: 'h', outputIndex: 0, preview: { durationSeconds: 0 } }], nextCursor: 'next' };
    }
    if (path.startsWith('/v1/personal-library/nodes?')) return { items: ['one', 'two'].map(libraryItemId => ({ kind: 'item', libraryItemId, assetId: 'a', revision: 3 })) };
    assert.equal(path, '/v1/assets/resolve');
    assert.deepEqual(options.body, { assetIds: ['a'] });
    return { assets: [{ assetId: 'a', available: true, originalUrl: 'preview' }] };
  } });
  const page = await api.history.list({ type: 'video', cursor: 'x+y' });
  assert.equal(page.next_cursor, 'next');
  assert.equal(page.items[0].media.duration_ms, 0);
  const result = await api.library.nodes();
  assert.deepEqual(result.items.map(x => x.id), ['one', 'two']);
  assert.equal(result.items[1].media.original_url, 'preview');
});
