import { useEffect, useRef } from 'react';
import { hasBlockingDialog } from './CanvasModalGuard';

// 一个文档一组手势监听；选中触发重新渲染时，手势仍归属于同一容器引用。
const byDocument = new WeakMap();
function subscribeGesture(containerRef, notify) {
  let hub = byDocument.get(document);
  if (!hub) {
    const players = new Map();
    let current = null;
    let allowed = null; // null 表示初始或键盘选择，false 表示框选或拖动。
    const move = event => {
      if (!current || current.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 3) cancel();
    };
    const cancel = () => {
      if (current) document.removeEventListener('pointermove', move, true);
      current = null;
      allowed = false;
    };
    const down = event => {
      cancel();
      if (event.button !== 0) return;
      const node = event.target?.closest?.('.react-flow__node');
      const player = players.get(node);
      if (!player) return;
      allowed = player.ref;
      current = { id: event.pointerId, x: event.clientX, y: event.clientY, notify: player.notify };
      document.addEventListener('pointermove', move, true);
    };
    const up = event => {
      if (!current || current.id !== event.pointerId) return;
      move(event);
      if (!current) return;
      document.removeEventListener('pointermove', move, true);
      const notify = current.notify;
      current = null;
      const player = players.get(allowed.current?.closest('.react-flow__node'));
      if (player?.ref === allowed) notify?.();
    };
    const key = () => { if (!current) allowed = null; };
    const events = [['pointerdown', down], ['pointerup', up], ['pointercancel', cancel], ['keydown', key]];
    for (const [type, fn] of events) document.addEventListener(type, fn, true);
    window.addEventListener('blur', cancel);
    hub = {
      players,
      defer(ref, notify) {
        if (!current || allowed !== ref) return false;
        current.notify = notify;
        return true;
      },
      permitted: ref => allowed === null || allowed === ref,
      release(ref) {
        if (allowed === ref) cancel();
        if (players.size) return;
        for (const [type, fn] of events) document.removeEventListener(type, fn, true);
        window.removeEventListener('blur', cancel);
        byDocument.delete(document);
      },
    };
    byDocument.set(document, hub);
  }
  const node = containerRef.current?.closest('.react-flow__node');
  if (node) hub.players.set(node, { ref: containerRef, notify });
  return {
    defer: notify => hub.defer(containerRef, notify),
    permitted: () => hub.permitted(containerRef),
    dispose() {
      if (hub.players.get(node)?.ref === containerRef) hub.players.delete(node);
      hub.release(containerRef);
    },
  };
}

// 单击节点才允许鼠标选中自动播放；框选及拖动不触发，键盘选中仍可播放。
export function useCanvasVideoAutoplay(videoRef, containerRef, active, src, play, pause) {
  const subscription = useRef(null);
  useEffect(() => {
    const listener = subscribeGesture(containerRef);
    subscription.current = listener;
    return () => {
      listener.dispose();
      subscription.current = null;
    };
  }, [containerRef]);
  useEffect(() => {
    const start = () => {
      if (hasBlockingDialog()) return;
      const video = videoRef.current;
      if (!video) return;
      video.muted = false;
      void play({ automatic: true });
    };
    const deferred = subscription.current?.defer(active ? start : null);
    if (!active) pause();
    else if (!deferred && subscription.current?.permitted()) start();
  }, [active, src, videoRef, play, pause, containerRef]);
}
