import test from 'node:test';
import assert from 'node:assert/strict';
import { getCanvasOriginalImage, getCanvasImagePreview, getCanvasImageSources, getCanvasVideoPoster } from '../src/components/canvas/CanvasMediaSources.js';
import { prepareCanvasMediaAsset } from '../src/components/canvas/CanvasMediaSize.js';
import { toCanvasAsset } from '../src/components/canvas/CanvasAssets.js';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createVideoRecovery, videoSource } from '../src/components/canvas/CanvasVideoRecovery.js';
import { shouldPauseCanvasVideo } from '../src/components/canvas/CanvasVideoInteraction.js';

test('卡片优先缩略图，兼容预览图及缺失回退，保留原文件', () => {
  const asset = { thumbnail_url: '/thumb.jpg', previewUrl: '/preview.jpg', url: '/original.jpg' };
  assert.equal(getCanvasImagePreview(asset), '/thumb.jpg');
  assert.equal(getCanvasImagePreview({ preview_url: '/preview.jpg', url: '/original.jpg' }), '/preview.jpg');
  assert.equal(getCanvasImagePreview({ url: '/original.jpg' }), '/original.jpg');
  assert.deepEqual(getCanvasImageSources({
    thumbnailUrl: '/thumb.webp', previewUrl: '/preview.webp', originalUrl: '/original.png', url: '/original.png',
  }), ['/thumb.webp', '/preview.webp', '/original.png']);
  assert.equal(asset.url, '/original.jpg');
  assert.equal(getCanvasVideoPoster({ thumbnail_url: '/thumb.jpg', posterUrl: '/poster.jpg', url: '/video.mp4' }), '/thumb.jpg');
  assert.equal(getCanvasVideoPoster({ url: '/video.mp4' }), undefined);
  const imported = toCanvasAsset({ assetType: 'video', fileUrl: '/video.mp4', url: '/thumb.jpg' }, 'video');
  assert.equal(imported.url, '/video.mp4');
  assert.equal(getCanvasVideoPoster(imported), '/thumb.jpg');
});

test('缺少尺寸时使用缩略图或封面探测，不额外读取原图和视频', async (t) => {
  const previous = globalThis.Image;
  const requests = [];
  globalThis.Image = class {
    set src(value) {
      requests.push(value);
      this.naturalWidth = 1600;
      this.naturalHeight = 900;
      queueMicrotask(() => this.onload());
    }
  };
  t.after(() => { if (previous === undefined) delete globalThis.Image; else globalThis.Image = previous; });
  for (const asset_type of ['image', 'video']) {
    const asset = { asset_type, thumbnailUrl: '/thumb.jpg', url: '/original' };
    const prepared = await prepareCanvasMediaAsset(asset);
    assert.equal(prepared.url, '/original');
    assert.equal(prepared.width, 1600);
    assert.equal(prepared.height, 900);
  }
  assert.deepEqual(requests, ['/thumb.jpg', '/thumb.jpg']);
});

test('有封面时仅改变选中状态不加载，明确点击播放后才加载并播放', () => {
  const source = readFileSync(new URL('../src/components/canvas/CanvasVideoPlayer.jsx', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('  const videoRef'), source.indexOf('  return <div'));
  let loads = 0;
  let plays = 0;
  const video = { getAttribute: () => video.src, load: () => loads++, play: async () => plays++, pause() {} };
  const createPlayer = (effects) => vm.runInNewContext('(function(src, poster, active, refreshSource, asset = { url: src }, multiSelected = false) {' + body + '; return { videoRef, startFromCenterButton }; })', {
    videoSource,
    watchCanvasPlayback: () => () => {},
    useCanvasPreview: () => [{ current: null }, true], // 可视区内，未选中时也已挂载
    useCanvasMediaRelease: (ref, mounted) => effects.push(() => {
      assert.equal(mounted, true);
      assert.equal(ref.current, video);
    }),
    useVideoRecovery: (media, ref, refresh, asset) => {
      const recovery = createVideoRecovery({ ...media, element: () => ref.current, refresh, asset });
      return { play: recovery.start, pause: recovery.cancel, retry: () => recovery.start({}, true) };
    },
    useCanvasVideoAutoplay: () => {},
    useRef: (current) => ({ current }), useEffect: (effect) => { effects.push(effect); },
    useMediaPlayback: ref => ({ pause: () => ref.current?.pause(), play: (options) => ref.current?.play(options) }),
    document: { addEventListener: () => {}, removeEventListener: () => {} },
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    hasBlockingDialog: () => false,
  });
  const inactiveEffects = [];
  const inactive = createPlayer(inactiveEffects)('/original.mp4', '/poster.jpg', false);
  inactive.videoRef.current = video;
  inactiveEffects.forEach(effect => effect());

  assert.equal(video.src, undefined);
  assert.equal(loads, 0);
  assert.equal(plays, 0);
  const activeEffects = [];
  const active = createPlayer(activeEffects)('/original.mp4', '/poster.jpg', true);
  active.videoRef.current = video;
  activeEffects.forEach(effect => effect());

  assert.equal(video.src, undefined);
  assert.equal(loads, 0);
  assert.equal(plays, 0);
  active.startFromCenterButton();
  assert.equal(video.src, '/original.mp4');
  assert.equal(loads, 1);
  assert.equal(plays, 1);
});

test('详情优先原图及文件地址，卡片继续使用缩略图', () => {
  for (const key of ['originalUrl', 'original_url', 'fileUrl', 'file_url', 'persistentUrl', 'uploaded_url']) {
    const asset = { [key]: '/full.png', url: '/preview.webp', thumbnailUrl: '/thumb.webp' };
    assert.equal(getCanvasOriginalImage(asset), '/full.png');
    assert.equal(getCanvasImagePreview(asset), '/thumb.webp');
  }
});
