import assert from 'node:assert/strict';
import test from 'node:test';
import { libraryGeneration, rememberLibraryGeneration, generationDetail } from '../src/utils/LibraryGeneration.js';
import { classifySubjectExtractionTask } from '../src/utils/SubjectExtractionTask.js';

const item = { id: 'saved', assetId: 'asset', media_type: 'image' };
const row = { ...item, id: 'history', displayPrompt: '日落', sourceSnapshot: {
  modelRef: 'model', parameters: { aspect_ratio: '3:2', size: '2K' },
} };
const signal = new AbortController().signal;
test('批量保存按回执绑定，跳过失败项，不跨账号、资产复用', async () => {
  const other = { ...row, id: 'other', assetId: 'other' };
  const receipt = (input, libraryItemId, success) => ({ input: { resource_id: input.id }, success,
    result: { result: { libraryItemId, assetId: input.assetId } } });
  rememberLibraryGeneration(1, [other, row], [receipt(row, item.id, true), receipt(other, 'failed', false)]);
  assert.deepEqual(await libraryGeneration(1, item), { prompt: '日落', modelRef: 'model', ratio: '3:2', resolution: '2K' });
  assert.equal(await libraryGeneration(1, { ...other, id: 'failed' }), null);
  assert.equal(await libraryGeneration(1, { ...item, assetId: 'other' }), null);
  assert.equal(await libraryGeneration(2, item), null);
});
test('历史回查支持分页，缺失、取消或匹配不唯一时不补写', async () => {
  const history = { list: async ({ cursor }) => cursor ? { items: [row] } : { items: [], next_cursor: 'more' } };
  assert.equal((await libraryGeneration(3, item, history, signal)).prompt, '日落');
  for (const items of [[], [row, row]]) assert.equal(await libraryGeneration(3, item, { list: async () => ({ items }) }, signal), null);
  assert.equal(await libraryGeneration(3, item, history, AbortSignal.abort()), null);
});
test('关闭声音和零值参数不丢失', () => {
  assert.deepEqual(generationDetail({ sourceSnapshot: { parameters: { generateAudio: false, pitch: 0 } } }), { sound: false, pitch: 0 });
});
test('抽主体超长错误保留任务编号', () => {
  const result = classifySubjectExtractionTask({ status: 'failed', errorCode: 'SUBJECT_OUTPUT_TOO_LARGE', id: 'task-id' });
  assert.equal(result.kind, 'failure');
  assert.match(result.message, /场景描述.*task-id/);
});
