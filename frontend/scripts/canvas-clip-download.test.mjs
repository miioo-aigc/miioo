import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { zipSync, strToU8 } from 'fflate';
import { readStoredZip } from '../src/utils/StoredZip.js';
import { getResponseErrorCode, throwResponseError } from '../src/api/error.js';
import { createCanvasSaveSession } from '../src/components/canvas/CanvasSaveSession.js';

// 走实际的画布请求、轮询和文件下载逻辑，仅替代认证、网络、定时器和 UI。
function moduleSource(path) {
  return readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace('import.meta.env.VITE_API_BASE_URL', '""')
    .replace(/^export /gm, '');
}
const source = ['api/canvas.js', 'api/assetDownload.js', 'utils/JianyingDownload.js', 'components/canvas/ClipDownload.js']
  .map(moduleSource).join('\n');
const queued = { jobId: 'one', status: 'queued' };
const done = (filename, suffix = '1') => ({
  jobId: 'one', status: 'succeeded', filename, downloadUrl: 'https://files.example.test/' + suffix,
});
const fail = (status, code, message) => Response.json({ error: { code, message } }, { status });
const archive = done('剪辑_剪映工程包.zip');
const native = zipSync({ 'draft_content.json': strToU8('{}'), '字幕.srt': strToU8('对白') }, { level: 0 });
const wrapped = zipSync({
  '剪辑_剪映工程包/剪辑.jypack': native,
  '剪辑_剪映工程包/字幕.srt': strToU8('对白'),
  '剪辑_剪映工程包/导入说明.txt': strToU8('导入草稿'),
}, { level: 0 });

function setup(responses, transfers = []) {
  const calls = [], files = [], saved = [], messages = [], delays = [], states = [];
  let generation = 1, controller = new AbortController(), saves = 0;
  const api = runInNewContext(source + '\n({runClipDownload, attachClipDownload, clipDownloadKey, clipDownloadLabel})', {
    crypto, URL, DOMException, AbortSignal, getResponseErrorCode, throwResponseError, readStoredZip,
    window: { location: { origin: 'https://app.example.test' } },
    getAuthSessionGeneration: () => generation,
    getAuthRequestSignal: signal => signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
    setTimeout: (fn, ms) => { delays.push(ms); queueMicrotask(fn); },
    authFetch: async (url, options) => {
      calls.push({ url, method: options.method, body: options.body && JSON.parse(options.body) });
      const value = await responses.shift();
      if (value instanceof Error) throw value;
      return value instanceof Response ? value : Response.json(value);
    },
    fetch: async (url, options) => {
      files.push([url, options.credentials]);
      const value = transfers.shift();
      if (value instanceof Error) throw value;
      return value ?? new Response(wrapped);
    },
    downloadBlob: (blob, name) => saved.push({ blob, name }),
    startDownloadFeedback: message => { messages.push(message); return { complete() {} }; },
    startGlobalDownloadToast: message => { messages.push(message); return 'notice'; },
    hideGlobalDownloadToast() {},
    showGlobalToast: message => messages.push(message),
  });
  const listen = state => states.push(state);
  function run(format = 'jypack', previous, save = async () => ++saves + 6) {
    return api.runClipDownload({ canvasId: 'c', nodeId: 'cut', name: '本地', format }, save, listen, previous);
  }
  return {
    ...api, run, calls, files, saved, messages, delays, states, listen,
    changeAccount() { generation++; controller.abort(); controller = new AbortController(); },
  };
}

for (const format of ['mp4', 'jypack']) {
  test(format + ' 独立路径、请求字段、三秒轮询和同一入口防重', async () => {
    const zip = format === 'jypack';
    const h = setup([queued, { ...queued, status: 'processing' }, zip ? archive : done(undefined)]);
    await Promise.all([h.run(format), h.run(format)]);
    const path = '/api/v1/canvases/c/' + (zip ? 'clip-jianying-exports' : 'clip-downloads');
    assert.deepEqual(h.calls.map(c => [c.method, c.url]), [['POST', path], ['GET', path + '/one'], ['GET', path + '/one']]);
    const { requestId, ...body } = h.calls[0].body;
    assert.match(requestId, /^[a-f0-9-]{14}4[a-f0-9-]{21}$/);
    assert.deepEqual(body, { nodeId: 'cut', baseRevision: 7, ...(zip && { format }) });
    assert.deepEqual(h.delays, [3000, 3000]);
    assert.deepEqual(h.files, [[archive.downloadUrl, 'omit']]);
    assert.equal(h.saved[0].name, zip ? '剪辑.jypack' : '本地.mp4');
    if (zip) assert.deepEqual(new Uint8Array(await h.saved[0].blob.arrayBuffer()), native);
    assert.equal(h.states.at(-1).downloadStarted, true);
    assert(!JSON.stringify(h.states).includes('https://'));
    if (zip) {
      assert.equal(h.messages[0], '正在准备剪映工程包');
      assert.match(h.messages.at(-1), /双击 .*\.jypack.*本地草稿/);
    }
  });
}

test('两种任务不串用，MP4 再次下载和剪映 403 续签只查询各自原任务', async () => {
  const mp4 = { ...done('成片.mp4'), jobId: 'movie' };
  const h = setup([mp4, archive, done(archive.filename, '2'), mp4], [new Response('mp4'), new Response('', { status: 403 })]);
  await h.run('mp4');
  const previous = h.states.at(-1);
  await h.run();
  await h.run('mp4', previous);
  assert.deepEqual(h.calls.map(c => c.method), ['POST', 'POST', 'GET', 'GET']);
  assert.notEqual(h.calls[0].body.requestId, h.calls[1].body.requestId);
  assert.match(h.calls[2].url, /clip-jianying-exports\/one$/);
  assert.match(h.calls[3].url, /clip-downloads\/movie$/);
  assert.equal(h.files[2][0], 'https://files.example.test/2');
  assert.deepEqual(h.saved.map(s => s.name), ['成片.mp4', '剪辑.jypack', '成片.mp4']);
});

test('只保存原生草稿，拒绝截断、错误工程、损坏或伪装成草稿的文件，仍可重试原任务', async () => {
  const corrupt = wrapped.slice();
  corrupt[80] ^= 1;
  for (const bad of [
    wrapped.slice(0, -1), corrupt,
    zipSync({ '剪辑_剪映工程包/其他.jypack': native }, { level: 0 }),
    zipSync({ '剪辑_剪映工程包/剪辑.jypack': strToU8('not a zip'.repeat(6)) }, { level: 0 }),
  ]) {
    const h = setup([archive, archive], [new Response(bad)]);
    await h.run();
    assert.equal(h.saved.length, 0);
    assert.match(h.states.at(-1).downloadError, /剪映工程包/);
    await h.run();
    assert.deepEqual(h.calls.map(c => c.method), ['POST', 'GET']);
    assert.equal(h.saved[0].name, '剪辑.jypack');
  }
});

test('创建回执丢失后重放原请求和原版本，保存失败则不发请求', async () => {
  const h = setup([new TypeError('回执丢失'), archive]);
  await h.run('jypack', null, async () => { throw new Error('工程尚未保存'); });
  assert.equal(h.calls.length, 0);
  await h.run();
  assert.equal(h.clipDownloadLabel(h.states.at(-1), 'jypack'), '继续导出剪映工程');
  await h.run();
  assert.deepEqual(h.calls[1], h.calls[0]);
  assert.equal(h.saved.length, 1);
});

test('查询超时或文件中断，重新进入剪辑后保留原任务，不缓存地址', async () => {
  const h = setup([queued, new DOMException('timeout', 'TimeoutError'), archive, done(archive.filename, '2')], [new TypeError('中断')]);
  await h.run();
  assert.match(h.states.at(-1).error, /超时/);
  await h.run();
  let attached;
  h.attachClipDownload(h.clipDownloadKey('c', 'cut', 'jypack'), state => { attached = state; });
  assert.equal(h.clipDownloadLabel(attached, 'jypack'), '重试下载剪映工程包');
  assert.equal(attached.jobId, 'one');
  assert(!JSON.stringify(attached).includes('https://'));
  await h.run();
  assert.deepEqual(h.calls.map(c => c.method), ['POST', 'GET', 'GET', 'GET']);
  assert.equal(h.files[1][0], 'https://files.example.test/2');
  assert.equal(h.saved.length, 1);
});

test('过期或任务明确失败后只在用户再次操作时重新保存并创建', async () => {
  for (const failed of [fail(410, 'CLIP_EXPORT_EXPIRED', '已过期'), { ...queued, status: 'failed', error: { message: '素材缺失' } }]) {
    const h = setup([queued, failed, archive]);
    await h.run();
    assert.match(h.states.at(-1).error, /已过期|素材缺失/);
    assert.equal(h.states.at(-1).jobId, null);
    assert.equal(h.calls.length, 2);
    assert.equal(h.files.length, 0);
    await h.run();
    assert.equal(h.calls[2].body.baseRevision, 8);
    assert.notEqual(h.calls[0].body.requestId, h.calls[2].body.requestId);
  }
});

test('区分接口未部署、节点不存在和版本冲突，禁止自动切换导出方式', async () => {
  const h = setup([fail(404, 'NOT_FOUND', '缺少路径'), fail(404, 'NODE_NOT_FOUND', '找不到节点'), fail(409, 'REVISION_CONFLICT', '版本冲突')]);
  for (const message of ['当前服务暂不支持导出剪映格式', '找不到节点', '版本冲突']) {
    await h.run();
    assert.equal(h.messages.at(-1), message);
  }
  assert.deepEqual(h.calls.map(c => c.body.baseRevision), [7, 8, 9]);
  assert(h.calls.every(c => c.url.endsWith('/clip-jianying-exports')));
});

test('任务号、后缀或下载地址异常时不下载其他文件', async () => {
  for (const job of [{ ...archive, jobId: 'other' }, done('成片.mp4'), { ...archive, downloadUrl: 'http://files.example.test/a' }]) {
    const h = setup([queued, job]);
    await h.run();
    assert.equal(h.files.length, 0);
    assert(h.states.at(-1).error || h.states.at(-1).downloadError);
  }
});

test('退出剪辑保留下载，切换账号后旧响应不触发下载或提示', async () => {
  for (const logout of [true, false]) {
    const pending = Promise.withResolvers();
    const h = setup([pending.promise]);
    const detach = h.attachClipDownload(h.clipDownloadKey('c', 'cut', 'jypack'), h.listen);
    const task = h.run();
    await Promise.resolve();
    detach();
    if (logout) h.changeAccount();
    pending.resolve(archive);
    await task;
    assert.equal(h.saved.length, logout ? 0 : 1);
    assert.equal(h.messages.length, logout ? 1 : 2);
  }
});

test('下载只复用已确认的相同文档，实际修改与普通保存正常推进版本', async () => {
  const calls = [];
  const session = createCanvasSaveSession(async (id, body) => {
    calls.push(body.baseRevision);
    return { id, revision: body.baseRevision + 1 };
  }, undefined, { read: async () => {}, project: doc => ({ clip: doc.clip }) });
  const options = { reuseUnchanged: true };
  session.remember('c', { clip: { x: 1, y: 2 } }, 3);
  assert.equal((await session.save('c', 3, { clip: { y: 2, x: 1 }, preview: 'runtime' }, options)).revision, 3);
  const changed = { clip: { x: 5 } };
  const saves = await Promise.all([session.save('c', 3, changed, options), session.save('c', 3, changed, options)]);
  assert.deepEqual(saves.map(s => s.revision), [4, 4]);
  await session.save('c', 4, changed);
  assert.deepEqual(calls, [3, 4]);
});
