import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beginHandoff, holderFor, resolveLease } from '../src/pages/canvasLease.js';

test('刷新时旧文档没有执行退出回调，仍可识别旧持有者；活跃副本不可接管', async () => {
  const old = await holderFor(crypto.randomUUID());
  const held = new Set();
  const locks = { async request(name, options, callback) {
    assert.equal(options.ifAvailable, true);
    if (held.has(name)) return callback(null);
    held.add(name);
    try { return await callback({ name }); } finally { held.delete(name); }
  } };
  const start = (own, reload, done) => beginHandoff({ key: 'canvas', own, locks, reload,
    storage: { getItem: () => old }, done, cancelled: () => false });
  let close;
  await start(old, false, new Promise(resolve => { close = resolve; }));
  assert.equal(await start('copy', true, Promise.resolve()), undefined);
  close();
  await Promise.resolve();
  assert.equal(await start('new', true, Promise.resolve()), old);
  assert.equal(await start('other', false, Promise.resolve()), undefined);
});

test('刷新交接摘要与后端一致', async () => {
  const token = crypto.randomUUID();
  assert.equal(await holderFor(token), createHash('sha256').update(token).digest('hex'));
});

const ok = { granted: true }, expired = { granted: false };
const a = { granted: false, holderId: 'a' }, b = { granted: false, holderId: 'b' };
for (const [name, options, responses, expected] of [
  ['正常打开', {}, [ok], ['acquire']],
  ['刷新交接', { previous: 'a' }, [a, ok], ['acquire', 'takeover:a']],
  ['其他页面占用', { previous: 'a' }, [b], ['acquire']],
  ['续期有效', { resume: true }, [ok], ['renew']],
  ['自然过期', { resume: true }, [expired, ok], ['renew', 'acquire']],
  ['已被接管', { resume: true }, [expired, b], ['renew', 'acquire']],
  ['接管时持有者已变化', { expected: 'a' }, [b], ['takeover:a']],
]) test(name, async () => {
  const calls = [];
  const result = await resolveLease(async (action, holder) => {
    calls.push(holder ? `${action}:${holder}` : action);
    return responses[calls.length - 1];
  }, { ...options, cancelled: () => false });
  assert.deepEqual(calls, expected);
  assert.deepEqual(result, responses.at(-1));
});
