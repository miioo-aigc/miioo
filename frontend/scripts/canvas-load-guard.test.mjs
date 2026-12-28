import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCanvasStage } from '../src/components/canvas/CanvasLoadGuard.js';
import { prepareCanvasMediaAsset } from '../src/components/canvas/CanvasMediaSize.js';

test('资源超时即取消，忽略不响应取消的迟到结果', async () => {
  const controller = new AbortController();
  let finish;
  let writes = 0;
  const pending = loadCanvasStage(controller, 5, '资源恢复', () => new Promise(resolve => { finish = resolve; }));
  await assert.rejects(pending.then(() => writes++), /资源恢复超时/);
  assert.equal(controller.signal.aborted, true);
  finish([]);
  await Promise.resolve();
  assert.equal(writes, 0);
  await assert.rejects(loadCanvasStage(controller, 5, '文档', () => writes++), /超时/);
  assert.equal(writes, 0);
});

test('成功读取不会取消后续任务，卸载可提前结束等待', async () => {
  const controller = new AbortController();
  assert.equal(await loadCanvasStage(controller, 20, '文档', () => 42), 42);
  assert.equal(controller.signal.aborted, false);
  const pending = loadCanvasStage(controller, 1000, '资源', () => new Promise(() => {}));
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('图片和视频共享四个探测名额，失败不丢素材且允许重试', async t => {
  const active = new Set();
  let peak = 0;
  class Media {
    set src(url) {
      active.add(this);
      peak = Math.max(peak, active.size);
      setImmediate(() => {
        active.delete(this);
        if (url.includes('bad')) return this.onerror();
        this.videoWidth = this.naturalWidth = 640;
        this.videoHeight = this.naturalHeight = 480;
        (this.onload || this.onloadedmetadata)();
      });
    }
    load() {}
  }
  const before = [globalThis.Image, globalThis.document];
  t.after(() => { [globalThis.Image, globalThis.document] = before; });
  globalThis.Image = Media;
  globalThis.document = { createElement: () => new Media() };
  const assets = Array.from({ length: 60 }, (_, i) => ({ asset_type: i % 2 ? 'image' : 'video', url: `https://test.invalid/${i}` }));
  const result = await Promise.all(assets.map(prepareCanvasMediaAsset));
  assert.equal(peak, 4);
  assert.ok(result.every(item => item.width === 640));
  const bad = { asset_type: 'image', url: 'https://test.invalid/bad' };
  assert.equal(await prepareCanvasMediaAsset(bad), bad);
  const retry = prepareCanvasMediaAsset(bad);
  assert.equal(active.size, 1);
  assert.equal(await retry, bad);
});

test('编辑、导出和分享注册节点均复用局部重试，加载失败关闭保存入口', () => {
  const source = name => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
  const page = source('pages/CanvasPage.jsx');
  assert.match(page, /clipOutput:\s*guardNode\(ClipOutput\)/);
  assert.match(page, /const failLoad = message => \{\s*saveSessionRef.current = null;\s*controller.abort\(\);\s*setError\(message\)/);
  assert.match(page, /enabled: !example && loadedCanvasId === canvasId && !error/);
  assert.match(page, /saveSessionRef.current\?\.canvasId !== canvasId\) return false/);
  assert.equal(source('components/canvas/CanvasNodeTypes.js').match(/: guardNode\(/g).length, 6);
  assert.equal(source('components/canvas/SharedCanvasGraph.jsx').match(/: guardNode\(/g).length, 2);
});
