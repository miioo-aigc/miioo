import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getClonePresentation, validateRecording, VOICE_PREVIEW_TEXT } from '../src/utils/VoiceClonePolicy.js';
import { buildDubbingVoiceModify } from '../src/utils/DubbingVoiceSettings.js';
import { recordingToWave } from '../src/utils/RecordingWave.js';
test('录音时长和文件大小边界', () => {
  assert.throws(() => validateRecording(9.99, 100));
  assert.throws(() => validateRecording(301, 100));
  assert.throws(() => validateRecording(20, 20000001));
  assert.doesNotThrow(() => validateRecording(300, 19200044));
});
test('终态不显示无限生成，未知结果不自动重试收费', () => {
  for (const cloneStatus of ['failed', 'expired', 'canceled', 'unknown']) assert.equal(getClonePresentation({ cloneStatus }).waiting, false);
  assert.equal(getClonePresentation({ cloneStatus: 'pending' }).waiting, true);
  assert.equal(getClonePresentation({ generationError: 'timeout', uncertain: true }).label, '结果待确认');
});
test('创作画布效果共用映射及数值限制', () => {
  assert.equal(buildDubbingVoiceModify({}), undefined);
  assert.deepEqual(buildDubbingVoiceModify({ toneValues: { brightness: 200, softness: -3 }, selectedEffects: ['echo', 'telephone'] }), { pitch: 100, intensity: -3, sound_effects: 'lofi_telephone' });
  assert.ok(VOICE_PREVIEW_TEXT.length < 1000);
});

test('转码输出真实32kHz单声道16-bit WAV，并释放解码上下文', async (t) => {
  let closed = false;
  const previousAudio = globalThis.AudioContext;
  const previousOffline = globalThis.OfflineAudioContext;
  t.after(() => {
    if (previousAudio) globalThis.AudioContext = previousAudio;
    else delete globalThis.AudioContext;
    if (previousOffline) globalThis.OfflineAudioContext = previousOffline;
    else delete globalThis.OfflineAudioContext;
  });
  globalThis.AudioContext = class {
    async decodeAudioData() { return { duration: 10 }; }
    async close() { closed = true; }
  };
  globalThis.OfflineAudioContext = class {
    constructor(channels, length, sampleRate) {
      assert.equal(channels, 1);
      this.audio = { length, sampleRate, duration: length / sampleRate, numberOfChannels: channels, getChannelData: () => new Float32Array(length).fill(0.5) };
    }
    createBufferSource() { return { connect() {}, start() {} }; }
    async startRendering() { return this.audio; }
  };
  const file = await recordingToWave(new Blob(['sample']));
  const bytes = await file.arrayBuffer();
  const view = new DataView(bytes);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), 'RIFF');
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 32000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(file.size, 640044);
  assert.equal(file.type, 'audio/wav');
  assert.equal(closed, true);
});
