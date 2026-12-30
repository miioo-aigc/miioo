import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { readCanvasShareDocument, prepareCanvasShareMedia } from '../src/components/canvas/CanvasShareDocument.js';
import { coverStyle } from '../src/utils/CompositionTransform.js';

const api = readFileSync(new URL('../src/api/canvas.js', import.meta.url), 'utf8');
const sharedApi = api.slice(api.indexOf('function sharedCanvasUrl('), api.indexOf('export async function apiImportSharedCanvas(')).replace('export async', 'async');
const coverId = 'c0523f1b-3792-4987-a6c7-a2292e4ff241';
for (const variant of ['poster', 'thumbnail', '404']) {
  test(`公开剪辑封面签名：${variant}`, async () => {
    const calls = [];
    const url = `https://example.org/${variant}?signature=test`;
    const snapshot = { document: { schemaVersion: 1, engine: 'xyflow', businessBindings: [], records: [
      { id: 'item-1', type: 'free-canvas-node', x: 0, y: 0, props: { nodeType: 'clip', width: 16, height: 9,
        coverAssetId: coverId, coverTransform: { mode: 'cover' } } },
    ] } };
    const fetch = async (path, options) => {
      calls.push([path, options.credentials]);
      if (calls.length === 1) return Response.json(snapshot);
      return variant === '404' ? new Response(null, { status: 404 }) : Response.json({ assetId: coverId, url });
    };
    const read = new Function('fetch', 'BASE', 'UUID', sharedApi + '\nreturn apiGetSharedCanvas;')(fetch, '', /^[a-f0-9-]{36}$/i);
    const result = await read('token');
    const base = '/api/v1/canvas-shares/token';
    assert.deepEqual(calls, [[base, 'omit'], [`${base}/assets/${coverId}`, 'omit']]);
    const { data } = readCanvasShareDocument(result).nodes[0];
    assert.equal(data.nodeType, 'clip');
    if (variant === '404') assert.equal(data.asset, undefined);
    else {
      assert.equal(result.assets[0].media_type, 'image');
      assert.equal(data.asset.preview_url, url);
      assert.equal(coverStyle(data.coverTransform).objectFit, 'cover');
    }
  });
}

function graph(coverTransform, url = 'https://example.org/cover', coverAssetId = 'cover') {
  return readCanvasShareDocument({ document: { schemaVersion: 1, engine: 'xyflow', businessBindings: [],
    records: [{ id: 'item-1', type: 'free-canvas-node', x: 0, y: 0,
      props: { nodeType: 'clip', width: 16, height: 9, assetId: 'bbd7b3fe-39ef-47f5-ae55-f17583b0eb54', coverAssetId, coverTransform } }] },
    assets: [{ asset_id: 'cover', availability: 'ready', media_type: 'image', width: 90, height: 160, preview_url: url }] });
}

test('只读封面按工程比例构图，不把封面当成原素材', async () => {
  const result = await prepareCanvasShareMedia(graph({ version: 1, mode: 'manual', center_x: 0.5, center_y: 0.5, width: 2, height: 1 }));
  const { data } = result.nodes[0];
  assert.equal(data.asset.preview_url, 'https://example.org/cover');
  assert.notEqual(data.assetId, 'cover');
  assert.equal(data.readOnly, true);
  assert.ok(data.mediaSize.width > data.mediaSize.height);
  assert.equal(coverStyle(data.coverTransform).left, '-50%');
  assert.equal(coverStyle(data.coverTransform).borderRadius, 0);
});

test('缺失封面、非法地址和无效构图安全降级', () => {
  assert.equal(graph(null, undefined, null).nodes[0].data.asset, undefined);
  const data = graph({ mode: 'manual', width: -1 }, 'javascript:bad').nodes[0].data;
  assert.equal(data.asset?.preview_url, undefined);
  assert.equal(data.coverTransform, undefined);
  assert.equal(coverStyle(graph({ mode: 'cover' }).nodes[0].data.coverTransform).objectFit, 'cover');
  assert.equal(coverStyle({ mode: 'legacy_contain' }).objectFit, 'contain');
});
