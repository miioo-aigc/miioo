import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCreationResultCards } from '../src/components/creation/CreationResultData.js';

test('混合媒体保持自身类型和原卡片位置，投影不修改输入记录', () => {
  const generations = [
    { id: 'image-round', prompt: '图片提示词', cards: [{ type: 'image', assetId: 'image-asset' }, { type: 'image', status: 'loading' }] },
    { id: 'video-round', prompt: '视频提示词', cards: [{ type: 'video', asset_id: 'video-asset', status: 'done' }] },
    { id: 'audio-round', prompt: '配音正文', backendId: 'audio-asset', voiceId: 'voice', speed: 1.2, cards: [{ type: 'audio' }] },
  ];
  const before = structuredClone(generations);
  const cards = buildCreationResultCards(generations);
  assert.deepEqual(cards.map(({ type }) => type), ['audio', 'video', 'image', 'image']);
  assert.deepEqual(cards.map(({ key }) => key), ['audio-round-0', 'video-round-0', 'image-round-0', 'image-round-1']);
  assert.deepEqual(cards.map(({ backendId }) => backendId), ['audio-asset', 'video-asset', 'image-asset', undefined]);
  assert.equal(cards[0].voiceId, 'voice');
  assert.equal(cards[0].speed, 1.2);
  assert.equal(cards[2].prompt, '图片提示词');
  assert.deepEqual(generations, before);
});

test('单个结果逐步完成时身份稳定，详情恢复和原图引用字段保留', () => {
  const refImages = [{ url: '/original-reference' }];
  const generation = { id: 'round', backendId: 'fallback', promptHTML: '<p>原输入</p>', refImages,
    _needsDetail: true, posterUrl: '/fallback-poster', cards: [
      { type: 'image', status: 'done', originalUrl: '/original' },
      { type: 'video', status: 'loading', posterUrl: '/card-poster' },
    ] };
  const first = buildCreationResultCards([generation]);
  generation.cards[1] = { ...generation.cards[1], status: 'done', assetId: 'completed-video' };
  const next = buildCreationResultCards([generation]);
  assert.deepEqual(first.map(({ key }) => key), next.map(({ key }) => key));
  assert.equal(next[1].backendId, 'completed-video');
  assert.equal(next[0].originalUrl, '/original');
  assert.equal(next[0].refImages, refImages);
  assert.equal(next[0]._needsDetail, true);
  assert.equal(next[0].promptHTML, '<p>原输入</p>');
  assert.equal(next[0].posterUrl, '/fallback-poster');
  assert.equal(next[1].posterUrl, '/card-poster');
  assert.deepEqual(buildCreationResultCards([]), []);
});
