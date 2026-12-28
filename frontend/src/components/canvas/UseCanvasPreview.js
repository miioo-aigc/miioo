import { useEffect, useRef, useState } from 'react';

const callbacks = new WeakMap();
let observer;

export function observePreview(host, update, mediaRef) {
  if (!host || typeof IntersectionObserver === 'undefined') return;
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting);
  }, { rootMargin: '240px' });
  let timer;
  let visible = false;
  function schedule() {
    clearTimeout(timer);
    if (visible) return;
    timer = setTimeout(() => {
      const media = mediaRef?.current;
      // 保留暂停位置，避免干扰原生控制条、画中画和待播放请求。
      if (media && (!media.paused || media.seeking || (!media.ended && media.currentTime > 0) ||
        media.ownerDocument?.pictureInPictureElement === media)) return;
      if (!host.matches(':focus-within')) update(false);
    }, 1800);
  }
  callbacks.set(host, near => {
    visible = near;
    if (near) update(true);
    schedule();
  });
  const wake = () => { update(true); schedule(); };
  host.addEventListener('pointerdown', wake, true);
  host.addEventListener('focusin', wake);
  host.addEventListener('focusout', schedule);
  const recheck = ['pause', 'ended', 'seeked', 'leavepictureinpicture', 'emptied'];
  for (const event of recheck) host.addEventListener(event, schedule, true);
  observer.observe(host);
  return () => {
    clearTimeout(timer);
    callbacks.delete(host);
    observer.unobserve(host);
    host.removeEventListener('pointerdown', wake, true);
    host.removeEventListener('focusin', wake);
    host.removeEventListener('focusout', schedule);
    for (const event of recheck) host.removeEventListener(event, schedule, true);
  };
}

export function useCanvasPreview(pinned, mediaRef) {
  const host = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => observePreview(host.current, setNear, mediaRef), [mediaRef]);
  return [host, Boolean(pinned || near)];
}

export function releaseDetachedMedia(media) {
  // 严格模式可能立即重新挂接同一元素，等提交完成后再释放。
  queueMicrotask(() => {
    if (media.isConnected || !media.hasAttribute('src')) return;
    media.pause();
    media.removeAttribute('src');
    media.load();
  });
}

export function useCanvasMediaRelease(ref, mounted) {
  useEffect(() => {
    const media = ref.current;
    if (media) return () => releaseDetachedMedia(media);
  }, [ref, mounted]);
}
