import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCanvasNodes, duplicateCanvasNodes, pasteCanvasNodes } from '../src/components/canvas/CanvasNodeActions.js';
import { syncClips, linkClip } from '../src/components/canvas/ClipProject.js';

function setup(selected) {
  const position = { x: 0, y: 0 };
  return syncClips(linkClip([
    { id: 'img', type: 'image', selected, position, data: { label: '图片', asset: { asset_id: 'asset', asset_type: 'image', url: 'image.png' } } },
    { id: 'edit', type: 'clip', selected: true, position, data: { label: '剪辑' } },
  ], { source: 'img', target: 'edit' }));
}

test('单独创建副本保留原素材，片段与轨道设置独立', () => {
  const nodes = setup(false);
  const original = nodes[1].data.clip;
  const copy = syncClips(duplicateCanvasNodes(nodes)).at(-1);
  assert.notEqual(copy.id, 'edit');
  assert.deepEqual(copy.data.clip, original);
  copy.data.clip.segments[0].duration = 1;
  copy.data.clip.trackSettings.V1.excludeGaps = false;
  assert.notEqual(original.segments[0].duration, 1);
  assert.equal(original.trackSettings.V1.excludeGaps, true);
});

test('同时粘贴素材与工程，连线、素材箱和片段指向新素材并保留剪辑', () => {
  const nodes = setup(true);
  nodes[1].data.clip.segments[0].duration = 1;
  const clipboard = copyCanvasNodes(nodes);
  const [, , image, edit] = syncClips(pasteCanvasNodes(nodes, clipboard, { x: 10, y: 10 }));
  assert.notEqual(image.id, 'img');
  for (const list of [edit.data.referenceInputs, edit.data.clip.sources, edit.data.clip.segments]) {
    assert.deepEqual(list.map(item => item.sourceId), [image.id]);
  }
  assert.equal(edit.data.clip.segments[0].duration, 1);
  assert.equal(clipboard[1].data.clip.segments[0].sourceId, 'img');
});
