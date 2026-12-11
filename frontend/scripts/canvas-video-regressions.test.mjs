import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCanvasDocumentAssets } from '../src/components/canvas/CanvasAssetResolver.js';
import { createCanvasNode } from '../src/components/canvas/canvasNodeUtils.js';
import { readCanvasDocument, serializeCanvasDocument } from '../src/components/canvas/CanvasDocument.js';

const videoId = '12345678-1234-1234-1234-123456789abc';
const imageId = '12345678-1234-1234-1234-123456789def';

test('不可用视频仅失去预览，节点、连接和永久资产编号完整保留', async () => {
  const nodes = ['video', 'image'].map((type, index) => {
    const node = createCanvasNode(type, { x: index * 400, y: 0 }, type);
    node.data.asset = { asset_id: index ? imageId : videoId, asset_type: type };
    return node;
  });
  const before = serializeCanvasDocument(nodes, [{ id: 'edge', source: 'video', target: 'image' }]);
  const document = readCanvasDocument(before);
  const restored = await resolveCanvasDocumentAssets('canvas', document.nodes, async () => ({ items: [
    { asset_id: videoId, availability: 'unavailable', media_type: 'video', original_url: '/must-not-use.mp4' },
    { asset_id: imageId, availability: 'ready', media_type: 'image', original_url: '/good.png' },
  ] }));
  assert.equal(restored.length, 2);
  assert.equal(restored[0].data.asset.url, undefined);
  assert.equal(restored[0].data.asset.availability, 'unavailable');
  assert.equal(restored[1].data.asset.url, '/good.png');
  assert.deepEqual(serializeCanvasDocument(restored, document.edges), serializeCanvasDocument(document.nodes, document.edges));
});

for (const [field, availability] of [['missing_ids', 'missing'], ['forbidden_ids', 'forbidden']]) {
  test(`素材仅通过${field}返回时仍可打开画布`, async () => {
    const nodes = [{ id: 'video', type: 'video', data: { asset: { asset_id: videoId, asset_type: 'video' } } }];
    const restored = await resolveCanvasDocumentAssets('canvas', nodes, async () => ({ items: [], [field]: [videoId] }));
    assert.equal(restored[0].data.asset.availability, availability);
    assert.equal(restored[0].data.asset.asset_id, videoId);
    assert.equal(restored[0].data.asset.url, undefined);
  });
}

test('剪辑播放遮罩局限在视频画面，并为原生控制栏预留空间', () => {
  const css = readFileSync(new URL('../src/components/video-edit/VideoTrim.css', import.meta.url), 'utf8');
  assert.match(css, /\.trim-stage\s*\{[^}]*position:\s*relative/);
  const controls = readFileSync(new URL('../src/components/ui/VideoPlaybackControls.jsx', import.meta.url), 'utf8');
  assert.match(controls, /bottomInset = 48/);
  assert.match(controls, /bottom: bottomInset/);
});
