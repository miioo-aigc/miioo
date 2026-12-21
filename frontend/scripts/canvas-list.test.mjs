import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

async function withHook(dependencies) {
  const source = await readFile(new URL('../src/components/canvas/UseCanvasList.js', import.meta.url), 'utf8');
  const createHook = new Function(...Object.keys(dependencies), `${source.replace(/^import .*;\n/gm, '').replace('export function', 'function')}\nreturn useCanvasList;`);
  return createHook(...Object.values(dependencies));
}

test('画布删除动作拦截最后一个画布，多个画布时允许删除并切换', async () => {
  for (const count of [1, 2]) {
    const items = Array.from({ length: count }, (_, index) => ({ id: `canvas-${index}`, project_id: 'project-1' }));
    const archived = [];
    const purged = [];
    const selected = [];
    const toasts = [];
    const states = [items, true, false, [], 0];
    const dependencies = {
      useEffect: () => {},
      useRef: (current) => ({ current }),
      useState: () => [states.shift(), () => {}],
      apiPurgeCanvasDocument: async (id) => { purged.push(id); },
      apiArchiveCanvasDocument: async (id) => { archived.push(id); },
      showGlobalToast: (...args) => { toasts.push(args); },
    };
    const hook = (await withHook(dependencies))({
      canvas: items[0], persistCanvas: async () => true,
      onSelectCanvas: (id) => selected.push(id),
      onBackProjects: () => assert.fail('不应删除最后一个画布并返回项目列表'),
    });
    assert.equal(await hook.remove(items[0].id), count > 1);
    assert.deepEqual(archived, count > 1 ? [items[0].id] : []);
    assert.deepEqual(selected, count > 1 ? [items[1].id] : []);
    assert.deepEqual(toasts, count > 1 ? [['success', '画布已归档']] : [['error', '项目至少需要保留一个画布']]);
    assert.equal(await hook.remove('old', { purge: true }), true);
    assert.deepEqual(purged, ['old']);
    assert.deepEqual(selected, count > 1 ? [items[1].id] : []);
  }
});

test('从旧地址打开整项目归档项时可以彻删，不将其当作最后一张活动画布或尝试 PATCH', async () => {
  const canvas = { id: 'old', archivedAt: '2026-10-01', project_id: 'p' };
  const states = [[], true, false, [canvas], 0];
  const calls = [];
  const dependencies = {
    useEffect: () => {}, useRef: current => ({ current }), useState: () => [states.shift(), () => {}],
    apiPurgeCanvasDocument: async id => calls.push(id), showGlobalToast: () => {},
  };
  const hook = (await withHook(dependencies))({
    canvas, persistCanvas: () => assert.fail('已归档不应保存'), onBackProjects: () => calls.push('back'),
  });
  assert.deepEqual(hook.items, []);
  assert.equal(await hook.remove('old', { purge: true }), true);
  assert.deepEqual(calls, ['old', 'back']);
});

for (const purge of [true, false]) test(`当前画布${purge ? '彻删' : '归档'}回执丢失后，再次确认沿用原请求且不再保存已删除目标`, async () => {
  const canvas = { id: 'current', project_id: 'p' };
  const states = [[canvas, { id: 'next' }], true, false, [], 0];
  const calls = [];
  const hook = (await withHook({
    useEffect: () => {}, useRef: current => ({ current }), useState: () => [states.shift(), () => {}],
    [purge ? 'apiPurgeCanvasDocument' : 'apiArchiveCanvasDocument']: async (id, { requestId }) => {
      calls.push([id, requestId]);
      if (calls.length === (purge ? 1 : 2)) throw new Error('断网');
    },
    showGlobalToast: () => {},
  }))({ canvas, persistCanvas: async () => { calls.push('save'); return true; }, onSelectCanvas: id => calls.push(id) });
  const action = { requestId: 'one', purge };
  const before = purge ? [] : ['save'];
  assert.equal(await hook.remove(canvas.id, action), false);
  assert.deepEqual(calls, [...before, ['current', 'one']]);
  assert.equal(await hook.remove(canvas.id, action), true);
  assert.deepEqual(calls, [...before, ['current', 'one'], ['current', 'one'], 'next']);
});

test('两个分页读之间归档的画布仅出现在归档区', async () => {
  const states = [[], false, false, [], 0];
  let i = 0, loaded;
  const done = new Promise(resolve => { loaded = resolve; });
  const canvas = { id: 'old', project_id: 'p' };
  const hook = await withHook({
    useEffect: load => load(), useRef: current => ({ current }),
    useState: () => { const j = i++; return [states[j], value => { states[j] = value; if (j === 1) loaded(); }]; },
    apiListCanvasDocuments: async ({ status }) => ({ items: status === 'active' ? [canvas, { id: 'new' }] : [canvas] }),
    showGlobalToast: () => assert.fail('列表读取失败'),
  });
  hook({ canvas });
  await done;
  assert.deepEqual(states[0], [{ id: 'new' }]);
  assert.deepEqual(states[3], [canvas]);
});
