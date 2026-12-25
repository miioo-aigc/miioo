import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beginHandoff, holderFor, recordHolder, resolveLease } from '../src/pages/canvasLease.js';

for (const outcome of ['未提交', '响应丢失', '其他设备接管', '活跃副本']) test(`交接中断后连续刷新：${outcome}`, async () => {
  const data = new Map();
  const storage = { getItem: k => data.get(k), setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
  const old = 'a'.repeat(64), pending = 'b'.repeat(64), own = 'c'.repeat(64);
  recordHolder(storage, 'canvas', old, true);
  recordHolder(storage, 'canvas', pending, false);
  const holderId = outcome === '其他设备接管' ? 'd'.repeat(64) : outcome === '未提交' ? old : pending;
  const locks = { async request(name, options, callback) {
    return callback(outcome === '活跃副本' && name.endsWith(pending) ? null : {});
  } };
  const previous = await beginHandoff({ key: 'canvas', own, storage, locks, reload: true, done: Promise.resolve(), cancelled: () => false });
  const result = await resolveLease(async (action, expected) => {
    if (action === 'acquire') return { granted: false, holderId };
    assert.equal(action, 'takeover');
    assert.equal(expected, holderId);
    return { granted: true };
  }, { previous, cancelled: () => false });
  assert.equal(result.granted, ['未提交', '响应丢失'].includes(outcome));
  if (result.granted) {
    recordHolder(storage, 'canvas', own, true);
    assert.deepEqual([...data], [['canvas', own]]);
  }
});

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
test('后台超时后恢复，刷新接管后旧页面迟到的释放不影响续期', async () => {
  let holder = null;
  const calls = [];
  const send = id => async (action, expected) => {
    calls.push(action);
    if (action === 'renew') return holder === id ? ok : expired;
    if (action === 'release') {
      if (holder === id) holder = null;
      return expired;
    }
    if (holder && (action !== 'takeover' || expected !== holder)) return { granted: false, holderId: holder };
    holder = id;
    return ok;
  };
  const options = { cancelled: () => false };
  await resolveLease(send('旧页'), { ...options, resume: true });
  await resolveLease(send('新页'), { ...options, previous: '旧页' });
  await send('旧页')('release');
  assert.equal(await resolveLease(send('新页'), { ...options, resume: true }), ok);
  assert.deepEqual(calls, ['renew', 'acquire', 'acquire', 'takeover', 'release', 'renew']);
});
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
