import test from 'node:test';
import assert from 'node:assert/strict';
import { createDurationProbes } from '../src/components/canvas/CanvasDurationProbes.js';
import { mediaSeconds, clipSources, syncClips } from '../src/components/canvas/ClipProject.js';

function nodesFor(asset, manual = false) {
  return [{ id: 'video', type: 'video', data: { asset: { asset_id: 'file', url: '/preview', ...asset } } },
    { id: 'clip', type: 'clip', data: { referenceInputs: [{ sourceId: 'video', manual }] } }];
}

test('资产库与画布连线读取秒和毫秒，手动素材不自动上轨', () => {
  for (const asset of [{ durationSeconds: '4.25' }, { metadata: { durationSeconds: 4.25 } }, { duration_ms: 4250 }]) {
    const manual = syncClips(nodesFor(asset, true));
    assert.equal(clipSources(manual, manual[1])[0].duration, 4.25);
    assert.equal(manual[1].data.clip.segments.length, 0);
    assert.equal(syncClips(nodesFor(asset))[1].data.clip.segments[0].duration, 4.25);
  }
});

test('预览失败改读原文件，失败后可手动重试，等待有效时长再上轨', t => {
  let nodes = nodesFor({ originalUrl: '/original' });
  const media = [];
  const probes = createDurationProbes(() => {
    const element = { removeAttribute() {}, load() {} };
    media.push(element);
    return element;
  }, mediaSeconds);
  t.after(() => probes.dispose());
  const update = fn => { nodes = syncClips(fn(nodes)); };
  probes.sync(nodes, update);
  media[0].onerror();
  assert.equal(media[1].src, '/original');
  media[1].onerror();
  probes.sync(nodes, update);
  assert.equal(media.length, 2);
  assert.equal(probes.retry('video', update), 'retry');
  assert.equal(probes.retry('video', update), 'loading');
  media[2].duration = Infinity;
  media[2].onloadedmetadata();
  media[2].duration = 5.75;
  media[2].ondurationchange();
  assert.equal(nodes[1].data.clip.segments[0].duration, 5.75);
});
