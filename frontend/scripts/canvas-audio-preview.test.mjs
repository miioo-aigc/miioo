import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { playCanvasAudio, releaseCanvasAudio } from '../src/components/canvas/CanvasAudioPlayback.js';
import { createMediaPlaybackSession } from '../src/utils/MediaPlaybackSession.js';

test('节点与历史版本连续切换只播放最后一条，旧请求完成或卡片卸载不影响当前播放', async t => {
  function player() {
    const audio = Object.assign(new EventTarget(), {
      currentTime: 12, paused: true,
      play() { this.paused = false; return new Promise(resolve => { this.finish = resolve; }); },
      pause() { this.paused = true; },
    });
    const session = createMediaPlaybackSession(audio, { network: new EventTarget() });
    t.after(() => { releaseCanvasAudio(session.pause); session.dispose(); });
    return { audio, session };
  }
  const node = player(), first = player(), last = player();
  const started = playCanvasAudio(node.session);
  node.audio.finish();
  await started;
  const pending = playCanvasAudio(first.session);
  assert.equal(node.session.getState().status, 'paused');
  assert.equal(node.audio.currentTime, 12);
  const latest = playCanvasAudio(last.session);
  last.audio.finish();
  first.audio.finish();
  assert.equal(await latest, true);
  assert.equal(await pending, false);
  assert.deepEqual([node, first, last].map(p => p.audio.paused), [true, true, false]);
  releaseCanvasAudio(first.session.pause);
  const resumed = playCanvasAudio(node.session);
  assert.equal(last.audio.paused, true);
  node.audio.finish();
  assert.equal(await resumed, true);
});

test('从头播放在播放和暂停状态归零并播放，阻止卡片冒泡，未就绪时不操作', () => {
  const source = readFileSync(new URL('../src/components/canvas/CanvasAudioPlayer.jsx', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf('  function restartPlayback('), source.indexOf('  return <div'));
  for (const paused of [true, false]) {
    const calls = [];
    const audio = { currentTime: 180, paused };
    const context = vm.createContext({
      playCanvasAudio,
      audioRef: { current: audio }, url: '/long.mp3', failed: false, loading: false,
      setCurrentTime: value => calls.push(['time', value]),
      media: { pause: () => { audio.paused = true; calls.push('pause'); }, play: () => { calls.push(['play', audio.currentTime]); audio.paused = false; } },
    });
    vm.runInContext(handler, context);
    context.restartPlayback({ stopPropagation: () => calls.push('stop') });
    assert.equal(audio.currentTime, 0);
    assert.equal(audio.paused, false);
    assert.deepEqual(calls, ['stop', 'pause', ['time', 0], ['play', 0]]);
    releaseCanvasAudio(context.media.pause);
    for (const state of [{ loading: true }, { failed: true }, { url: '' }]) {
      Object.assign(context, { loading: false, failed: false, url: '/long.mp3' }, state);
      audio.currentTime = 120;
      calls.length = 0;
      context.restartPlayback({ stopPropagation: () => calls.push('stop') });
      assert.equal(audio.currentTime, 120);
      assert.deepEqual(calls, ['stop']);
    }
  }
});

test('音频台词复用创作页高级标记预览，保留字号和滚动容器', () => {
  const source = readFileSync(new URL('../src/components/canvas/CanvasAudioPlayer.jsx', import.meta.url), 'utf8');
  assert.match(source, /import CreationDubbingPromptPreview from '\.\.\/creation\/CreationDubbingPromptPreview'/);
  assert.match(source, /className="canvas-node__transcript"/);
  assert.doesNotMatch(source, /nowheel|onWheel/);
  assert.match(source, /<CreationDubbingPromptPreview\s+prompt=\{transcript\}/);
  assert.match(source, /fontSize: 'inherit', lineHeight: 'inherit'/);
});

test('音频只显示总时长模式复用同一播放器，不显示当前进度', () => {
  const source = readFileSync(new URL('../src/components/canvas/CanvasAudioPlayer.jsx', import.meta.url), 'utf8');
  assert.match(source, /function formatDuration\(seconds\)/);
  assert.match(source, /timeMode === 'duration' \? formatDuration\(duration\)/);
  assert.match(source, /timeMode = 'progress'/);
});
