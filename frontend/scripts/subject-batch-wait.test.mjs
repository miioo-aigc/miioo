import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const moduleSource = readFileSync(new URL('../src/api/SubjectBatchGeneration.js', import.meta.url), 'utf8');
const observer = moduleSource.slice(moduleSource.indexOf('export async function observeSubjectBatch')).split('\nexport ')[0];
function setup(read, controller = new AbortController()) {
  const events = [];
  let submits = 0, queries = 0;
  const deps = {
    getAuthSessionGeneration: () => 1,
    assertAuthSessionGeneration: generation => assert.equal(generation, 1),
    submitSubjectBatch: async (project, input, notify) => {
      submits++;
      await notify('task');
      return { id: 'task' };
    },
    readSubjectGenerationTask: async (project, id, options) => {
      assert.deepEqual([project, id, options], ['p', 'task', { batch: true }]);
      return read(++queries);
    },
    setTimeout: resolve => resolve(),
  };
  const observe = new Function(...Object.keys(deps), 'return ' + observer.replace('export ', ''))(...Object.values(deps));
  const run = () => observe('p', { subject_ids: ['a', 'b'] }, {
    signal: controller.signal,
    onTaskCreated: id => events.push(id),
    onSubjectImage: (id, url) => events.push([id, url]),
    onSubjectError: (id, error) => events.push([id, error]),
    onComplete: () => events.push('complete'),
  });
  return { run, events, counts: () => [submits, queries] };
}
const image = { subject_id: 'a', image_url: '/a.webp' };
const second = { subject_id: 'b', image_url: '/b.webp' };
test('连续三次网络失败只保留原任务，不冒充成功', async () => {
  const h = setup(() => { throw Error('断网'); });
  await assert.rejects(h.run(), /断网/);
  assert.deepEqual(h.counts(), [1, 3]);
  assert.deepEqual(h.events, ['task']);
});
test('持续处理中达到上限不通知完成', async () => {
  const h = setup(() => ({ status: 'running' }));
  await assert.rejects(h.run(), /批量任务等待超时/);
  assert.deepEqual(h.counts(), [1, 200]);
  assert.deepEqual(h.events, ['task']);
});
test('断网恢复后只查原任务，结果去重并过滤无关主体', async () => {
  const h = setup(n => {
    if (n === 2) throw Error('断网');
    if (n > 3) throw Error('重复查询');
    return n === 1 ? { status: 'running', results: [image, { ...image, subject_id: 'other' }] }
      : { status: 'completed', state: 'succeeded', results: [image, second] };
  });
  await h.run();
  assert.deepEqual(h.events, ['task', ['a', '/a.webp'], ['b', '/b.webp'], 'complete']);
  assert.deepEqual(h.counts(), [1, 3]);
});
test('任务结束但缺少选中主体结果时不冒充成功', async () => {
  const h = setup(() => ({ state: 'succeeded', status: 'completed', results: [image] }));
  await assert.rejects(h.run(), /逐项结果不完整/);
  assert.deepEqual(h.events, ['task', ['a', '/a.webp']]);
});
test('原任务无法确认时立即停止，不重复提交', async () => {
  const h = setup(() => { throw Object.assign(Error('未知'), { code: 'TASK_UNKNOWN' }); });
  await assert.rejects(h.run(), { code: 'TASK_UNKNOWN' });
  assert.deepEqual(h.counts(), [1, 1]);
  assert.deepEqual(h.events, ['task']);
});
test('部分失败保留已成功图片并反馈失败主体', async () => {
  const h = setup(() => ({ state: 'failed', results: [image, { subject_id: 'b', error: '失败' }] }));
  await assert.rejects(h.run(), { code: 'BATCH_FAILED' });
  assert.deepEqual(h.events, ['task', ['a', '/a.webp'], ['b', '失败']]);
});
test('提交前取消不发请求，读取中取消不回写迟到结果', async () => {
  const c = new AbortController();
  const h = setup(() => { c.abort(); return { status: 'completed', results: [image, second] }; }, c);
  await assert.rejects(h.run(), { name: 'AbortError' });
  assert.deepEqual(h.events, ['task']);
  const stopped = setup(() => assert.fail(), c);
  await assert.rejects(stopped.run(), { name: 'AbortError' });
  assert.deepEqual(stopped.counts(), [0, 0]);
});
