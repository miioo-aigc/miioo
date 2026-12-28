import { getCanvasImagePreview, getCanvasOriginalImage, getCanvasVideoPoster } from './CanvasMediaSources.js';

const AREA = 240 * 240;
const MAX_EDGE = 480;
const imageDimensions = new Map();
const pendingProbes = [];
let activeProbes = 0;

// 图片与视频共用额度。排队时间也计入原来的 8 秒预算，避免批量导入逐轮等待。
function scheduleProbe(start) {
  const deadline = Date.now() + 8000;
  return new Promise(resolve => {
    pendingProbes.push({ start, deadline, resolve });
    drainProbes();
  });
}

function drainProbes() {
  while (activeProbes < 4 && pendingProbes.length) {
    const { start, deadline, resolve } = pendingProbes.shift();
    const remaining = deadline - Date.now();
    if (remaining <= 0) { resolve(null); continue; }
    activeProbes++;
    new Promise(done => start(done, remaining)).then(resolve, () => resolve(null)).finally(() => {
      activeProbes--;
      drainProbes();
    });
  }
}

// 生成记录的宽高可能是请求尺寸；以原文件解码后的尺寸统一所有入口。
function readImageDimensions(url) {
  if (imageDimensions.has(url)) return imageDimensions.get(url);
  const task = scheduleProbe((resolve, remaining) => {
    const image = new Image();
    const finish = () => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(image.naturalWidth > 0 && image.naturalHeight > 0
        ? { width: image.naturalWidth, height: image.naturalHeight } : null);
    };
    const timer = setTimeout(() => { finish(); image.removeAttribute?.('src'); }, remaining);
    image.onload = image.onerror = finish;
    image.src = url;
  });
  imageDimensions.set(url, task);
  if (imageDimensions.size > 200) imageDimensions.delete(imageDimensions.keys().next().value);
  task.then((size) => { if (!size && imageDimensions.get(url) === task) imageDimensions.delete(url); });
  return task;
}

export function getCanvasMediaSize(asset) {
  if (!asset || !['image', 'video'].includes(asset.asset_type)) return null;
  const width = Number(asset.width || asset.metadata?.width);
  const height = Number(asset.height || asset.metadata?.height);
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) return null;
  const ratio = width / height;
  const w = Math.sqrt(AREA * ratio);
  const h = Math.sqrt(AREA / ratio);
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  // 图片和视频内容保持精确比例，外框另外容纳两侧各 1px 边框，避免 contain 留缝。
  return { width: w * scale + 2, height: h * scale + 2 };
}

export function getCanvasAssetNodeSize(asset) {
  const size = getCanvasMediaSize(asset) || { width: 240, height: 240 };
  return { width: size.width, height: size.height + 24 };
}

// Import layout and rendered nodes share the same metadata probe; failed media keeps its default card.
export function prepareCanvasMediaAsset(asset) {
  if (asset?.asset_type === 'image') {
    // 本地裁剪或翻转已从输出画布取得像素尺寸。
    if (asset.localOutputSize === true && getCanvasMediaSize(asset)) return Promise.resolve(asset);
    const url = getCanvasMediaSize(asset)
      ? getCanvasOriginalImage(asset) || getCanvasImagePreview(asset)
      : getCanvasImagePreview(asset) || getCanvasOriginalImage(asset);
    if (!url) return Promise.resolve(asset);
    return readImageDimensions(url).then((size) => size ? { ...asset, ...size } : asset);
  }
  if (getCanvasMediaSize(asset) || !['image', 'video'].includes(asset?.asset_type) || !asset.url) return Promise.resolve(asset);
  return scheduleProbe((resolve, remaining) => {
    const poster = asset.asset_type === 'video' ? getCanvasVideoPoster(asset) : undefined;
    const video = asset.asset_type === 'video' && !poster;
    const media = video ? document.createElement('video') : new Image();
    let timer;
    const finish = () => {
      clearTimeout(timer);
      const width = video ? media.videoWidth : media.naturalWidth;
      const height = video ? media.videoHeight : media.naturalHeight;
      media.onload = media.onloadedmetadata = media.onerror = null;
      resolve(width && height ? { ...asset, width, height } : asset);
      media.removeAttribute?.('src');
      if (video) media.load();
    };
    media.onerror = finish;
    if (video) { media.preload = 'metadata'; media.onloadedmetadata = finish; }
    else media.onload = finish;
    timer = setTimeout(finish, remaining);
    media.src = poster || (video ? asset.url : getCanvasImagePreview(asset));
  }).then(result => result || asset);
}
