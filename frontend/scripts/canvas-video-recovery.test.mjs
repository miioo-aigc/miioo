import test from 'node:test';
import { createMediaPlaybackSession } from '../src/utils/MediaPlaybackSession.js';

test('实际播放会话报错后换源并在同一次操作中继续播放', async () => {
  const played = [];
  const video = Object.assign(new EventTarget(), {
    currentTime: 0, src: 'old', pause() {}, load() { this.error = null; },
    async play() { played.push(this.src); },
  });
  const media = createMediaPlaybackSession(video, { network: new EventTarget() });
  try {
    const recovery = createVideoRecovery({ element: () => video, refresh: async () => ({ url: 'new' }), ...media });
    await recovery.start();
    video.error = { code: 4 };
    video.dispatchEvent(new Event('error'));
    await recovery.failed();
    assert.deepEqual(played, ['old', 'new']);
    assert.equal(media.getState().status, 'playing');
  } finally { media.dispose(); }
});
import assert from 'node:assert/strict';
import { createVideoRecovery, resolveVideoOnce, rememberPreviewPlayback, videoSource } from '../src/components/canvas/CanvasVideoRecovery.js';

test('节点暂停后旧请求报错，沉浸播放成功后一次点击切换到可用地址', async () => {
  const asset = { url: 'old' };
  const video = Object.assign(new EventTarget(), {
    src: 'old', currentTime: 2, pause() {}, load() { this.error = null; }, async play() {},
  });
  const media = createMediaPlaybackSession(video, { network: new EventTarget() });
  try {
    const session = createVideoRecovery({ asset, element: () => video, ...media });
    await session.start();
    session.cancel();
    video.error = { code: 2 };
    video.dispatchEvent(new Event('error'));
    await session.failed();
    rememberPreviewPlayback(asset, 'original');
    assert.equal(await session.start({}, true), true);
    assert.equal(video.src, 'original');
    assert.equal(media.getState().status, 'playing');
  } finally { media.dispose(); }
});

test('迟到的沉浸播放事件不能覆盖续期结果或延长有效期', async () => {
  const asset = { url: 'old', expiresAt: 1 };
  rememberPreviewPlayback(asset, 'expired');
  assert.equal(videoSource(asset), undefined);
  const video = { load() {} };
  const session = createVideoRecovery({ asset, element: () => video, refresh: async () => ({ url: 'fresh', expires_in: 60 }), play() {} });
  await session.start();
  rememberPreviewPlayback(asset, 'old');
  assert.equal(videoSource(asset), 'fresh');
});
function setup(refresh = async () => ({ url: 'new', expires_in: 1800 })) {
  let time = 0;
  const plays = [];
  const video = { src: 'old', load() {}, currentTime: 3 };
  const session = createVideoRecovery({ element: () => video, refresh, expiresIn: 1800,
    play: () => plays.push(video.src), pause() {}, now: () => time });
  return { session, plays, expire() { time = 1800001; } };
}
test('换地址后播放且不无限重试', async () => {
  const { session, plays } = setup();
  session.start(); await session.failed(); await session.failed();
  assert.deepEqual(plays, ['old', 'new']);
});
test('长时间停留后直接播放新地址', async () => {
  const { session, plays, expire } = setup(); expire(); await session.start();
  assert.deepEqual(plays, ['new']);
});
test('多选或退出时取消异步恢复', async () => {
  const { session, plays, expire } = setup(); expire(); const task = session.start(); session.cancel(); await task;
  assert.deepEqual(plays, []);
});
test('同一素材并发请求合并，完成后可再次刷新', async () => {
  let count = 0;
  const load = () => resolveVideoOnce('a', () => ++count);
  assert.deepEqual(await Promise.all([load(), load()]), [1, 1]); assert.equal(await load(), 2);
});

test('过期后首次挂载只请求新地址，重新挂载复用续期结果', async () => {
  const asset = { url: 'old', expiresAt: 10000, expires_in: 10 };
  let requests = 0;
  const played = [];
  for (let i = 0; i < 2; i++) {
    const video = { load() {}, currentTime: 0 };
    const session = createVideoRecovery({ asset, element: () => video, now: () => 11000,
      refresh: async () => { requests++; return { url: 'new', expires_in: 60 }; },
      play: () => played.push(video.src), pause() {} });
    await session.start();
  }
  assert.equal(requests, 1);
  assert.deepEqual(played, ['new', 'new']);
  assert.equal(asset.url, 'old');
});

test('续期期间回收旧元素，迟到响应不能锁死新元素', async () => {
  let video = { load() {} };
  const played = [];
  const session = createVideoRecovery({ asset: { url: 'old', expiresAt: 0 }, element: () => video,
    refresh: async () => ({ url: 'new' }), play: () => played.push(video.src), pause() {} });
  const first = session.start();
  video = { load() {} };
  await first;
  await session.start();
  assert.deepEqual(played, ['new']);
});

test('续期失败不请求已过期地址，下次点击仍能正常续期', async () => {
  let attempts = 0;
  const video = { load() {}, currentTime: 0 };
  const played = [];
  const session = createVideoRecovery({ asset: { url: 'old', expiresAt: 0 }, element: () => video,
    refresh: async () => {
      if (++attempts === 1) throw new Error('断网');
      return { url: 'new', expires_in: 60 };
    }, play: () => played.push(video.src), pause() {} });
  await session.start();
  assert.equal(video.src, undefined);
  await session.start();
  assert.deepEqual(played, ['new']);
});
