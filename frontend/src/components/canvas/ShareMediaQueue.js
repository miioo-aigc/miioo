import { getCanvasMediaSize } from './CanvasMediaSize.js';

// 只保留卡片大小的首帧。直接绘制，不读取跨域视频像素。
export function paintShareFrame(canvas, video) {
  const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
}

export function resizeSharedNode(nodes, id, width, height) {
  const node = nodes.find(item => item.id === id);
  const size = getCanvasMediaSize({ asset_type: node?.data.mediaType, width, height });
  if (!size || (size.width === node.data.mediaSize.width && size.height === node.data.mediaSize.height)) return nodes;
  return nodes.map(item => item !== node ? item : { ...node, style: { ...node.style, width: size.width },
    data: { ...node.data, mediaSize: size } });
}

// 排队不计时。慢请求只让出调度名额，不中止正在加载的媒体。
export function createShareQueue(limit = 4) {
  const waiting = new Set();
  let active = 0;
  function drain() {
    while (active < limit && waiting.size) {
      const job = waiting.values().next().value;
      waiting.delete(job);
      active++;
      job.timer = setTimeout(job.release, 15000);
      job.start();
    }
  }
  return start => {
    const job = { start, release() {
      if (waiting.delete(job) || job.timer == null) return;
      clearTimeout(job.timer);
      job.timer = null;
      active--;
      drain();
    } };
    waiting.add(job);
    drain();
    return job.release;
  };
}
