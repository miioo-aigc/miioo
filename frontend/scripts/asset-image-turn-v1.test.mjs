import test from 'node:test';
import assert from 'node:assert/strict';
import { assetImageTurn } from '../src/components/assets/AssetImageTurn.js';
import { editParameters } from '../src/api/CreationMediaEdit.js';

for (const type of ['library_item', 'generation_history']) {
  for (const [mode, fields, operation, parameters] of [
    ['audio_trim', { start_time: 0, end_time: 38.4 }, 'audio.trim', { startSeconds: 0, endSeconds: 38.4 }],
    ['audio_speed', { speed: 1.25, preserve_pitch: true }, 'audio.speed', { speed: 1.25, preservePitch: true }],
  ]) {
    test(`${type} ${mode} submits an independent audio edit`, async () => {
      const transport = assetImageTurn({
        prepareEdit: ({ operation, options }) => editParameters(operation, options),
        submit: body => body,
      }, { media: { asset_id: 'original' } }, () => true);
      const result = await transport.submitAssetEdit({ requestId: 'request', mediaType: 'audio',
        source: { resource_type: type, resource_id: 'record' }, options: { mode, duration: 76.8, ...fields } });
      assert.deepEqual(result, { requestId: 'request', kind: 'media.edit', input: {
        operation, parameters, source: { type, assetId: 'original',
          [type === 'library_item' ? 'itemId' : 'historyId']: 'record' },
      } });
    });
  }
}

const png = new Blob(['test'], { type: 'image/png' });
const geometry = { left: 12, right: 0, top: 0, bottom: 0 };
for (const [mode, fields, expected] of [
  ['crop', { file: png }, { resultAssetId: 'uploaded' }],
  ['flip', { file: png }, { resultAssetId: 'uploaded' }],
  ['erase', { mask: png }, { maskAssetId: 'uploaded' }],
  ['inpaint', { mask: png, prompt: '天空' }, { maskAssetId: 'uploaded', prompt: '天空' }],
  ['outpaint', { geometry, prompt: '天空' }, { geometry, prompt: '天空' }],
  ['upscale', { target_resolution: '2K' }, { size: '2K' }],
]) {
  for (const type of ['generation_history', 'library_item']) test(`${type} ${mode}`, async () => {
    const api = {
      prepareEdit: ({ operation, options }) => editParameters(operation, options, async file => {
        assert.equal(file, png);
        return { assetId: 'uploaded' };
      }),
      submit: body => body,
    };
    const transport = assetImageTurn(api, { asset_id: 'original' }, () => true);
    const result = await transport.submitAssetEdit({ requestId: 'request', mediaType: 'image',
      source: { resource_type: type, resource_id: 'record' }, options: { mode, ...fields } });
    assert.deepEqual(result, { requestId: 'request', kind: 'media.edit', input: {
      operation: `image.${mode}`, parameters: expected,
      source: { type, assetId: 'original', [type === 'library_item' ? 'itemId' : 'historyId']: 'record' },
    } });
  });
}

test('蒙版上传后账号变化不提交编辑', async () => {
  let active = true;
  const api = { prepareEdit: async () => { active = false; return { maskAssetId: 'mask' }; }, submit: assert.fail };
  const transport = assetImageTurn(api, { assetId: 'original' }, () => active);
  await assert.rejects(transport.submitAssetEdit({ mediaType: 'image', options: { mode: 'erase' },
    source: { resource_type: 'library_item', resource_id: 'item' } }), { definitiveRejection: true });
});
