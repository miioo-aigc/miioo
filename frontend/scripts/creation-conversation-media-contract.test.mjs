import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCreationResultCards } from '../src/components/creation/CreationResultData.js';
import { conversationDownloadFilename } from '../src/components/creation/CreationConversationDownload.js';
import { downloadBlob } from '../src/utils/downloadBlob.js';

test('历史模型标识和配音参数从轮次完整传到结果卡', () => {
  const [card] = buildCreationResultCards([{ id: 'round', modelId: 'stable-model', model: '旧显示名称',
    voiceId: 'voice', voiceName: '音色', speed: 1.4, pitch: -2, volume: 0.7, advancedEnabled: true,
    cards: [{ id: 'out', type: 'audio' }] }]);
  assert.equal(card.modelId, 'stable-model');
  assert.deepEqual([card.voiceId, card.speed, card.pitch, card.volume, card.advancedEnabled], ['voice', 1.4, -2, 0.7, true]);
});

test('下载后缀匹配返回媒体格式，配音文件名去掉控制标记', () => {
  for (const [type, media, extension] of [['video/webm', 'video', 'webm'], ['audio/wav', 'audio', 'wav'],
    ['audio/mpeg', 'audio', 'mp3'], ['image/jpeg', 'image', 'jpg'], ['', 'video', 'mp4']]) {
    assert.equal(conversationDownloadFilename(new Blob(['x'], { type }), { type: media, prompt: '验收' }), '验收.' + extension);
  }
  assert.equal(conversationDownloadFilename(new Blob(['x'], { type: 'audio/wav' }), { type: 'audio', prompt: '{happy}你好{/happy}<#1#>' }), '你好.wav');
});

test('下载保存创建临时链接且延迟释放Blob地址', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const events = []; let callback; let anchor;
  try {
    URL.createObjectURL = () => 'blob:test-download';
    URL.revokeObjectURL = (url) => events.push(['revoke', url]);
    globalThis.document = { createElement: () => (anchor = { click: () => events.push(['click', anchor.download, anchor.href]) }),
      body: { appendChild: () => events.push(['append']), removeChild: () => events.push(['remove']) } };
    globalThis.window = { setTimeout: (fn, delay) => { callback = fn; assert.equal(delay, 1000); } };
    downloadBlob(new Blob(['download']), '验收.wav');
    assert.deepEqual(events, [['append'], ['click', '验收.wav', 'blob:test-download'], ['remove']]);
    callback();
    assert.deepEqual(events.at(-1), ['revoke', 'blob:test-download']);
  } finally {
    globalThis.document = originalDocument; globalThis.window = originalWindow;
    URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke;
  }
});
