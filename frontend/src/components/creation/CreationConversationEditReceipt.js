const taskKinds = {
  'image.crop': 'local', 'image.flip': 'local', 'image.upscale': 'image', 'image.inpaint': 'image',
  'image.erase': 'image', 'image.outpaint': 'image', 'video.subtitle_remove': 'video', 'video.upscale': 'video',
  'video.frame_extract': 'compute.media', 'video.trim': 'compute.media', 'audio.trim': 'compute.media', 'audio.speed': 'compute.media',
};

// 查回和后续读取也必须仍是本次独立编辑。选帧来源是视频，结果是图片。
export function readEditCard(turn, identity, source, operation) {
  const type = operation === 'video.frame_extract' ? 'image' : operation.split('.')[0];
  const card = turn.cards.length === 1 && turn.cards[0];
  if (turn.requestId !== identity.requestId || turn.sessionId !== identity.sessionId ||
      turn.id !== identity.turnId || turn.sequence !== identity.sequence || turn.id === source.turnId || turn.taskId !== identity.taskId ||
      turn.taskKind !== taskKinds[operation] || (turn.taskKind !== 'local' && !turn.taskId) ||
      turn.input.operation !== operation || Object.entries(source).some(([key, value]) => turn.input.source?.[key] !== value) ||
      turn.mediaType !== type || !card || card.index !== 0 || card.type !== type) {
    throw new Error('编辑结果与来源或请求不匹配，请查询原请求');
  }
  if (card.status === 'ready' && (!card.historyId || !card.assetId || !card[type + 'Url'])) {
    throw new Error('编辑结果缺少历史或媒体地址，请查询原请求');
  }
  return card;
}
