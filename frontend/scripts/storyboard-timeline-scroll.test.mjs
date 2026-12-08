import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canScrollTimelineInDirection,
  getHorizontalWheelDelta,
  getNearestVisibleScrollLeft,
} from '../src/components/storyboard/StoryboardTimelineScroll.js';

test('普通鼠标纵向滚轮转换为横向位移，触摸板优先使用横向位移', () => {
  assert.equal(getHorizontalWheelDelta({ deltaX: 0, deltaY: 120 }), 120);
  assert.equal(getHorizontalWheelDelta({ deltaX: -80, deltaY: 12 }), -80);
});

test('仅在对应方向仍有横向空间时接管滚轮', () => {
  const timeline = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 400 };
  assert.equal(canScrollTimelineInDirection(timeline, -100), false);
  assert.equal(canScrollTimelineInDirection(timeline, 100), true);
  timeline.scrollLeft = 600;
  assert.equal(canScrollTimelineInDirection(timeline, 100), false);
  assert.equal(canScrollTimelineInDirection(timeline, -100), true);
});

test('激活卡片不可见时滚到最近边界，已完整可见时不滚动', () => {
  const timeline = { scrollLeft: 200, clientWidth: 500 };
  assert.equal(getNearestVisibleScrollLeft(timeline, { offsetLeft: 120, offsetWidth: 100 }), 120);
  assert.equal(getNearestVisibleScrollLeft(timeline, { offsetLeft: 620, offsetWidth: 240 }), 360);
  assert.equal(getNearestVisibleScrollLeft(timeline, { offsetLeft: 300, offsetWidth: 240 }), null);
});
