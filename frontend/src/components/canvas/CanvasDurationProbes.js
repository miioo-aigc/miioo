// 只持有当前剪辑引用中尚未取得时长的媒体，移动节点不重启读取。
export function createDurationProbes(createElement, seconds) {
  const pending = new Map();
  let active = 0;
  function release(id) {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    const { media } = entry;
    if (!media) return;
    active--;
    entry.media = null;
    clearTimeout(entry.timer);
    media.ondurationchange = media.onloadedmetadata = media.onerror = null;
    media.removeAttribute('src');
    media.load();
  }
  function sync(nodes, setNodes) {
    const inputs = new Set();
    for (const node of nodes) {
      if (node.type === 'clip') for (const ref of node.data.referenceInputs || []) inputs.add(ref.sourceId);
    }
    const keep = new Set();
    for (const { id, type, data } of nodes) {
      if (!inputs.has(id) || (type !== 'audio' && type !== 'video')) continue;
      const asset = data.asset;
      const urls = [...new Set([asset?.url, asset?.originalUrl, asset?.original_url, asset?.playbackUrl, asset?.previewUrl]
        .filter(value => typeof value === 'string' && value.trim()))];
      const url = urls[0];
      if (!url || seconds(data.asset)) continue;
      keep.add(id);
      const old = pending.get(id);
      const key = asset.asset_id || asset.liveMaterialAssetId;
      if (old?.type === type && old.key === key && old.urls.length === urls.length && urls.every((v,i) => old.urls[i] === v)) continue;
      release(id);
      pending.set(id, { urls, key, primary: asset.url, type, index: 0, started: false });
    }
    for (const id of pending.keys()) if (!keep.has(id)) release(id);
    drain(setNodes);
  }
  function drain(setNodes) {
    for (const [id, entry] of pending) {
      if (active >= 4) break;
      if (entry.started) continue;
      const { type, urls, primary, key } = entry;
      const media = createElement(type);
      entry.started = true;
      entry.media = media;
      active++;
      media.preload = 'metadata';
      const finish = (success) => {
        if (pending.get(id) !== entry || entry.media !== media) return false;
        release(id);
        if (!success) {
          entry.index++;
          entry.started = entry.index >= urls.length;
        }
        pending.set(id, entry);
        drain(setNodes);
        return true;
      };
      media.onerror = () => finish(false);
      entry.timer = setTimeout(() => finish(false), 30000);
      media.ondurationchange = media.onloadedmetadata = () => {
        const duration = media.duration;
        if (!Number.isFinite(duration) || duration < 0.001) return;
        if (!finish(true)) return;
        setNodes(items => items.map(item => item.id === id && item.type === type && item.data.asset?.url === primary
          && (item.data.asset?.asset_id || item.data.asset?.liveMaterialAssetId) === key && !seconds(item.data.asset)
          ? { ...item, data: { ...item.data, asset: { ...item.data.asset, duration_ms: duration * 1000 } } } : item),
        { record: false, origin: 'system' });
      };
      media.src = urls[entry.index];
    }
  }
  function retry(id, setNodes) {
    const entry = pending.get(id);
    if (!entry) return 'missing';
    if (entry.index < entry.urls.length) return 'loading';
    entry.index = 0;
    entry.started = false;
    drain(setNodes);
    return 'retry';
  }
  return { sync, retry, dispose() { for (const id of pending.keys()) release(id); } };
}
