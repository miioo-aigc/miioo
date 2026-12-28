import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { createCanvasHistory } from '../src/components/canvas/CanvasHistory.js';
import { setCanvasSelection, fitCanvasGroups } from '../src/components/canvas/CanvasGroups.js';
import { snapCanvasNodes } from '../src/components/canvas/CanvasSnapping.js';

const nodes = Array.from({ length: 2000 }, (_, i) => ({
  id: String(i), type: i % 100 === 0 ? 'canvasGroup' : ['text', 'image', 'audio', 'video', 'clip'][i % 5],
  parentId: i % 100 && i % 3 ? String(i - i % 100) : undefined,
  position: { x: i % 50 * 301, y: Math.floor(i / 50) * 293 },
  selected: false, hidden: i % 31 === 1,
  data: { creationPanelOpen: false, content: '台词'.repeat(100), stacked: i % 300 === 0 },
}));

function edit(create) {
  const history = create(nodes);
  history.setNodes(items => items.map(n => n.id === '3' ? { ...n, position: { x: 51, y: 72 } } : n));
  return history;
}

test('混合节点：选择只替换目标，重复分组布局不重建稳定成员', () => {
  const selected = setCanvasSelection(nodes, ['3'], true);
  assert.equal(selected.filter((n, i) => n !== nodes[i]).length, 1);
  const fitted = fitCanvasGroups(nodes);
  const next = fitCanvasGroups(fitted);
  assert.deepEqual(next, fitted);
  assert.equal(next[101], fitted[101]);
});

test('混合节点：一次吸附不重复线性查找父组，单节点历史可逆', () => {
  const input = nodes.slice();
  input.find = () => assert.fail('吸附应复用索引');
  const result = snapCanvasNodes(input, ['100', '101'], 0.5);
  assert.equal(result.nodes[101], nodes[101]);
  const h = edit(createCanvasHistory);
  assert.equal(h.getUndoToken().length, 1);
  h.undo();
  assert.deepEqual(h.getSnapshot().nodes, nodes);
  h.redo();
  assert.deepEqual(h.getSnapshot().nodes[3].position, { x: 51, y: 72 });
});

// 手动指定本地可信基线，常规回归不依赖仓库历史。
if (process.env.CANVAS_BASE) test('对照历史实现与当前实现', async () => {
  const dir = new URL('../src/components/canvas/', import.meta.url);
  async function baseline(name, groups = '') {
    const source = execFileSync('git', ['show', `${process.env.CANVAS_BASE}:frontend/src/components/canvas/${name}.js`],
      { cwd: dir, encoding: 'utf8' }).replaceAll("from './", `from '${dir.href}`)
      .replace(`${dir.href}CanvasGroups.js`, groups || `${dir.href}CanvasGroups.js`);
    const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
    return { url, ...await import(url) };
  }
  const groups = await baseline('CanvasGroups');
  const old = await baseline('CanvasSnapping', groups.url);
  const history = await baseline('CanvasHistory');
  assert.deepEqual(groups.fitCanvasGroups(nodes), fitCanvasGroups(nodes));
  assert.deepEqual(groups.setCanvasSelection(nodes, ['3'], true), setCanvasSelection(nodes, ['3'], true));
  const frames = new Map([['3', { x: 1, y: 5, width: 300, height: 200 }]]);
  let previous = {};
  for (const ids of [['3'], ['100', '101'], ['4', '9'], ['0'], ['101']]) {
    for (const zoom of [0.05, 0.5, 1, 2]) {
      const expected = old.snapCanvasNodes(nodes, ids, zoom, previous, frames);
      assert.deepEqual(snapCanvasNodes(nodes, ids, zoom, previous, frames), expected);
      previous = expected;
    }
  }
  const a = edit(history.createCanvasHistory), b = edit(createCanvasHistory);
  for (const op of ['undo', 'redo']) {
    a[op](); b[op]();
    assert.deepEqual(a.getSnapshot(), b.getSnapshot());
  }
  for (const [label, before, after] of [
    ['吸附', () => old.snapCanvasNodes(nodes, ['3']), () => snapCanvasNodes(nodes, ['3'])],
    ['单次编辑', () => edit(history.createCanvasHistory), () => edit(createCanvasHistory)],
  ]) {
    const samples = [[], []];
    for (let i = 0; i < 24; i++) for (const j of [i % 2, 1 - i % 2]) {
      const start = performance.now();
      (j ? after : before)();
      if (i >= 3) samples[j].push(performance.now() - start);
    }
    console.log(label, '前后中位数（毫秒）', samples.map(s => s.sort((x, y) => x - y)[10].toFixed(3)));
  }
});
