// 用每个播放器稳定的暂停回调区分实例，同一音频的不同卡片也要互斥。
let activePause = null;

export function playCanvasAudio(media) {
  if (activePause !== media.pause) activePause?.();
  activePause = media.pause;
  return media.play();
}

export function releaseCanvasAudio(pause) {
  if (activePause === pause) activePause = null;
}
