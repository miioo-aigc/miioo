import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAudioPaste } from '../src/components/canvas/CanvasAudioPaste.js';
import { copyCanvasNodes, pasteCanvasNodes } from '../src/components/canvas/CanvasNodeActions.js';

const audio = { type: 'audio', id: 'one', selected: true, position: { x: 1, y: 2 },
  data: { label: '录音', asset: { source: 'local-upload', asset_id: 'old', asset_type: 'audio' } } };
const options = { sourceId: 'A', canvasId: 'B', projectId: 'P', active: () => true,
  original: async (canvas, id) => {
    assert.deepEqual([canvas, id], ['A', 'old']);
    return 'data:audio/mpeg;base64,YWJj';
  } };

test('同画布、生成音频、资产库和视频不触发上传', () => {
  assert.equal(prepareAudioPaste([audio], { ...options, canvasId: 'A' }), null);
  for (const source of ['generation', 'asset-library']) {
    assert.equal(prepareAudioPaste([{ ...audio, data: { asset: { source } } }], options), null);
  }
  assert.equal(prepareAudioPaste([{ ...audio, type: 'video' }], options), null);
});

test('跨画布录音去重上传并以新编号等待登记，不改剪贴板', async () => {
  const contents = copyCanvasNodes([audio, { ...audio, id: 'two' }]);
  let count = 0;
  const ready = await prepareAudioPaste(contents, { ...options, upload: async (file, type, target) => {
    count++;
    assert.deepEqual([file.type, file.size, type, target.canvasId, target.projectId], ['audio/mpeg', 3, 'audio', 'B', 'P']);
    return { asset_id: 'new' };
  } });
  assert.equal(count, 1);
  assert.equal(contents[0].data.asset.asset_id, 'old');
  const pasted = pasteCanvasNodes([], ready, audio.position);
  assert.equal(pasted.length, 2);
  assert.ok(pasted.every(n => n.data.pendingMediaCopy && n.data.asset.asset_id === 'new'));
});

test('原件丢失、上传失败、会话失效均不生成副本', async () => {
  await assert.rejects(prepareAudioPaste([audio], { ...options, original: async () => null }), /原件/);
  await assert.rejects(prepareAudioPaste([audio], { ...options, upload: async () => null }), /上传/);
  await assert.rejects(prepareAudioPaste([audio], { ...options, active: () => false }), /未就绪/);
});
