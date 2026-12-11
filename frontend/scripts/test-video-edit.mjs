import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const calls = [];
let responses = [];
let task = {};
const context = vm.createContext({ console });
const dependency = new vm.SyntheticModule(['authFetch', 'getDisplayErrorMessage', 'readResponsePayload', 'waitForImageEditTask', 'validateSourceAsset'], function () {
  this.setExport('authFetch', async (url, options) => {
    calls.push({ url, body: options?.body && JSON.parse(options.body) });
    assert.ok(responses.length, `未预期请求 ${url}`);
    const response = responses.shift();
    return { ok: response.status < 400, status: response.status, json: async () => response.data };
  });
  this.setExport('getDisplayErrorMessage', (data, fallback) => data?.detail || fallback);
  this.setExport('readResponsePayload', async (response) => response.json());
  this.setExport('waitForImageEditTask', async () => task);
  this.setExport('validateSourceAsset', (source) => { if (!source.asset_id) throw new Error('缺少源资产'); return source.asset_id; });
}, { context });
const module = new vm.SourceTextModule(await readFile(new URL('../src/api/VideoEdit.js', import.meta.url), 'utf8'), {
  context, initializeImportMeta(meta) { meta.env = { VITE_API_BASE_URL: '' }; },
});
await module.link(() => dependency);
await module.evaluate();
const { videoEditPayload, submitVideoEdit, resolveVideoEdit } = module.namespace;
for (const [resolution, minimum, model] of [['1080P', 3, 'happyhorse-1.0-video-edit'], ['4K', 2, 'doubao-seedance-2.0']]) {
  assert.throws(() => videoEditPayload({ mode: 'upscale', resolution, duration: minimum - 0.001 }), /至少/);
  assert.throws(() => videoEditPayload({ mode: 'upscale', resolution, duration: NaN }), /时长/);
  assert.equal(videoEditPayload({ mode: 'upscale', resolution, duration: minimum }).body.model, model);
}
const subtitle = { mode: 'subtitle_remove', duration: 3, region: { x: 0, y: 0.88, width: 1, height: 0.12 } };
assert.throws(() => videoEditPayload({ mode: 'subtitle_remove' }), /时长/);
assert.throws(() => videoEditPayload({ ...subtitle, duration: 2.999 }), /至少3秒/);
for (const region of [null, {}, { x: 120, y: 0, width: 1, height: 1 }, { x: 0, y: 0, width: 0, height: 1 }, { x: NaN, y: 0, width: 1, height: 1 }, { x: 0, y: 0.9, width: 1, height: 0.2 }, { x: -0.1, y: 0, width: 1, height: 1 }]) {
  assert.throws(() => videoEditPayload({ ...subtitle, region }), /区域无效/);
}
assert.equal(videoEditPayload(subtitle).body.model, 'happyhorse-1.0-video-edit');
assert.equal(videoEditPayload({ ...subtitle, region: { x: 0.1, y: 0, width: 0.9000001, height: 1 } }).endpoint, 'subtitle-remove');
assert.throws(() => videoEditPayload({ mode: 'upscale', resolution: '2K', duration: 5 }), /1080P/);
assert.throws(() => videoEditPayload({ mode: 'trim', start_time: 0, end_time: 0.09, duration: 4 }), /0.1/);
assert.throws(() => videoEditPayload({ mode: 'trim', start_time: 0, end_time: 5, duration: 4 }), /超出/);
assert.throws(() => videoEditPayload({ mode: 'trim', start_time: 0, end_time: 601, duration: 700 }), /600/);
assert.equal(videoEditPayload({ mode: 'trim', start_time: 0.2, end_time: 0.3, duration: 4 }).body.end_time, 0.3);
const source = { asset_id: 'source' };
await assert.rejects(submitVideoEdit(source, { mode: 'upscale', resolution: '1080P', duration: 2 }), /至少/);
assert.equal(calls.length, 0);
responses = [{ status: 201, data: { id: 'frame', original_url: '/frame.png' } }];
const frame = await submitVideoEdit(source, { mode: 'frame_extract', timestamp: 1.234 });
assert.equal(calls[0].url, '/api/creation/videos/source/extract-frame');
assert.equal(JSON.stringify(calls[0].body), JSON.stringify({ timestamp: 1.234, format: 'png' }));
assert.equal((await resolveVideoEdit(frame, 'frame_extract')).asset_id, 'frame');
task = { status: 'completed', resource_ids: ['video'] };
responses = [{ status: 200, data: { id: 'video', video_url: '/video.mp4' } }];
assert.equal((await resolveVideoEdit({ task_id: 'task' }, 'upscale')).asset_id, 'video');
assert.equal(calls.at(-1).url, '/api/creation/videos/video');
task = { status: 'completed', resource_ids: [] };
await assert.rejects(resolveVideoEdit({ task_id: 'missing' }, 'subtitle_remove'), (error) => error.resultInvalid === true);
task = { status: 'completed', resource_ids: ['video'] };
responses = [{ status: 200, data: { id: 'video' } }];
await assert.rejects(resolveVideoEdit({ task_id: 'missing-url' }, 'subtitle_remove'), (error) => error.resultInvalid === true);
responses = [{ status: 503, data: {} }];
await assert.rejects(resolveVideoEdit({ task_id: 'unavailable' }, 'subtitle_remove'), (error) => error.status === 503);
await assert.rejects(resolveVideoEdit({ id: 'missing-url' }, 'trim'), /缺少/);
responses = [{ status: 503, data: { detail: '任务编排未开启' } }];
await assert.rejects(submitVideoEdit(source, { mode: 'upscale', resolution: '4K', duration: 4 }), /任务编排/);
const beforeSubtitle = calls.length;
await assert.rejects(submitVideoEdit(source, { ...subtitle, duration: 2 }), /至少3秒/);
assert.equal(calls.length, beforeSubtitle);
responses = [{ status: 201, data: { id: 'clean', video_url: '/clean.mp4' } }];
const clean = await submitVideoEdit(source, subtitle);
assert.equal(calls.at(-1).url, '/api/creation/videos/source/subtitle-remove');
assert.deepEqual(calls.at(-1).body.region, subtitle.region);
assert.equal((await resolveVideoEdit(clean, 'subtitle_remove')).video_url, '/clean.mp4');
for (const accepted of [{ task_id: 'task' }, { id: 'task' }]) {
  responses = [{ status: 202, data: accepted }, { status: 200, data: { id: 'clean', video_url: '/clean.mp4' } }];
  assert.equal((await resolveVideoEdit(await submitVideoEdit(source, subtitle), 'subtitle_remove')).id, 'clean');
}
for (const status of [400, 422, 501]) {
  responses = [{ status, data: { detail: '拒绝处理' } }];
  await assert.rejects(submitVideoEdit(source, subtitle), (error) => error.rejected && error.message === '拒绝处理');
}
responses = [{ status: 202, data: {} }];
await assert.rejects(submitVideoEdit(source, subtitle), /未返回任务编号/);
const frameSource = await readFile(new URL('../src/components/video-edit/VideoFrameModal.jsx', import.meta.url), 'utf8');
assert.match(frameSource, /onClick=\{download\}/);
assert.match(frameSource, /onExport: \(_blob, _index, timestamp\) => submission\.submit\(\{ mode: 'frame_extract', timestamp,/);
assert.match(frameSource, /onClick=\{exportFrame\}/);
assert.doesNotMatch(frameSource, /new File|onPrepare/);

const canvasSource = { ...source, canvasEditScope: 'canvas-1:node-1' };
const canvasModes = [
  { mode: 'upscale', resolution: '1080P', duration: 4, canvas_id: 'canvas-1' },
  { ...subtitle, canvas_id: 'canvas-1' },
  { mode: 'trim', start_time: 0.2, end_time: 0.3, duration: 4, canvas_id: 'canvas-1' },
  { mode: 'frame_extract', timestamp: 1.234, canvas_id: 'canvas-1' },
];
for (const options of canvasModes) {
  const payload = videoEditPayload(options);
  assert.equal(payload.body.canvas_id, 'canvas-1', `${options.mode} 参数应保留画布身份`);
  responses = [{ status: 201, data: { id: 'result', video_url: '/result.mp4', original_url: '/frame.png' } }];
  await submitVideoEdit(canvasSource, options);
  assert.equal(calls.at(-1).body.canvas_id, 'canvas-1', `${options.mode} 请求应携带画布身份`);
  assert.equal(Object.hasOwn(calls.at(-1).body, 'canvasEditScope'), false);
}
console.log('视频编辑测试通过：时长门槛、模型、剪辑边界、抽帧参数、异步回读、失败响应、下载与保存分离');
for (const data of ['Internal Server Error', '<html>Bad Gateway</html>']) {
  responses = [{ status: 500, data }];
  await assert.rejects(submitVideoEdit(source, canvasModes[2]), error =>
    error.status === 500 && /服务暂时异常/.test(error.message) && !error.rejected);
}
responses = [{ status: 200, data: 'Internal Server Error' }];
await assert.rejects(submitVideoEdit(source, canvasModes[2]), /无效结果/);
