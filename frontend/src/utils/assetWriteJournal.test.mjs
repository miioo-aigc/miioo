import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetWriteJournal } from './assetWriteJournal.js';

const body = { items: [{ resource_type: 'generation_history', resource_id: 'a' }], target_folder_id: null };
const completed = { status: 'succeeded' };
function setup() {
  const data = new Map();
  let number = 0;
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  const make = (key = 'owner-a') => createAssetWriteJournal({ storage, key, uuid: () => String(++number) });
  return { make };
}

test('响应丢失和刷新后重试沿用原键，明确成功后再次保存使用新键', async () => {
  const { make } = setup();
  const keys = [];
  await assert.rejects(make()('/personal-library/saves', body, async (_, key) => { keys.push(key); throw new TypeError('network'); }));
  const retry = make();
  await retry('/personal-library/saves', body, async (_, key) => { keys.push(key); return completed; });
  await retry('/personal-library/saves', body, async (_, key) => { keys.push(key); return completed; });
  assert.deepEqual(keys, ['1', '1', '2']);
});

test('并发重复点击只提交一次，目标目录与账号不同使用独立身份', async () => {
  const { make } = setup(); const write = make();
  let resolve; let calls = 0; const keys = [];
  const request = (_, key) => { calls++; keys.push(key); return new Promise((done) => { resolve = done; }); };
  const first = write('/personal-library/copies', body, request);
  const second = write('/personal-library/copies', body, request);
  assert.equal(calls, 1); resolve(completed); await Promise.all([first, second]);
  await write('/personal-library/copies', { ...body, target_folder_id: 'other' }, async (_, key) => { keys.push(key); return completed; });
  await make('owner-b')('/personal-library/copies', body, async (_, key) => { keys.push(key); return completed; });
  assert.equal(new Set(keys).size, 3);
});

test('已受理异步操作查询失败后仅继续查询，绝不重新创建画布', async () => {
  const { make } = setup(); let posts = 0; let reads = 0;
  const request = async () => { posts++; return { operation_id: 'op' }; };
  const input = { project_name: '未命名项目', items: body.items };
  await assert.rejects(make()('/v1/canvas-project-imports', input, request, async () => { throw new TypeError('network'); }));
  const retry = make();
  await retry('/v1/canvas-project-imports', input, request, async (id) => { reads++; assert.equal(id, 'op'); return { status: 'completed', result: { project_id: 'p', canvas_id: 'c' } }; });
  assert.equal(posts, 1); assert.equal(reads, 1);
  await retry('/v1/canvas-project-imports', input, async () => { posts++; return { project_id: 'p2', canvas_id: 'c2' }; });
  assert.equal(posts, 2);
});

test('部分响应漏项的重试冻结原批次，明确失败子集可建立新操作', async () => {
  const { make } = setup(); const write = make(); const keys = [];
  const a = body.items[0]; const b = { ...a, resource_id: 'b' };
  await write('/personal-library/saves', { ...body, items: [a, b] }, async (_, key) => { keys.push(key); return { items: [{ resource_id: 'a', status: 'success' }] }; });
  await write('/personal-library/saves', { ...body, items: [b] }, async (frozen, key) => { keys.push(key); assert.deepEqual(frozen.items, [a, b]); return { items: [{ resource_id: 'a', status: 'success' }, { resource_id: 'b', status: 'failed' }] }; });
  await write('/personal-library/saves', { ...body, items: [b] }, async (_, key) => { keys.push(key); return completed; });
  assert.deepEqual(keys, ['1', '1', '2']);
});

test('明确后台失败允许重新提交，未知响应保留原身份', async () => {
  const { make } = setup(); const write = make(); const keys = [];
  await assert.rejects(write('/personal-library/copies', body, async (_, key) => { keys.push(key); return { operation_id: 'op' }; }, async () => ({ status: 'failed', message: '拒绝' })));
  await write('/personal-library/copies', body, async (_, key) => { keys.push(key); return {}; });
  await write('/personal-library/copies', body, async (_, key) => { keys.push(key); return completed; });
  assert.deepEqual(keys, ['1', '2', '2']);
});
