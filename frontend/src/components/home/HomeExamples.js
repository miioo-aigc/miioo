import { HOME_OFFICIAL_EXAMPLES } from './HomeRecentProjects.js';

export function exampleCards(data, ownerId, storage) {
  const cards = HOME_OFFICIAL_EXAMPLES.map((placeholder, index) => {
    const slot = index === 0 ? 'canvas' : 'drama';
    const item = data[slot];
    if (item === null) return placeholder;
    if (item?.slot !== slot || !item.title || item.revision == null) throw new Error('示例信息不完整');
    const key = `home-example:${ownerId}:${slot}:${item.revision}`;
    let copyId;
    try { if (ownerId != null) copyId = storage?.getItem(key); } catch { /* 存储不可用 */ }
    return { ...placeholder, slot, name: item.title, cover: item.coverUrl, key, copyId };
  });
  return cards.sort((a, b) => Number(Boolean(b.slot)) - Number(Boolean(a.slot)));
}

export async function claimExample(slot, request, wait) {
  let result = await request(`/${slot}/claim`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (result.slot !== slot) throw new Error('示例类型不匹配');
  if (result.status === 'pending' && result.jobId) {
    const path = '/claims/' + encodeURIComponent(result.jobId);
    for (let attempt = 0; attempt < 60; attempt++) {
      await wait();
      result = await request(path);
      if (result.slot !== slot || result.status === 'failed') throw new Error('示例复制失败');
      if (result.projectId) break;
    }
  }
  if (!result.projectId) throw new Error('示例尚未就绪');
  return result.projectId;
}
