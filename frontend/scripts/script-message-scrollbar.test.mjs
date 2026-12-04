import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../src/components/script/ScriptMessageArea.jsx', import.meta.url), 'utf8');

test('对话内容溢出一屏后保留透明滚动条热区', () => {
  assert.ok(source.includes('scrollHeight > clientHeight + 1'));
  assert.match(source, /scrollbarState.overflows &&/);
  assert.match(source, /width: '28px'/);
});

test('鼠标进入滚动条区域时显示且停留期间不自动隐藏', () => {
  assert.match(source, /onPointerEnter={showScrollbar}/);
  assert.match(source, /onPointerLeave={hideScrollbar}/);
  assert.match(source, /scrollbarHoveredRef.current || scrollbarDraggingRef.current/);
});

test('滚动条支持点击轨道和拖拽滑块', () => {
  assert.match(source, /onPointerDown={handleScrollbarPointerDown}/);
  assert.ok(source.includes("window.addEventListener('pointermove'"));
  assert.match(source, /container.scrollTop = ratio/);
  assert.doesNotMatch(source, /pointerEvents: 'none'/);
});
