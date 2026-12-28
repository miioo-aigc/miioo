// 普通粘贴保持同步。仅跨画布的本地录音需要先取得目标画布的上传凭据。
export function prepareAudioPaste(nodes, options) {
  if (!options.sourceId || !options.canvasId || options.sourceId === options.canvasId) return null;
  const recordings = nodes.filter(({ type, data }) => type === 'audio'
    && data.asset?.source === 'local-upload' && !data.asset.liveMaterialAssetId);
  return recordings.length ? transferRecordings(nodes, recordings, options) : null;
}

async function transferRecordings(nodes, recordings, { sourceId, projectId, canvasId, signal, active, original, upload }) {
  const uploaded = new Map();
  const replacements = new Map();
  for (const node of recordings) {
    const id = node.data.asset.asset_id;
    if (!id || !active()) throw new Error('来源音频尚未就绪');
    if (!uploaded.has(id)) {
      const url = await original(sourceId, id, signal);
      if (!url || !active()) throw new Error('音频原件不可用');
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error('读取音频失败');
      const blob = await response.blob();
      const mime = blob.type.split(';')[0];
      const ext = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-wav': 'wav' }[mime] || mime.split('/')[1];
      if (!blob.size || !mime.startsWith('audio/') || !active()) throw new Error('无效的音频原件');
      const file = new File([blob], `audio-${id}.${ext}`, { type: mime });
      const asset = await upload(file, 'audio', { projectId, canvasId, signal });
      if (!asset?.asset_id || !active()) throw new Error('上传音频失败');
      uploaded.set(id, asset.asset_id);
    }
    // 目标节点只登记当前录音，不携带来源节点的服务端结果身份。
    const data = { ...node.data, asset: { ...node.data.asset, asset_id: uploaded.get(id) } };
    delete data.nodeResults;
    replacements.set(node, { ...node, data });
  }
  return nodes.map(node => replacements.get(node) || node);
}
