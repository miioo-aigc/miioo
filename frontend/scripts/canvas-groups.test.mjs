import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addCanvasReference } from '../src/components/canvas/CanvasReferences.js';

import * as groups from '../src/components/canvas/CanvasGroups.js';
const node = (id, x, y, selected = true) => ({ id, type: 'image', position: { x, y }, measured: { width: 240, height: 264 }, selected, data: { creationPanelOpen: true } });

test('单组选中只关闭框选覆盖层，组合选中与悬停使用不同描边', () => {
  const component = readFileSync(new URL('../src/components/canvas/CanvasGroupNode.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/components/canvas/canvas-nodes.css', import.meta.url), 'utf8');
  assert.match(component, /state\.nodesSelectionActive/);
  assert.match(component, /node\.id === id && node\.selected/);
  assert.match(component, /!state\.nodes\.some\(\(node\) => node\.id !== id && node\.selected\)/);
  assert.match(component, /if \(hasSingleGroupSelection\) store\.setState\(\{ nodesSelectionActive: false \}\)/);
  assert.doesNotMatch(component, /resetSelectedElements|selected: false/);
  for (const className of ['canvas-group', 'canvas-group-stack']) {
    const hover = `.${className}:hover > .canvas-group-morph__frame`;
    const selected = `.${className}[data-selected="true"] > .canvas-group-morph__frame`;
    assert.ok(css.includes(hover));
    assert.ok(css.indexOf(selected) > css.indexOf(hover));
  }
  assert.match(css, /:hover > \.canvas-group-morph__frame \{ border-color: var\(--color-stroke-accent\); \}/);
  assert.match(css, /\[data-selected="true"\] > \.canvas-group-morph__frame \{ border-color: var\(--color-white-60\); outline: none; \}/);
});

test('堆叠封面按层级旋转并过渡阴影，不覆盖外层展开动画', () => {
  const preview = readFileSync(new URL('../src/components/canvas/CanvasGroupStackPreview.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/components/canvas/canvas-nodes.css', import.meta.url), 'utf8');
  assert.match(preview, /translate\(36px, 36px\)/);
  assert.match(preview, /rotate\(8deg\)/);
  assert.match(preview, /rotate\(16deg\)/);
  assert.match(preview, /opacity: index < cards.length - 3 \? 0 : 1/);
  assert.match(preview, /className="canvas-stack-preview__surface"><MemberPreview/);
  assert.match(css, /\.canvas-stack-preview__surface \{[^}]*transform-origin: center;/);
  assert.match(css, /\.canvas-stack-preview__surface \{[^}]*transform: rotate\(0deg\);[^}]*transition: transform 200ms ease-in-out, box-shadow 200ms ease-in-out;/);
  for (const [index, angle] of [5, 3, 2].entries()) {
    assert.ok(css.includes(`.canvas-stack-preview__card:nth-last-child(${index + 1}) { --canvas-stack-hover-angle: ${angle}deg; }`));
  }
  assert.match(css, /\.canvas-group-stack \.canvas-stack-preview__surface \{ box-shadow: 0px 0px 6px var\(--color-shadow\); \}/);
  assert.match(css, /\.canvas-group-stack:hover \.canvas-stack-preview__surface \{ transform: rotate\(var\(--canvas-stack-hover-angle, 0deg\)\); box-shadow: 0px 4px 16px var\(--color-shadow\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.canvas-stack-preview__surface \{ transition: none; \}/);
});

test('堆叠旋转从底层到顶层错峰进入，阴影和移开复位无延迟', () => {
  const css = readFileSync(new URL('../src/components/canvas/canvas-nodes.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.canvas-stack-preview__card:nth-child(n+2):nth-last-child(2),'));
  assert.ok(css.includes('.canvas-stack-preview__card:nth-child(2):last-child { --canvas-stack-hover-delay: 100ms; }'));
  assert.ok(css.includes('.canvas-stack-preview__card:nth-child(n+3):last-child { --canvas-stack-hover-delay: 200ms; }'));
  assert.match(css, /\.canvas-group-stack:hover \.canvas-stack-preview__surface \{ transition-delay: var\(--canvas-stack-hover-delay, 0ms\), 0ms; \}/);
  assert.match(css, /\.canvas-stack-preview__surface \{[^}]*transition: transform 200ms ease-in-out, box-shadow 200ms ease-in-out; \}/);
});

test('三层封面旋转后的中心均对齐312px外框中心，动画沿用封面坐标', () => {
  const preview = readFileSync(new URL('../src/components/canvas/CanvasGroupStackPreview.jsx', import.meta.url), 'utf8');
  const component = readFileSync(new URL('../src/components/canvas/CanvasGroupNode.jsx', import.meta.url), 'utf8');
  const transforms = [...preview.matchAll(/'translate\(([\d.]+)px, ([\d.]+)px\)(?: rotate\(([\d.]+)deg\))?'/g)];
  assert.equal(transforms.length, 3);
  for (const [, x, y, degrees] of transforms) {
    const angle = Number(degrees || 0) * Math.PI / 180;
    const centerX = Number(x) + 120 * (Math.cos(angle) - Math.sin(angle));
    const centerY = Number(y) + 120 * (Math.sin(angle) + Math.cos(angle));
    assert.ok(Math.abs(centerX - 156) < 0.001);
    assert.ok(Math.abs(centerY - 156) < 0.001);
  }
  assert.match(component, /element\.style\.transform/);
});

test('组内成员不再依赖双击解锁，点击身份不提升为父组', () => {
  const hook = readFileSync(new URL('../src/components/canvas/UseCanvasGrouping.js', import.meta.url), 'utf8');
  assert.doesNotMatch(hook, /editingGroupId|draggable: false/);
  assert.match(hook, /selectable: true/);
  assert.match(hook, /resolveSelectionId: \(node\) => node.id/);
});

test('直接拖动组内成员后只移动该成员，释放后保留20px边距', () => {
  const initial = groups.groupCanvasNodes([node('a', 100, 200), node('b', 400, 300)], 'g');
  const selected = groups.setCanvasSelection(initial, ['a']);
  assert.equal(selected[0].selected, false);
  const moving = selected.map((item) => item.id === 'a' ? { ...item, dragging: true, position: { x: -40, y: -30 } } : item);
  const during = groups.fitCanvasGroups(moving);
  assert.deepEqual(during[0].position, initial[0].position);
  const released = groups.fitCanvasGroups(during.map((item) => ({ ...item, dragging: false })));
  assert.deepEqual(groups.getCanvasAbsolutePosition(released, released[1]), { x: 40, y: 150 });
  assert.deepEqual(groups.getCanvasAbsolutePosition(released, released[2]), { x: 400, y: 300 });
  assert.deepEqual(released[1].position, { x: 20, y: 20 });
});

test('分组保留世界坐标，四边20px且组名位于框外，父节点在成员之前', () => {
  assert.equal(typeof groups.groupCanvasNodes, 'function');
  const original = [node('a', 100, 200), node('b', 400, 300)];
  const result = groups.groupCanvasNodes(original, 'g');
  assert.deepEqual(result[0].position, { x: 80, y: 180 });
  assert.deepEqual(result[0].style, { width: 580, height: 404 });
  assert.equal(result[0].data.label, '组合1');
  assert.equal(result[0].selected, true);
  for (const child of result.slice(1)) {
    assert.equal(child.parentId, 'g');
    assert.equal(child.selected, false);
    assert.equal(child.data.creationPanelOpen, false);
    assert.deepEqual(groups.getCanvasAbsolutePosition(result, child), original.find((item) => item.id === child.id).position);
  }
});

test('未选择时不分组，单个节点分组后保留世界坐标和边距', () => {
  const none = [node('a', 100, 200, false)];
  assert.equal(groups.groupCanvasNodes(none, 'g'), none);
  const single = [node('a', 100, 200)];
  const result = groups.groupCanvasNodes(single, 'g');
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'g');
  assert.equal(result[1].parentId, 'g');
  assert.deepEqual(result[1].position, { x: 20, y: 20 });
  assert.deepEqual(groups.getCanvasAbsolutePosition(result, result[1]), single[0].position);
});

test('跨组抽出成员，旧组剩一个自动解组，世界坐标保持', () => {
  const original = [...groups.groupCanvasNodes([node('a', 100, 200), node('b', 400, 300)], 'old'), node('c', 900, 500)];
  const result = groups.groupCanvasNodes(groups.setCanvasSelection(original, ['a', 'c']), 'new');
  assert.ok(!result.some((item) => item.id === 'old'));
  assert.equal(result.find((item) => item.id === 'b').parentId, undefined);
  for (const id of ['a', 'b', 'c']) {
    assert.deepEqual(groups.getCanvasAbsolutePosition(result, result.find((item) => item.id === id)), groups.getCanvasAbsolutePosition(original, original.find((item) => item.id === id)));
  }
  assert.equal(result.find((item) => item.id === 'a').parentId, 'new');
});

test('全选组内成员再分组保留父组，选中组框再分组保留子组', () => {
  const original = [node('a', 100, 200), node('b', 400, 300)];
  const first = groups.groupCanvasNodes(original, 'g1');
  for (const [ids, outer, inner] of [[['a', 'b'], 'g1', 'g2'], [['g1'], 'g2', 'g1']]) {
    const result = groups.groupCanvasNodes(groups.setCanvasSelection(first, ids), 'g2');
    assert.equal(result.length, 4);
    assert.equal(result.find(item => item.id === inner).parentId, outer);
    for (const source of original) {
      const child = result.find(item => item.id === source.id);
      assert.equal(child.parentId, inner);
      assert.deepEqual(groups.getCanvasAbsolutePosition(result, child), source.position);
    }
    const released = groups.ungroupCanvasNodes(groups.setCanvasSelection(result, ['g2']));
    assert.ok(!released.some(item => item.id === 'g2'));
    assert.equal(released.find(item => item.id === 'g1').parentId, undefined);
    for (const source of original) {
      const child = released.find(item => item.id === source.id);
      assert.equal(child.parentId, 'g1');
      assert.deepEqual(groups.getCanvasAbsolutePosition(released, child), source.position);
    }
    assert.equal(groups.ungroupCanvasNodes(groups.setCanvasSelection(first, ['a'])).length, first.length);
  }
});

test('Shift 多选及解组快捷键接线', () => {
  const page = readFileSync(new URL('../src/pages/CanvasPage.jsx', import.meta.url), 'utf8');
  const hook = readFileSync(new URL('../src/components/canvas/UseCanvasGrouping.js', import.meta.url), 'utf8');
  assert.match(page, /multiSelectionKeyCode=\{null\} selectionKeyCode=\{null\}/);
  assert.match(page, /event.metaKey \|\| event.ctrlKey \|\| event.shiftKey/);
  assert.match(page, /<CanvasSelectionInteraction\b/);
  assert.match(hook, /ungroupCanvasNodes\(current\)/);
});

test('跨组抽出后保留两个成员的旧组，所有父节点在子节点之前', () => {
  const original = [...groups.groupCanvasNodes([node('a', 100, 200), node('b', 400, 300), node('c', 800, 500)], 'old'), node('d', 1200, 600)];
  const result = groups.groupCanvasNodes(groups.setCanvasSelection(original, ['a', 'd']), 'new');
  assert.equal(result.filter((item) => item.parentId === 'old').length, 2);
  for (const item of result) {
    if (item.parentId) assert.ok(result.findIndex((parent) => parent.id === item.parentId) < result.indexOf(item));
    if (item.type !== 'canvasGroup') assert.deepEqual(groups.getCanvasAbsolutePosition(result, item), groups.getCanvasAbsolutePosition(original, original.find((before) => before.id === item.id)));
  }
});

test('选中祖先组与后代卡片时不拆出后代；嵌套解组保留世界坐标', () => {
  const inner = groups.groupCanvasNodes([node('a', 100, 200), node('b', 400, 300)], 'inner');
  const outer = groups.groupCanvasNodes([...inner, node('c', 800, 500)], 'outer');
  const result = groups.groupCanvasNodes(groups.setCanvasSelection([...outer, node('d', 1200, 600)], ['outer', 'a', 'd']), 'new');
  assert.equal(result.find((item) => item.id === 'a').parentId, 'inner');
  const released = groups.ungroupCanvasNodes(groups.setCanvasSelection(result, ['inner']));
  assert.equal(released.find((item) => item.id === 'a').parentId, 'outer');
  assert.deepEqual(groups.getCanvasAbsolutePosition(released, released.find((item) => item.id === 'a')), { x: 100, y: 200 });
});

test('支持组合再次打组，并递增名称', () => {
  assert.equal(typeof groups.groupCanvasNodes, 'function');
  const first = groups.groupCanvasNodes([node('a', 0, 0), node('b', 300, 0)], 'g1');
  const result = groups.groupCanvasNodes([...first, node('c', 700, 0)], 'g2');
  assert.equal(result[0].data.label, '组合2');
  assert.equal(result.find((item) => item.id === 'g1').parentId, 'g2');
  assert.deepEqual(groups.getCanvasAbsolutePosition(result, result.find((item) => item.id === 'a')), { x: 0, y: 0 });
});

test('成员移动或尺寸改变后重新贴合边界，其他成员世界坐标不变', () => {
  assert.equal(typeof groups.fitCanvasGroups, 'function');
  const original = groups.groupCanvasNodes([node('a', 100, 200), node('b', 400, 300)], 'g');
  const changed = original.map((item) => item.id === 'a' ? { ...item, position: { x: -50, y: -20 } } : item);
  const before = groups.getCanvasAbsolutePosition(changed, changed[2]);
  const fitted = groups.fitCanvasGroups(changed);
  assert.deepEqual(fitted[1].position, { x: 20, y: 20 });
  assert.deepEqual(groups.getCanvasAbsolutePosition(fitted, fitted[2]), before);
});

test('多选收起所有创作面板；单选可以打开面板', () => {
  assert.equal(typeof groups.setCanvasSelection, 'function');
  const nodes = [node('a', 0, 0), node('b', 300, 0)];
  assert.ok(groups.setCanvasSelection(nodes, ['a', 'b'], true).every((item) => !item.data.creationPanelOpen));
  assert.equal(groups.setCanvasSelection(nodes, ['a'], true)[0].data.creationPanelOpen, true);
});

test('组内添加参考图使用世界坐标而不是成员相对坐标', () => {
  const nodes = groups.groupCanvasNodes([node('a', 1000, 200), node('b', 1400, 200)], 'g');
  const result = addCanvasReference(nodes, 'a', { url: 'https://example.com/image.png', asset_type: 'image', name: '参考' });
  const reference = result.find(item => !nodes.some(existing => existing.id === item.id));
  assert.ok(reference);
  const ungrouped = addCanvasReference([node('a', 1000, 200)], 'a', { url: 'https://example.com/image.png', asset_type: 'image', name: '参考' });
  const expected = ungrouped.find(item => item.id !== 'a');
  assert.ok(expected);
  const position = groups.getCanvasAbsolutePosition(result, reference);
  assert.deepEqual(position, groups.getCanvasAbsolutePosition(ungrouped, expected));
  assert.ok(position.x < 1000 && position.y === 200);
});
