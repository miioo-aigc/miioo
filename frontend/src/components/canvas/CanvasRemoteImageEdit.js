export async function canvasImageEditInput(options, imageAssetId, upload) {
  const prompt = options.prompt?.trim();
  switch (options.mode) {
    case 'erase':
    case 'inpaint': {
      if (options.mode === 'inpaint' && !prompt) throw new Error('请输入重绘提示词');
      if (!(options.mask instanceof Blob) || options.mask.type !== 'image/png') throw new Error('请重新涂抹编辑区域');
      const mask = await upload(options.mask);
      if (!mask?.asset_id) throw new Error('蒙版上传失败，请重试');
      return { operation: 'image.edit', parameters: { imageAssetId, maskAssetId: mask.asset_id,
        prompt: options.mode === 'erase' ? '移除蒙版选中内容，自然补全背景，保持其余区域不变' : prompt } };
    }
    case 'upscale':
      return { operation: 'image.smart_upscale', parameters: { imageAssetId, size: options.target_resolution,
        prompt: '提升图片清晰度，保留原图构图和内容' } };
    case 'outpaint':
      if (!prompt) throw new Error('请输入扩图提示词');
      return { operation: 'image.outpaint', parameters: { imageAssetId, geometry: options.geometry, prompt } };
    default: throw new Error('不支持此画布编辑方式');
  }
}

export async function waitForCanvasImageEdit(run, getRun, check, wait = () => new Promise(resolve => setTimeout(resolve, 1500))) {
  check();
  for (let i = 0; ['queued', 'running', 'pending', 'processing'].includes(run.status); i++) {
    if (i >= 1200) throw new Error('生成仍在进行，请稍后查看任务');
    await wait();
    check();
    run = await getRun(run.executionId);
    check();
  }
  if (run.status !== 'succeeded') throw new Error(run.errorMessage || '图片编辑未成功，请检查任务状态');
  const output = run.outputs?.[0];
  if (!output?.assetId || !output.resultId) throw new Error('图片编辑结果尚未确认，请刷新画布查看');
  return output;
}
