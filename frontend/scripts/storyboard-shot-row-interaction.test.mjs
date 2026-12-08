import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStoryboardRowInteractiveTarget,
  STORYBOARD_ROW_INTERACTIVE_SELECTOR,
} from '../src/components/storyboard/StoryboardShotRowInteraction.js';

function targetMatching(selector) {
  return { closest: (query) => query.includes(selector) ? {} : null };
}

test('原生表单和显式行内组件不会触发行级反选', () => {
  for (const selector of ['button', 'input', 'textarea', 'select', '[role="button"]', '[contenteditable="true"]', '[data-storyboard-row-interactive="true"]']) {
    assert.equal(STORYBOARD_ROW_INTERACTIVE_SELECTOR.includes(selector), true);
    assert.equal(isStoryboardRowInteractiveTarget(targetMatching(selector)), true);
  }
});

test('分镜行纯空白区域仍可触发行级选择或取消激活', () => {
  assert.equal(isStoryboardRowInteractiveTarget({ closest: () => null }), false);
  assert.equal(isStoryboardRowInteractiveTarget(null), false);
});
