import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

test('画布删除动作拦截最后一个画布，多个画布时允许删除并切换', async () => {
  const hookSource = await readFile(new URL('../src/components/canvas/UseCanvasList.js', import.meta.url), 'utf8');
  for (const count of [1, 2]) {
    const items = Array.from({ length: count }, (_, index) => ({ id: `canvas-${index}`, project_id: 'project-1' }));
    const archived = [];
    const selected = [];
    const toasts = [];
    const states = [items, true, false];
    const dependencies = {
      useEffect: () => {},
      useRef: (current) => ({ current }),
      useState: () => [states.shift(), () => {}],
      apiArchiveCanvasDocument: async (id) => { archived.push(id); },
      showGlobalToast: (...args) => { toasts.push(args); },
    };
    const createHook = new Function(...Object.keys(dependencies), `${hookSource.replace(/^import .*;\n/gm, '').replace('export function', 'function')}\nreturn useCanvasList;`);
    const hook = createHook(...Object.values(dependencies))({
      canvas: items[0], persistCanvas: async () => true,
      onSelectCanvas: (id) => selected.push(id),
      onBackProjects: () => assert.fail('不应删除最后一个画布并返回项目列表'),
    });
    assert.equal(await hook.remove(items[0].id), count > 1);
    assert.deepEqual(archived, count > 1 ? [items[0].id] : []);
    assert.deepEqual(selected, count > 1 ? [items[1].id] : []);
    assert.deepEqual(toasts, count > 1 ? [['success', '画布已删除']] : [['error', '项目至少需要保留一个画布']]);
  }
});
