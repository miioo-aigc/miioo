export async function canvasImageEditInput(options, imageAssetId, upload) {
  const prompt = options.prompt?.trim();
  switch (options.mode) {
    case 'erase':
    case 'inpaint': {
      if (options.mode === 'inpaint' && !prompt) throw new Error('请输入重绘提示词');
      if (!(options.mask instanceof Blob) || options.mask.type !== 'image/png') throw new Error('请重新涂抹编辑区域');
      const mask = await upload(options.mask);
      if (!mask?.asset_id) throw new Error('蒙版上传失败，请重试');
      const parameters = { imageAssetId, maskAssetId: mask.asset_id };
      if (options.mode === 'erase') return { operation: 'image.erase', parameters };
      return { operation: 'image.edit', parameters: { ...parameters, prompt } };
    }
    case 'upscale':
      return { operation: 'image.smart_upscale', parameters: { imageAssetId, size: options.target_resolution,
        prompt: '提升图片清晰度，保留原图构图和内容' } };
    case 'outpaint':
      return { operation: 'image.outpaint', parameters: { imageAssetId, geometry: options.geometry, prompt: prompt ?? '' } };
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
