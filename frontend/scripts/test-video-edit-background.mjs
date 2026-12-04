import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { create } from 'zustand';

const saved = [];
const toasts = [];
const storage = new Map();
let submits = 0;
let reads = 0;
let finish;
let fail;
let resumeQuery;
const submitted = [];
const payloadOptions = [];
const context = vm.createContext({
  console,
  setTimeout: (callback) => { resumeQuery = callback; },
  sessionStorage: { get length() { return storage.size; }, key: (i) => [...storage.keys()][i], getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) },
  window: { dispatchEvent: () => {} },
  CustomEvent: class {},
});
const exports = {
  openVideoFrameDestination: () => {},
  create,
  validateSourceAsset: (source) => { if (!source?.asset_id) throw new Error('缺少资产'); return source.asset_id; },
  videoEditPayload: (options) => { payloadOptions.push(options); if (options.duration < 3) throw new Error('时长不足'); },
  submitVideoEdit: async (source, options) => { submits++; submitted.push({ source, options }); return { task_id: 'task' }; },
  resolveVideoEdit: () => { reads++; return new Promise((resolve, reject) => { finish = resolve; fail = reject; }); },
  showGlobalToast: (...args) => toasts.push(args),
  invalidate: () => {},
  useCreationStore: { getState: () => ({
    addGeneration: (...args) => saved.push(args), updateHistoryMeta: () => {},
    deleteGeneration: (type, id) => {
      const index = saved.findIndex(([tab, item]) => tab === type && item.id === id);
      if (index >= 0) saved.splice(index, 1);
    },
    replaceGeneration: (type, id, generation) => {
      const index = saved.findIndex(([tab, item]) => tab === type && item.id === id);
      if (index < 0) saved.push([type, generation]);
      else saved[index] = [type, generation];
    },
  }) },
  normalizeCreationHistoryItem: (result) => result,
};
const dependency = new vm.SyntheticModule(Object.keys(exports), function () {
  for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
}, { context });
const module = new vm.SourceTextModule(await readFile(new URL('../src/stores/videoEditStore.js', import.meta.url), 'utf8'), { context });
await module.link(() => dependency);
await module.evaluate();
const { runVideoEdit, useVideoEditStore, videoEditKey } = module.namespace;
const source = { asset_id: 'source', canvas_id: 'canvas-1' };
const options = { mode: 'upscale', resolution: '1080P', duration: 4 };
const key = videoEditKey(source, 'upscale');
await runVideoEdit(source, { ...options, duration: 2 });
assert.equal(submits, 0);
assert.equal(saved.length, 0);
assert.equal(useVideoEditStore.getState().tasks[key], undefined);
let notifications = 0;
const unsubscribe = useVideoEditStore.subscribe(() => notifications++);
const job = runVideoEdit(source, options);
assert.equal(useVideoEditStore.getState().tasks[key].active, true, '视频超清首次提交立即展开结果区');
assert.equal(useVideoEditStore.getState().tasks[key].busy, true);
await new Promise(setImmediate);
assert.equal(useVideoEditStore.getState().tasks[key].busy, true);
assert.equal(submitted.at(-1).source.canvas_id, 'canvas-1');
assert.equal(submitted.at(-1).options.canvas_id, 'canvas-1');
assert.equal(Object.hasOwn(submitted.at(-1).options, 'canvasEditScope'), false);
assert.equal(saved.length, 1);
assert.equal(saved[0][1].cards[0].status, 'loading');
const placeholderId = saved[0][1].id;
unsubscribe();
const before = notifications;
await runVideoEdit(source, options);
assert.equal(submits, 1);
finish({ id: 'result', video_url: '/result.mp4' });
await job;
assert.equal(notifications, before);
assert.equal(saved.length, 1);
assert.equal(saved[0][1].id, placeholderId);
assert.equal(saved[0][1].video_url, '/result.mp4');
assert.equal(storage.size, 0);
assert.equal(useVideoEditStore.getState().tasks[key].result.video_url, '/result.mp4');
assert.equal(useVideoEditStore.getState().tasks[key].busy, false);
const second = runVideoEdit(source, options);
await new Promise(setImmediate);
fail(Object.assign(new Error('读取失败'), { status: 503 }));
await new Promise(setImmediate);
assert.equal(useVideoEditStore.getState().tasks[key].busy, true);
assert.equal(useVideoEditStore.getState().tasks[key].pending.source.canvas_id, 'canvas-1');
assert.equal(useVideoEditStore.getState().notices.length, 0);
assert.equal(saved.length, 2);
assert.equal(saved[1][1].cards[0].status, 'loading');
const submitsBeforeRecoveryQuery = submits;
await runVideoEdit(source, options);
assert.equal(submits, submitsBeforeRecoveryQuery, '查询原任务时不得重新提交');
resumeQuery();
await new Promise(setImmediate);
assert.equal(submits, 2);
assert.equal(reads, 3);
assert.equal(saved.length, 2);
assert.equal(saved[1][1].cards[0].status, 'loading');
finish({ id: 'result2', video_url: '/result2.mp4' });
await second;
assert.equal(useVideoEditStore.getState().tasks[key].result.id, 'result2');
assert.equal(useVideoEditStore.getState().tasks[key].error, '');
const subtitle = runVideoEdit(source, { mode: 'subtitle_remove', duration: 4 });
assert.equal(useVideoEditStore.getState().tasks[videoEditKey(source, 'subtitle_remove')].active, true, '去字幕首次提交立即展开结果区');
await new Promise(setImmediate);
assert.equal(saved[2][1].cards[0].status, 'loading');
finish({ id: 'subtitle-result', video_url: '/subtitle.mp4' });
await subtitle;
assert.equal(saved.length, 3);
assert.equal(saved[2][1].video_url, '/subtitle.mp4');
let closed = 0;
const trimOptions = { mode: 'trim', start_time: 0, end_time: 3, duration: 4 };
await runVideoEdit({}, trimOptions, () => closed++);
await runVideoEdit(source, { ...trimOptions, duration: 0 }, () => closed++);
assert.equal(closed, 0);
assert.equal(saved.length, 3);
const trim = runVideoEdit(source, trimOptions, () => closed++);
assert.equal(closed, 1);
assert.equal(saved[3][1].cards[0].status, 'loading');
assert.equal(toasts.at(-1)[0], '正在保存剪辑片段');
await new Promise(setImmediate);
await runVideoEdit(source, trimOptions, () => closed++);
assert.equal(closed, 1);
finish({ id: 'trim-result', video_url: '/trim.mp4' });
await trim;
assert.equal(saved.length, 4);
assert.equal(saved[3][1].video_url, '/trim.mp4');
assert.equal(toasts.at(-1)[0], '剪辑片段已保存');
const trimFailure = runVideoEdit(source, trimOptions, () => closed++);
await new Promise(setImmediate);
assert.equal(saved.length, 5);
fail(Object.assign(new Error('剪辑任务失败'), { terminal: true }));
await trimFailure;
assert.equal(saved.length, 4);
assert.equal(saved[3][1].video_url, '/trim.mp4');
assert.equal(useVideoEditStore.getState().notices[0].message, '剪辑任务失败');
assert.equal(toasts.at(-1)[0], '正在保存剪辑片段');
assert.equal(useVideoEditStore.getState().tasks[videoEditKey(source, 'trim')].busy, false);
useVideoEditStore.getState().dismissNotice();
assert.equal(useVideoEditStore.getState().notices.length, 0);
for (const mode of ['upscale', 'subtitle_remove']) {
  const count = saved.length;
  const toastCount = toasts.length;
  const failedJob = runVideoEdit(source, { ...options, mode });
  await new Promise(setImmediate);
  assert.equal(saved.length, count + 1);
  fail(Object.assign(new Error('上游生成失败'), { terminal: true }));
  await failedJob;
  assert.equal(saved.length, count);
  assert.equal(storage.size, 0);
  assert.equal(toasts.length, toastCount);
  assert.equal(useVideoEditStore.getState().notices[0].message, '上游生成失败');
  useVideoEditStore.getState().dismissNotice();
}
console.log('后台视频任务测试通过：校验、卸载后写回、去重、恢复、剪辑即时关闭、失败移除与确认通知');

for (const mode of ['upscale', 'subtitle_remove', 'trim', 'frame_extract']) {
  const canvasSource = {
    ...source,
    canvas_id: 'canvas-loop',
    canvasEditScope: 'canvas-loop:node',
  };
  assert.notEqual(videoEditKey(canvasSource, mode), videoEditKey(source, mode));
  const beforeSaved = saved.length;
  const job = runVideoEdit(canvasSource, { ...options, mode, persistToCreation: false, suppressSuccessToast: true });
  assert.equal(useVideoEditStore.getState().tasks[videoEditKey(canvasSource, mode)].active, true);
  await new Promise(setImmediate);
  assert.equal(saved.length, beforeSaved, '画布不创建创作页占位');
  assert.equal(submitted.at(-1).source.canvas_id, 'canvas-loop');
  assert.equal(submitted.at(-1).options.canvas_id, 'canvas-loop');
  assert.equal(Object.hasOwn(submitted.at(-1).options, 'canvasEditScope'), false);
  assert.equal(Object.hasOwn(payloadOptions.at(-1), 'canvasEditScope'), false);
  finish({ id: `canvas-${mode}`, video_url: '/canvas.mp4', original_url: '/frame.png' });
  const result = await job;
  assert.equal(result.id, `canvas-${mode}`);
  assert.equal(saved.length, beforeSaved, '画布完成不写回创作页');
}
console.log('画布四类任务隔离和结果返回通过');

useVideoEditStore.setState({ ownerId: 'owner' });
const malformed = runVideoEdit(source, options);
await new Promise(setImmediate);
fail(Object.assign(new Error('缺少资产编号'), { resultInvalid: true }));
await malformed;
assert.equal(useVideoEditStore.getState().tasks[key].busy, false);
assert.equal(useVideoEditStore.getState().tasks[key].placeholder, null);
assert.ok(storage.size);
const beforeRecovery = submits;
useVideoEditStore.setState({ tasks: {} });
module.namespace.recoverVideoEdits('other');
await new Promise(setImmediate);
assert.equal(useVideoEditStore.getState().tasks[key], undefined);
module.namespace.recoverVideoEdits('owner');
await new Promise(setImmediate);
assert.equal(useVideoEditStore.getState().tasks[key].busy, true);
assert.equal(submits, beforeRecovery);
finish({ id: 'recovered', video_url: '/recovered.mp4' });
await new Promise(setImmediate);
assert.equal(storage.size, 0);
assert.equal(useVideoEditStore.getState().tasks[key].result.id, 'recovered');
console.log('异常结果暂停、跨账号隔离、刷新恢复原任务通过');

const uncertainBefore = submits;
storage.set(key, JSON.stringify({ ownerId: 'owner', source, options, uncertain: true }));
useVideoEditStore.setState({ tasks: {} });
const uncertainRetry = runVideoEdit(source, options);
await new Promise(setImmediate);
assert.equal(submits, uncertainBefore + 1, '历史受理不明记录允许创建新编辑任务');
finish({ id: 'uncertain-retry', video_url: '/uncertain-retry.mp4' });
await uncertainRetry;
assert.equal(useVideoEditStore.getState().tasks[key].result.id, 'uncertain-retry');
console.log('历史受理不明记录不再阻止新视频编辑任务');
