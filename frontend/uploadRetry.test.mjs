import test from 'node:test';
import assert from 'node:assert/strict';
import { retryUpload, isExistingObject } from './src/api/uploadRetry.js';

test('temporary failures back off, then recover', async t => {
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => { waits.push(ms); queueMicrotask(callback); });
  const failures = [{ isNetworkError: true }, { name: 'TimeoutError' }, { status: 503 }];
  assert.equal(await retryUpload(() => {
    if (failures.length) throw failures.shift();
    return 'ready';
  }), 'ready');
  assert.deepEqual(waits, [1000, 2000, 4000]);
});

test('stop after four attempts and fail immediately on permanent errors', async t => {
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const status of [400, 403, 409, 413, 415, 502]) {
    let calls = 0;
    await assert.rejects(retryUpload(() => { calls++; throw { status }; }), { status });
    assert.equal(calls, status === 502 ? 4 : 1);
  }
});

test('abort during backoff stops retries', async () => {
  const controller = new AbortController();
  let calls = 0;
  const result = retryUpload(() => { calls++; throw { isNetworkError: true }; }, controller.signal);
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('only a replayed existing object proceeds to confirmation', async t => {
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const conflict = { status: 409, fileExists: isExistingObject('<Error><Code>FileAlreadyExists</Code></Error>') };
  await assert.rejects(retryUpload(() => { throw conflict; }), { status: 409 });
  let calls = 0;
  await retryUpload(() => { throw ++calls === 1 ? { isNetworkError: true } : conflict; });
  assert.equal(calls, 2);
});
