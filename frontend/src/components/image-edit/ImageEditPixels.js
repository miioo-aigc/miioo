import { validateExpansion } from '../../utils/MediaEditPolicy.js';

// 以当前显示的原图为基准换回源像素。先向下取整总增量再平分，避免四边各自四舍五入超过三倍面积。
export function workbenchGeometry(source, canvas, imageZoom) {
  const zoom = Math.min(imageZoom, canvas.width / source.width, canvas.height / source.height);
  // 缩放上限由宽高相除得出，消除逆运算产生的整像素下溢。
  const scale = (1 + Number.EPSILON) / zoom;
  const horizontal = Math.max(0, Math.floor(canvas.width * scale) - source.width);
  const vertical = Math.max(0, Math.floor(canvas.height * scale) - source.height);
  const left = Math.floor(horizontal / 2);
  const top = Math.floor(vertical / 2);
  const right = horizontal - left;
  const bottom = vertical - top;
  validateExpansion({
    left_expansion_ratio: left / source.width,
    right_expansion_ratio: right / source.width,
    up_expansion_ratio: top / source.height,
    down_expansion_ratio: bottom / source.height,
  });
  return { left, right, top, bottom };
}

export async function exportInpaintMask(source, workbench) {
  const { width, height } = source;
  // destination-out 将笔画的不透明度反转，工作台只接受输出 alpha < 128 的选区。
  const pixels = source.getContext('2d').getImageData(0, 0, width, height).data;
  const minimum = workbench ? 128 : 1;
  let alpha = 3;
  while (alpha < pixels.length && pixels[alpha] < minimum) alpha += 4;
  if (alpha >= pixels.length) return null;
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const context = output.getContext('2d');
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'destination-out';
  context.drawImage(source, 0, 0);
  if (!workbench) return output.toDataURL('image/png');
  const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('蒙版生成失败，请重新绘制');
  return new File([blob], 'mask.png', { type: 'image/png' });
}
