import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetAsyncScope } from './assetAsyncScope.js';
import { waitForAssetOperation } from './assetOperations.js';
import { importAssetsToNewCanvas } from './assetCanvasImport.js';
import { createAssetWriteJournal } from './assetWriteJournal.js';

test('离页和新尝试撤销旧回调，账号失效后不能消费结果', () => {
  let account = 'a';
  const scope = createAssetAsyncScope(() => account === 'a');
  const old = scope.capture(); old.cancel();
  const current = scope.capture();
  assert.equal(old.isCurrent(), false); assert.equal(current.isCurrent(), true);
  account = 'b'; assert.equal(current.isCurrent(), false);
  scope.dispose(); assert.equal(current.signal.aborted, true);
});

test('离页中止轮询，即使请求忽略 signal 返回成功也不消费', async () => {
  const scope = createAssetAsyncScope(); const ticket = scope.capture();
  let resolve; let reads = 0;
  const pending = waitForAssetOperation('op', () => { reads++; return new Promise((done) => { resolve = done; }); }, { signal: ticket.signal });
  scope.dispose(); resolve({ status: 'succeeded', result: { id: 'old' } });
  await assert.rejects(pending, { name: 'AbortError' }); assert.equal(reads, 1);
});

test('画布创建迟到成功不导航，只关闭预开的空标签，后台结果不删除', async () => {
  const scope = createAssetAsyncScope(); const ticket = scope.capture();
  let resolve; let closed = false;
  const pending = importAssetsToNewCanvas({ api: { canvas: { importProject: () => new Promise((done) => { resolve = done; }) } },
    resources: [], signal: ticket.signal, isCurrent: ticket.isCurrent,
    openTab: () => ({ location: { replace: () => assert.fail('不得导航') }, close: () => { closed = true; } }) });
  scope.dispose(); resolve({ project_id: 'p', canvas_id: 'c' });
  await assert.rejects(pending, { name: 'AbortError' }); assert.equal(closed, true);
});

test('中止本地查询保留原幂等键与操作编号，回来只继续查询', async () => {
  const controller = new AbortController(); let writes = 0;
  const write = createAssetWriteJournal({ uuid: () => 'same-key' });
  const request = async () => { writes++; controller.abort(); return { operation_id: 'op' }; };
  await assert.rejects(write('/personal-library/saves', { items: [{ resource_id: 'h' }] }, request, () => assert.fail('不应继续查询'), { signal: controller.signal }), { name: 'AbortError' });
  const result = await write('/personal-library/saves', { items: [{ resource_id: 'h' }] }, request, async (id) => {
    assert.equal(id, 'op'); return { status: 'succeeded', result: { status: 'succeeded' } };
  });
  assert.equal(writes, 1); assert.equal(result.status, 'succeeded');
});
