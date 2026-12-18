import { mediaReferenceIds } from '../src/utils/mediaReferenceIds.js';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/api/DramaSnapshotReferences.js', import.meta.url), 'utf8');
function createResolver(request, getGeneration = () => 1) {
  return new Function('mediaReferenceIds', 'apiResolveMediaAssets', 'getAuthSessionGeneration', 'assertAuthSessionGeneration',
    source.slice(source.indexOf('export async function')).replace('export ', '') + ';return resolveDramaReferences;'
  )(mediaReferenceIds, request, getGeneration, generation => assert.equal(generation, getGeneration()));
}

test('项目快照分开授权资产与认证素材，按原序还原重复用途，不串用素材底层资产', async () => {
  const signal = new AbortController().signal;
  const refs = [
    { assetId: 'a', role: 'reference_image' },
    { materialId: 'm', mediaType: 'image', role: 'character', name: '小明' },
    { assetId: 'a', role: 'scene', name: '书房' },
    { assetId: 'v', mediaType: 'video', role: 'reference_video' },
    { assetId: 'b', mediaType: 'audio', role: 'reference_audio' },
    { assetId: 'gone', role: 'prop' },
  ];
  const resolve = createResolver(async (body, options) => {
    assert.deepEqual(body, { dramaProjectId: 'p', assetIds: ['a', 'v', 'b', 'gone'], materialIds: ['m'] });
    assert.equal(options.signal, signal);
    return {
      assets: [
        { assetId: 'v', available: true, previewVideoUrl: '/video', posterUrl: '/poster', originalUrl: '/original' },
        { assetId: 'a', available: true, originalUrl: '/a' }, { assetId: 'gone', available: 'false', originalUrl: '/unavailable' },
        { assetId: 'b', available: true, originalUrl: '/audio', filename: '片段.wav', size: 2421 },
      ],
      materials: [{ materialId: 'm', available: true, previewUnavailable: true }],
    };
  });
  const items = await resolve('p', refs, { signal });
  assert.deepEqual(items.map(item => item.role), refs.slice(0, -1).map(item => item.role));
  assert.deepEqual(items.map(item => item.url), ['/a', undefined, '/a', '/video', '/audio']);
  assert.equal(items[1].previewUnavailable, true);
  assert.equal(items[1].name, '小明');
  assert.equal(items[2].name, '书房');
  assert.equal(items[3].posterUrl, '/poster');
  assert.equal(items[4].filename, '片段.wav');
});

test('跨账号迟到的素材响应和无效的项目响应不得写入详情', async () => {
  let generation = 1;
  const resolve = createResolver(async () => {
    generation++;
    return { assets: [{ assetId: 'a', available: true, originalUrl: '/other' }] };
  }, () => generation);
  await assert.rejects(resolve('p', [{ assetId: 'a' }]), { code: 'ERR_ASSERTION' });
  await assert.rejects(createResolver(async () => ({}))('p', [{ assetId: 'a' }]), /响应异常/);
});
