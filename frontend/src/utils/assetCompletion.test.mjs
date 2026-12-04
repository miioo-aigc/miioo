import test from 'node:test';
import assert from 'node:assert/strict';
import { assetBatchResults } from './assetBatchResults.js';
import { readLibrarySubtrees } from './libraryDestinationRules.js';

test('部分成功按输入身份匹配，失败和漏项均保留', () => {
  const inputs = ['a', 'b', 'c'].map((resource_id) => ({ resource_id }));
  const result = assetBatchResults({ status: 'partial_success', items: [{ input: inputs[0], status: 'success' }, { resource_id: 'b', status: 'failed', error: { message: '版本冲突' } }] }, inputs);
  assert.deepEqual(result.map((item) => item.success), [true, false, false]);
  assert.equal(result[1].error, '版本冲突');
});

test('回收站恢复和异步结果正确匹配，未知响应不伪报成功', () => {
  assert.equal(assetBatchResults({ result: { items: [{ recycle_id: 'r1', status: 'success', actual_path: '我的资产' }] } }, [{ recycle_id: 'r1' }])[0].success, true);
  assert.equal(assetBatchResults({}, [{ resource_id: 'a' }])[0].success, false);
});

test('递归读取选中目录子树并处理分页，统计真实子树高度', async () => {
  const api = { library: { nodes: async ({ folderId, cursor }) => folderId === 'a' && !cursor ? { items: [], next_cursor: 'more' } : folderId === 'a' ? { items: [{ id: 'b', node_type: 'folder' }] } : { items: [] } } };
  const rules = await readLibrarySubtrees(api, ['a']);
  assert.deepEqual([...rules.forbidden], ['a', 'b']);
  assert.equal(rules.height, 2);
});
