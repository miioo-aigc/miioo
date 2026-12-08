import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDraftReferences, resolveDraftReferenceInput, resolveSubmittedReferences, draftReferenceSource } from '../src/components/creation/CreationReferenceAvailability.js';
import { readFile } from 'node:fs/promises';
const adapterSource = (await readFile(new URL('../src/utils/creationDetailAdapter.js', import.meta.url), 'utf8'))
  .replace("import { isSafeImageUrl, normalizeImageUrl } from './imageUrl';", 'const isSafeImageUrl = () => true; const normalizeImageUrl = value => value;');
const { buildCreationVideoReeditPrefill, buildCreationImageReeditPrefill } = await import('data:text/javascript;base64,' + Buffer.from(adapterSource).toString('base64'));

const source = { resource_type: 'generation_history', resource_id: 'history' };
test('local files need no service; explicit unavailable file blocks submit', async () => {
  const file = new Blob(['image']);
  assert.equal((await resolveDraftReferenceInput({ files: [file] })).files[0], file);
  await assert.rejects(resolveDraftReferenceInput({ files: [{ referenceUnavailable: true }] }), /不可用/);
});
test('remote drafts require explicit availability; cannot infer history identity or use cached URL fallback', async () => {
  const input = { files: [{ ...source, url: 'expired', isAsset: true }] };
  assert.equal(draftReferenceSource({ assetId: 'asset', id: 'output' }), null);
  await assert.rejects(resolveDraftReferenceInput(input), /尚未接入/);
  await assert.rejects(resolveDraftReferenceInput(input, async () => ({ items: [] })), /不完整/);
  await assert.rejects(resolveDraftReferenceInput(input, async () => ({ items: [{ key: 'files:0', available: false, reason: '来源已删除' }] })), /来源已删除/);
});
test('fresh authorized binding is retained; frame failures also block submission', async () => {
  const file = { ...source, url: 'old', isAsset: true };
  const resolved = await resolveDraftReferenceInput({ files: [file] }, async ({ references }) => {
    assert.deepEqual(references[0].source, source);
    return { items: [{ key: 'files:0', available: true, reference: { url: 'fresh', referenceBinding: 'binding' } }] };
  });
  assert.equal(resolved.files[0].url, 'fresh');
  assert.equal(resolved.files[0].referenceBinding, 'binding');
  const statuses = await checkDraftReferences({ firstFrameFile: file }, async () => ({ items: [{ key: 'firstFrameFile', available: false }] }));
  assert.equal(statuses.get('firstFrameFile').available, false);
});
test('submitted references resolve via original turn; protected binding survives prefill including frames', async () => {
  let args;
  const image = { name: 'ref', url: 'fresh', referenceBinding: 'task-binding', ...source };
  const result = await resolveSubmittedReferences({ resolveTurnReferences: async value => {
    args = value; return { refImages: [image], refVideos: [], refAudios: [], firstFrameFile: image };
  } }, { sessionId: 'session', turnId: 'turn', outputId: 'not-a-reference' });
  assert.deepEqual(args, { sessionId: 'session', turnId: 'turn' });
  assert.equal(buildCreationImageReeditPrefill(result).files[0].referenceBinding, 'task-binding');
  assert.equal(buildCreationVideoReeditPrefill({ ...result, refMode: 'frame' }, result).firstFrameFile, image);
  await assert.rejects(resolveSubmittedReferences({}, args), /尚未接入/);
});
