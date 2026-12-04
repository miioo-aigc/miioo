import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutConversationResults as layout } from '../src/components/creation/CreationConversationResultLayout.js';

test('landscape short edge below 240px uses two columns and packs by span', () => {
  const sizes = layout(960, Array(5).fill('16:9'));
  assert.deepEqual(sizes.map((size) => size.row), [0, 0, 1, 1, 2]);
  assert.ok(sizes.every((size) => size.width === 478 && size.height === 268.875));
});
test('portrait exceeding 500px at two columns returns to one column', () => {
  const sizes = layout(960, Array(5).fill('9:16'));
  assert.ok(sizes.every((size) => size.width === 237));
  assert.deepEqual(sizes.map((size) => size.row), [0, 0, 0, 0, 1]);
});
test('audio always occupies one column, including a single result', () => {
  assert.deepEqual(layout(960, ['16:9'], ['audio']), [{ width: 237, height: 133.3125, row: 0 }]);
});
test('240px and 500px boundaries use strict comparisons', () => {
  assert.equal(layout(972, ['1:1'])[0].width, 240);
  assert.equal(layout(968, ['1:1'])[0].width, 482);
  assert.equal(layout(1004, ['2:1'])[0].width, 500);
  assert.equal(layout(1008, ['2:1'])[0].width, 249);
});
test('mixed media preserve ratios and order with span-aware wrapping', () => {
  const sizes = layout(960, ['16:9', '9:16', '16:9', '16:9'], ['image', 'video', 'audio', 'image']);
  assert.deepEqual(sizes.map((size) => size.row), [0, 0, 0, 1]);
  assert.deepEqual(sizes.map((size) => size.width), [478, 237, 237, 478]);
  assert.deepEqual(layout(960, []), []);
  assert.ok(Number.isFinite(layout(960, ['invalid'])[0].height));
});
