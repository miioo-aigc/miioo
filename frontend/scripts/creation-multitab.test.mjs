import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
test('连续临时查询失败超过旧五次限制，仍能返回最终结果', async () => {
  const source = read('../src/api/creation.js');
  const helpers = source.slice(source.indexOf('function createAbortError'), source.indexOf('function getImageUrls'));
  const begin = source.indexOf('export async function apiPollCreationMusicTask');
  const fn = source.slice(begin, source.indexOf('export async function apiGenerateShotAudio', begin)).replace('export ', '');
  let calls = 0;
  const poll = new Function('authFetch', 'BASE', 'CREATION_POLL_INTERVAL_MS', 'CREATION_POLL_TRANSIENT_STATUSES', 'getSeedance20AudioReferenceErrorMessage', 'extractMusicResultUrl', 'console', helpers + fn + '\nreturn apiPollCreationMusicTask;')(
    async () => { calls++; if (calls <= 7) throw new TypeError('离线'); return { ok: true, status: 200, text: async () => JSON.stringify({ status: 'done', url: 'audio' }) }; },
    '', 0, new Set([503]), () => null, data => data.url, { warn() {} });
  assert.deepEqual((await poll('task')).audios, ['audio']);
  assert.equal(calls, 8);
});
