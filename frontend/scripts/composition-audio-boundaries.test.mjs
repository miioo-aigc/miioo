import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { useCompositionEditorStore: store, serializeTimeline, clampNewDuration, durationClampOf } =
  await server.ssrLoadModule('/src/stores/compositionEditorStore.js');
afterEach(() => store.setState(store.getInitialState(), true));
function initSegment(segment) {
  store.setState({ ...store.getInitialState(), loaded: true, segments: [segment], selectedId: segment.id,
    trackSettings: { V1: { excludeGaps: false }, A1: { excludeGaps: false } } }, true);
}
const complete = { id: 'audio', assetId: 'asset', type: 'audio', track: 'A1', start: 0, offset: 0, duration: 6.08,
  sourceDuration: 6.08, speed: 1, useSourceEnd: true };
test('0.24秒音频新建及属性边界不扩大到0.5秒，未知时长不猜测源末尾', () => {
  assert.equal(clampNewDuration({ asset_type: 'audio', duration: 0.24 }), 0.24);
  store.getState().addAsset({ id: 'short', type: 'audio', duration: 0.24 });
  const short = store.getState().segments[0];
  assert.equal(short.duration, 0.24);
  assert.equal(short.useSourceEnd, true);
  assert.deepEqual(durationClampOf(short), { min: 0.001, max: 0.24 });
  store.getState().addAsset({ id: 'unknown', type: 'audio' });
  assert.equal(store.getState().segments[1].useSourceEnd, undefined);
});
test('短音频从草稿恢复保持原长，有资产与缺失资产两种情况都不补源末尾标记', async () => {
  for (const album of [[{ id: 'asset', type: 'audio', duration: 0.24 }], []]) {
    store.setState({ ...store.getInitialState(), album }, true);
    await store.getState().init({ projectId: 'p', compId: 'c', episodeId: 'e',
      compositions: [{ id: 'c', episodeId: 'e', timeline: [{ type: 'audio', clip_id: 'asset', track: 'A1', duration: 0.24 }] }] });
    assert.equal(store.getState().segments[0].duration, 0.24);
    assert.equal(store.getState().segments[0].useSourceEnd, undefined);
    assert.equal(serializeTimeline(store.getState().segments)[0].duration, 0.24);
  }
});
test('拆分左片固定终点，右片继承源末尾，倍速窗口及撤销重做保持正确', () => {
  const original = { ...complete, duration: 3.04, speed: 2 };
  initSegment(original); store.setState({ cursor: 1 });
  store.getState().splitSelected();
  const [left, right] = store.getState().segments;
  assert.equal(original.useSourceEnd, true);
  assert.equal(left.useSourceEnd, undefined); assert.equal(right.useSourceEnd, true);
  assert.equal(left.duration, 1); assert.equal(right.offset, 2);
  assert.equal(right.duration, 2.04);
  const output = serializeTimeline(store.getState().segments);
  assert.equal(output[0].useSourceEnd, undefined); assert.equal(output[1].useSourceEnd, true);
  store.getState().undo(); assert.deepEqual(store.getState().segments, [original]);
  store.getState().redo(); assert.deepEqual(store.getState().segments, [left, right]);
});
test('左裁保留真实末尾，右裁、手动改时长清除，倍速和音量不清除', () => {
  initSegment(complete); store.setState({ cursor: 2 }); store.getState().trimSelected('left');
  assert.equal(store.getState().segments[0].offset, 2); assert.equal(store.getState().segments[0].useSourceEnd, true);
  initSegment(complete); store.setState({ cursor: 2 }); store.getState().trimSelected('right');
  assert.equal(store.getState().segments[0].duration, 2); assert.equal(serializeTimeline(store.getState().segments)[0].useSourceEnd, undefined);
  initSegment(complete); store.getState().updateSegment('audio', { duration: 4 });
  assert.equal(store.getState().segments[0].useSourceEnd, undefined);
  initSegment(complete); store.getState().setSpeed('audio', 2);
  assert.equal(store.getState().segments[0].duration, 3.04); assert.equal(store.getState().segments[0].useSourceEnd, true);
  store.getState().updateSegment('audio', { volume: 0 }); assert.equal(store.getState().segments[0].useSourceEnd, true);
});
test('旧音频拆分不自动转为源末尾，视频分离原声不擅自改变用户区间', () => {
  const legacy = { ...complete }; delete legacy.useSourceEnd;
  initSegment(legacy); store.setState({ cursor: 1 }); store.getState().splitSelected();
  assert.ok(store.getState().segments.every(item => !item.useSourceEnd));
  initSegment({ id:'video', assetId:'same', type:'video', track:'V1', start:0, offset:1, duration:2,
    sourceDuration:6.08, speed:2, hasAudio:true, sourceId:'video-node' });
  store.getState().detachAudio('video');
  const [video, audio] = store.getState().segments;
  assert.equal(video.hasAudio, false); assert.equal(audio.assetId, video.assetId);
  assert.equal(audio.sourceId, 'video-node');
  assert.equal(audio.offset, 1); assert.equal(audio.duration, 2); assert.equal(audio.speed, 2);
  assert.equal(audio.useSourceEnd, undefined);
});
