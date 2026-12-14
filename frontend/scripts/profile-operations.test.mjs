import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readWechatBindingResult } from '../src/utils/WechatBindingFlow.js';

test('绑定成功实际父回调只发布绑定字段，重开使用已同步资料', () => {
  const start = source.indexOf('  const handleBindSuccess = useCallback');
  const body = source.slice(start, source.indexOf('  const handleUnbindWechat', start));
  let parent = { name: '未保存草稿以外的正式昵称', wechatBound: false }, local;
  const fn = new Function('useCallback', 'profileUpdatedRef', 'setBoundWechat', 'setWechatView', body + '\nreturn handleBindSuccess;')(
    fn => fn, { current: patch => { parent = { ...parent, ...patch }; } }, value => { local = value; }, () => {}
  );
  fn({ id: 'u', name: '迟到快照', wechat: '微信标识', wechatNickname: '微信昵称', wechatBound: true });
  assert.equal(parent.wechatBound, true); assert.equal(parent.name, '未保存草稿以外的正式昵称'); assert.equal(local, '微信昵称');
  assert.equal(parent.wechatNickname, '微信昵称');
});


const signedInUser = { userId: 'user', wechatBound: true };
const origin = 'https://mio.invalid';
const drain = () => new Promise(resolve => setImmediate(resolve));
function qrHarness(readUser = async () => signedInUser) {
  const requests = [], states = [], cleanups = [], toasts = [];
  const window = Object.assign(new EventTarget(), { location: { origin } });
  const frame = {};
  let generation = 1, bound = 0, reads = 0;
  const start = source.indexOf('function WechatBindView(');
  const body = source.slice(start, source.indexOf('  const isExpiredOrError', start));
  const bindings = {
    useState: value => [value, v => states.push(v)],
    useRef: value => ({ current: value }), useCallback: fn => fn,
    useEffect: fn => cleanups.push(fn()), getAuthSessionGeneration: () => generation,
    apiStartWechatBinding: () => { const next = deferred(); requests.push(next); return next.promise; },
    apiGetProfile: () => { reads++; return readUser(); },
    readWechatBindingResult, WECHAT_BINDING_CALLBACK: '/auth/wechat/link-complete',
    wechatBindingErrorMessage: error => error.message, showGlobalToast: (...args) => toasts.push(args),
    window, setTimeout: () => 1, clearTimeout: () => {},
  };
  const view = new Function(...Object.keys(bindings), body + 'return { loadQrCode, invalidate, qrRef }; } return WechatBindView;')(
    ...Object.values(bindings),
  )({ userId: 'user', onBindSuccess: () => bound++ });
  view.qrRef.current = { querySelector: () => ({ contentWindow: frame }) };
  const complete = ({ source = frame, callbackOrigin = origin } = {}) => {
    const event = Object.assign(new Event('message'), {
      origin: callbackOrigin, source, data: { type: 'mio:wechat-binding-complete', errorCode: null },
    });
    window.dispatchEvent(event);
    return drain();
  };
  return { ...view, requests, states, toasts, complete, cleanup: () => cleanups.forEach(fn => fn()),
    switchAccount: () => generation++, bound: () => bound, reads: () => reads };
}

test('绑定确认后读取权威资料，失败重试只回读资料', async () => {
  let fails = true;
  const h = qrHarness(async () => { if (fails) throw new Error('读取失败'); return signedInUser; });
  await drain();
  h.requests[0].resolve('fake-authorize'); await drain();
  await h.complete();
  assert.equal(h.bound(), 0);
  assert.deepEqual(h.toasts[0], ['error', '读取失败']);
  fails = false;
  await h.loadQrCode();
  assert.equal(h.bound(), 1);
  assert.equal(h.requests.length, 1);
  h.cleanup();
});

test('二维码卸载后迟到响应不显示也不读取资料', async () => {
  const h = qrHarness(); await drain();
  h.cleanup(); h.requests[0].resolve('late-link'); await drain();
  assert.ok(!h.states.includes('late-link'));
  assert.equal(h.reads(), 0);
});

test('二维码乱序响应只展示新二维码，异源或旧 iframe 不确认', async () => {
  const h = qrHarness(); await drain();
  const latest = h.loadQrCode();
  h.requests[1].resolve('current-link'); await latest;
  h.requests[0].resolve('late-link'); await drain();
  assert.ok(h.states.includes('current-link'));
  assert.ok(!h.states.includes('late-link'));
  await h.complete({ callbackOrigin: 'https://other.invalid' });
  await h.complete({ source: {} });
  assert.equal(h.bound(), 0);
  await h.complete();
  assert.equal(h.bound(), 1);
  h.cleanup();
});

test('微信绑定切换账号后既不读取资料也不写回', async () => {
  const h = qrHarness(); await drain();
  h.requests[0].resolve('fake-authorize'); await drain();
  h.switchAccount(); await h.complete();
  assert.equal(h.bound(), 0); assert.equal(h.reads(), 0);
  h.cleanup();
});

const hookSource = readFileSync(new URL('../src/hooks/useProfileOperation.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace('export function', 'function');
const source = readFileSync(new URL('../src/components/ProfileModal.jsx', import.meta.url), 'utf8');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function harness() {
  const slots = [], effects = [], toasts = [];
  let index = 0, generation = 1;
  const useRef = value => { const i = index++; return slots[i] ??= { current: value }; };
  const useState = value => { const i = index++; slots[i] ??= value; return [slots[i], v => { slots[i] = v; }]; };
  const useCallback = fn => fn;
  const useEffect = (fn, deps) => { const i = index++; const old = effects[i]; if (!old || old.deps[0] !== deps[0]) { old?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; } };
  const getAuthSessionGeneration = () => generation;
  const showGlobalToast = (...args) => toasts.push(args);
  const hook = new Function('useRef', 'useState', 'useCallback', 'useEffect', 'getAuthSessionGeneration', 'showGlobalToast', hookSource + '\nreturn useProfileOperation;')(useRef, useState, useCallback, useEffect, getAuthSessionGeneration, showGlobalToast);
  return { render: id => { index = 0; return hook(id); }, unmount: () => effects.forEach(e => e?.cleanup?.()), switchAccount: () => generation++, toasts };
}
for (const boundary of ['取消', '卸载', '切换账号', '修改输入']) {
  test(boundary + '使等待中的回执失效并保持在途防重', async () => {
    const h = harness(), op = h.render('a'), d = deferred();
    let writes = 0;
    const first = op.run(async current => { await d.promise; if (current()) writes++; });
    if (boundary === '取消') op.cancel();
    if (boundary === '卸载') h.unmount();
    if (boundary === '切换账号') h.switchAccount();
    if (boundary === '修改输入') h.render('b');
    await op.run(async () => { writes++; });
    d.resolve(); await first;
    assert.equal(writes, 0);
    assert.equal(h.toasts.length, 0);
  });
}
test('同一事件周期连点仅执行一次，完成后可再次提交', async () => {
  const h = harness(), op = h.render(), d = deferred(); let calls = 0;
  const first = op.run(async () => { calls++; await d.promise; });
  await op.run(async () => { calls++; });
  assert.equal(calls, 1); d.resolve(); await first;
  await op.run(async () => { calls++; }); assert.equal(calls, 2);
});
test('已发送写入的取消明确提示结果需核对', async () => {
  const h = harness(), op = h.render(), d = deferred();
  const pending = op.run(async (current, markSent) => { markSent(); await d.promise; });
  op.cancel(); h.unmount();
  assert.equal(h.toasts.length, 1); assert.match(h.toasts[0][1], /不能撤回/);
  d.resolve(); await pending;
});
test('请求失败提示错误且释放提交锁', async () => {
  const h = harness(), op = h.render();
  await op.run(async () => { throw Object.assign(new Error('断网'), { isNetworkError: true }); });
  assert.match(h.toasts[0][1], /输入已保留/);
  let done = false; await op.run(async () => { done = true; }); assert.equal(done, true);
});
function deleteHandler(op, verify, confirm) {
  const body = source.slice(source.indexOf('  const handleConfirm = async () => {', source.indexOf('function DeleteVerifyDialog')), source.indexOf('\n  return (', source.indexOf('function DeleteVerifyDialog')));
  return new Function('run', 'apiVerifyPhoneCode', 'onConfirm', 'setCodeError', 'code', 'maskedPhone', 'sendingRef', body + '\nreturn handleConfirm;')(op.run, verify, confirm, () => {}, '123456', '13800000000', { current: false, sent: true });
}
test('注销验证弹窗：请求已发送后取消，不更新当前弹窗', async () => {
  const h = harness(), op = h.render(), d = deferred(); let logouts = 0;
  const fn = deleteHandler(op, null, async current => { await d.promise; if (current()) logouts++; });
  const pending = fn(); op.cancel(); d.resolve(); await pending;
  assert.equal(logouts, 0);
});
for (const failure of [false, true]) {
  test('实际注销接线：' + (failure ? '接口失败不退出' : '成功仅注销并关闭一次'), async () => {
    const h = harness(), op = h.render(); let deletes = 0, logouts = 0;
    const start = source.indexOf('onConfirm={async (current, markSent, code) => {');
    const body = source.slice(start + 'onConfirm={'.length, source.indexOf('\n          }}', start) + 12);
    const confirm = new Function('apiDeleteAccount', 'showGlobalToast', 'onClose', 'return (' + body + ');')(async () => { deletes++; if (failure) throw new Error('服务失败'); }, () => {}, () => { logouts++; });
    const fn = deleteHandler(op, async () => ({ valid: true }), confirm);
    await Promise.all([fn(), fn()]);
    assert.equal(deletes, 1); assert.equal(logouts, failure ? 0 : 1);
  });
}


for (const fails of [false, true]) test('资料短信：防连点，失败不倒计时 ' + fails, async () => {
  const h = harness(), op = h.render(), d = deferred(); let sends = 0; const changes = [];
  const start = source.indexOf('function CodeInput(');
  const body = source.slice(start, source.indexOf('  const borderClass', start));
  const factory = new Function('useState', 'useRef', 'useProfileOperation', 'useEffect', body + 'return handleSend; } return CodeInput;');
  const click = factory(v => [v, x => changes.push(x)], v => ({ current: v }), () => op, () => {})({
    onSend: async () => { sends++; await d.promise; if (fails) throw new Error('发送失败'); },
  });
  const pending = click(); await click(); assert.equal(sends, 1);
  d.resolve(); await pending;
  assert.equal(changes.includes(60), !fails);
});
