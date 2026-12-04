import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getParamMenuScrollStyle,
  PARAM_MENU_ITEM_HEIGHT,
  PARAM_MENU_VERTICAL_PADDING,
  PARAM_MENU_VISIBLE_ITEMS,
} from '../src/components/storyboard/StoryboardParamMenu.js';

test('五项及以下由内容自适应高度', () => {
  assert.deepEqual(getParamMenuScrollStyle(0), { maxHeight: 'none', overflowY: 'visible' });
  assert.deepEqual(getParamMenuScrollStyle(4), { maxHeight: 'none', overflowY: 'visible' });
  assert.deepEqual(getParamMenuScrollStyle(5), { maxHeight: 'none', overflowY: 'visible' });
});

test('超过五项时展示五个半选项并启用纵向滚动', () => {
  const expectedHeight = PARAM_MENU_VISIBLE_ITEMS * PARAM_MENU_ITEM_HEIGHT + PARAM_MENU_VERTICAL_PADDING;
  assert.deepEqual(getParamMenuScrollStyle(6), { maxHeight: `${expectedHeight}px`, overflowY: 'auto' });
  assert.deepEqual(getParamMenuScrollStyle(20), { maxHeight: `${expectedHeight}px`, overflowY: 'auto' });
  assert.equal(expectedHeight, 195);
});
