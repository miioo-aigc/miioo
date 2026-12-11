import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCanvasEdgePointerPosition, getNearestCanvasPathPoint } from '../src/components/canvas/CanvasConnectionEdgePosition.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('连线操作按 SVG 屏幕矩阵换算到画布悬停坐标', () => {
  const inverseMatrix = {
    transform: ({ x, y }) => ({
      x: (x - 100) / 2,
      y: (y - 50) / 2,
    }),
  };
  const event = {
    clientX: 150,
    clientY: 230,
    currentTarget: {
      getScreenCTM: () => ({ inverse: () => inverseMatrix }),
      ownerSVGElement: {
        createSVGPoint: () => ({
          x: 0,
          y: 0,
          matrixTransform(matrix) {
            return matrix.transform(this);
          },
        }),
      },
    },
  };

  assert.deepEqual(getCanvasEdgePointerPosition(event), { x: 25, y: 90 });
  assert.equal(getCanvasEdgePointerPosition({ clientX: 0, clientY: 0 }), null);
});

test('剪刀中心投影到鼠标附近连线的最近点', () => {
  const path = {
    getTotalLength: () => 100,
    getPointAtLength: (length) => ({ x: length, y: 0 }),
  };

  const nearest = getNearestCanvasPathPoint(path, { x: 20, y: 12 });
  assert.ok(Math.abs(nearest.x - 20) < 0.05);
  assert.ok(Math.abs(nearest.y) < 0.05);
});

test('剪刀图标悬停渐显，并在 tooltip 出现 200ms 后才允许删除', () => {
  const edge = read('src/components/canvas/CanvasConnectionEdge.jsx');
  const tooltip = read('src/components/ui/Tooltip.jsx');
  const interactionPath = edge.match(/className="react-flow__edge-interaction"[\s\S]*?\/>/)?.[0] || '';
  const groupOpeningTag = edge.match(/return <g([^>]*)>/)?.[1] || '';

  assert.doesNotMatch(groupOpeningTag, /onPointer/);
  assert.match(interactionPath, /onPointerEnter=/);
  assert.match(interactionPath, /onPointerMove=\{placeActionAtPointer\}/);
  assert.match(interactionPath, /onPointerLeave=/);
  assert.match(edge, /getNearestCanvasPathPoint\(interactionPathRef\.current, pointerPosition\)/);
  assert.match(edge, /translate\(\$\{actionPosition\.x\}px, \$\{actionPosition\.y\}px\)/);
  assert.match(edge, /transition-opacity duration-300 ease-in/);
  assert.match(edge, /<Tooltip variant="canvas" label="删除连线" offset=\{6\} onVisibleChange=\{handleTooltipVisibleChange\} hideOnPointerDown=\{false\}>/);
  assert.match(edge, /window\.setTimeout\(\(\) => setDeleteArmed\(true\), 200\)/);
  assert.match(edge, /if \(deleteArmed\) data\?\.onDelete\?\.\(id\)/);
  assert.doesNotMatch(edge, /onPointerDown=\{\(event\) => \{ event\.stopPropagation\(\); if \(deleteArmed\)/);
  assert.match(tooltip, /onPointerDownCapture=\{hideOnPointerDown \? handleMouseLeave : undefined\}/);
});
