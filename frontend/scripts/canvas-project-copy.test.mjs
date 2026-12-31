import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

function load(path, name, deps) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '').replace(/^export /gm, '').replaceAll('import.meta.env', '{}');
  return Function(...Object.keys(deps), `${source}\nreturn ${name};`)(...Object.values(deps));
}

const receipt = { operationId: 'op', kind: 'projectCopy', status: 'succeeded', result: { projectId: 'copy' } };
function setup(responses) {
  const calls = [], messages = [], opened = [];
  const getAuthSessionGeneration = () => 1;
  const apiCopyCanvasProject = load('../src/api/canvas.js', 'apiCopyCanvasProject', {
    getAuthSessionGeneration, crypto: { randomUUID }, setTimeout: fn => fn(),
    authFetch: async (url, options) => {
      calls.push([options.method, url]);
      assert.doesNotMatch(url, /drama-projects/);
      if (options.method === 'POST') assert.ok(JSON.parse(options.body).requestId);
      return { ok: true, json: async () => responses.shift() };
    },
  });
  const hook = load('../src/components/canvas/UseCanvasProjects.js', 'useCanvasProjects', {
    apiCopyCanvasProject, getAuthSessionGeneration, getToken: () => 'token',
    useCallback: fn => fn, useState: value => [value, () => {}], useRef: current => ({ current }),
    useEffect: fn => fn(), normalizeProjectList: items => items,
    apiListCanvasProjects: async () => { calls.push(['list']); return [{ id: 'copy' }]; },
    showGlobalToast: (...args) => messages.push(args),
  });
  const { copy } = hook({ active: false, isLoggedIn: true, onOpen: id => opened.push(id) });
  return { copy: () => copy({ id: 'source' }), calls, messages, opened };
}

test('画布项目复制仅提交一次，等待项目回执后刷新列表，不跳转', async () => {
  const h = setup([{ operationId: 'op' }, { ...receipt, status: 'queued' }, { ...receipt, status: 'running' }, receipt]);
  await Promise.all([h.copy(), h.copy()]);
  assert.deepEqual(h.calls, [
    ['POST', '/api/v1/canvas-projects/source/copies'],
    ...Array(3).fill(['GET', '/api/v1/canvas-operations/op']), ['list'],
  ]);
  assert.deepEqual(h.messages, [['success', '项目复制成功']]);
  assert.deepEqual(h.opened, []);
});

for (const patch of [{ kind: 'canvasCopy' }, { operationId: 'other' }, { result: {} }, { status: 'failed' }]) {
  test(`拒绝异常回执并解除操作锁：${JSON.stringify(patch)}`, async () => {
    const h = setup([{ operationId: 'op' }, { ...receipt, ...patch }, { operationId: 'op' }, receipt]);
    await h.copy();
    assert.equal(h.messages[0][0], 'error');
    assert.equal(h.calls.length, 2);
    await h.copy();
    assert.equal(h.messages[1][0], 'success');
  });
}
