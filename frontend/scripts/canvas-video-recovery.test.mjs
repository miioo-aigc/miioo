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
import { createVideoRecovery, resolveVideoOnce } from '../src/components/canvas/CanvasVideoRecovery.js';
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
