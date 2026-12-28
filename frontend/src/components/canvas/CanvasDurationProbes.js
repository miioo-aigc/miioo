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
    media.onloadedmetadata = media.onerror = null;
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
      const url = data.asset?.url;
      if (!url || seconds(data.asset)) continue;
      keep.add(id);
      const old = pending.get(id);
      if (old?.url === url && old.type === type) continue;
      release(id);
      pending.set(id, { url, type, started: false });
    }
    for (const id of pending.keys()) if (!keep.has(id)) release(id);
    drain(setNodes);
  }
  function drain(setNodes) {
    for (const [id, entry] of pending) {
      if (active >= 4) break;
      if (entry.started) continue;
      const { type, url } = entry;
      const media = createElement(type);
      entry.started = true;
      entry.media = media;
      active++;
      media.preload = 'metadata';
      const finish = () => {
        if (pending.get(id) !== entry || entry.media !== media) return false;
        release(id);
        // 保留此次尝试的标记，拖动或无关编辑不应触发同地址重试。
        pending.set(id, entry);
        drain(setNodes);
        return true;
      };
      media.onerror = finish;
      entry.timer = setTimeout(finish, 30000);
      media.onloadedmetadata = () => {
        const duration = media.duration;
        if (!finish()) return;
        if (!Number.isFinite(duration) || duration < 0.001) return;
        setNodes(items => items.map(item => item.id === id && item.type === type && item.data.asset?.url === url && !seconds(item.data.asset)
          ? { ...item, data: { ...item.data, asset: { ...item.data.asset, duration_ms: duration * 1000 } } } : item),
        { record: false, origin: 'system' });
      };
      media.src = url;
    }
  }
  return { sync, dispose() { for (const id of pending.keys()) release(id); } };
}
