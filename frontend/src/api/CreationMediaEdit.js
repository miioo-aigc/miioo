// 仅提交编辑器本次使用的参数。File 留在直传阶段，不进入轮次或待确认记录。
export async function editParameters(operation, options, upload) {
  const { prompt, start_time: startSeconds, end_time: endSeconds, speed, duration } = options;
  const png = async file => {
    if (!(file instanceof Blob) || file.type !== 'image/png') throw new Error('请重新导出 PNG 图片');
    return (await upload(file)).assetId;
  };
  switch (operation) {
    case 'image.crop':
    case 'image.flip':
      return { resultAssetId: await png(options.file) };
    case 'image.erase':
      return { maskAssetId: await png(options.mask) };
    case 'image.inpaint':
      if (!prompt?.trim()) throw new Error('请输入重绘提示词');
      return { maskAssetId: await png(options.mask), prompt };
    case 'image.upscale':
      return { size: options.target_resolution };
    case 'image.outpaint':
      return { geometry: options.geometry, prompt: prompt?.trim() ?? '' };
    case 'video.upscale':
      return { resolution: options.resolution.toLowerCase() };
    case 'video.subtitle_remove':
      return options.region ? { region: options.region } : {};
    case 'video.frame_extract':
      if (!Number.isFinite(options.timestamp) || options.timestamp < 0 || options.timestamp > 3600 ||
        options.timestamp >= duration) throw new Error('请选择视频时长内且不超过 60 分钟的画面');
      return { timestamp: options.timestamp };
    case 'video.trim':
    case 'audio.trim': {
      if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || startSeconds < 0 ||
        endSeconds <= startSeconds || endSeconds > duration || endSeconds - startSeconds > 600 || endSeconds > 3600) {
        throw new Error('请选择有效片段，最长可截取 10 分钟，结束时间不能超过 60 分钟');
      }
      if (operation === 'audio.trim' && (duration > 600 || !Number.isInteger(startSeconds * 10) || !Number.isInteger(endSeconds * 10))) {
        throw new Error('请选择 10 分钟以内的音频，按 0.1 秒截取');
      }
      return { startSeconds, endSeconds };
    }
    case 'audio.speed':
      if (duration > 600) throw new Error('请选择 10 分钟以内的音频');
      if (!Number.isFinite(speed) || speed < 0.5 || speed > 3 || speed === 1 ||
        Number(speed.toFixed(2)) !== speed || options.preserve_pitch !== true) {
        throw new Error('请选择 0.5 至 3 倍的非原速，最多保留两位小数并保持音调');
      }
      return { speed, preservePitch: true };
    default:
      throw new Error('不支持此编辑方式');
  }
}
