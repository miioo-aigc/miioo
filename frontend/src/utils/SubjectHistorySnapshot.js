// 仅保存展示参数，不保存提示词、引用或签名地址。刷新后按已确认的用户和资产编号恢复。
const snapshots = new Map();
let session;
let owner;
function load(account, userId) {
  if (account === session && owner === userId) return;
  session = account;
  owner = userId;
  snapshots.clear();
  if (!owner) return;
  try {
    const rows = JSON.parse(globalThis.localStorage.getItem('subject-display:v1:' + owner) || '[]');
    for (const [id, data] of rows.slice(-500)) {
      if (id && data && Object.values(data).every(value => typeof value === 'string')) snapshots.set(id, data);
    }
  } catch { /* 浏览器禁用存储时只用内存。 */ }
}

let pending = false;
export function rememberSubjectSnapshot(candidate, account, userId) {
  const { assetId, generation } = candidate;
  if (!assetId || !generation) return;
  load(account, userId);
  const data = {};
  for (const key of ['modelName', 'modelRef', 'ratio', 'resolution', 'completedAt']) {
    if (typeof generation[key] === 'string' && generation[key]) data[key] = generation[key];
  }
  if (!Object.keys(data).length || JSON.stringify(snapshots.get(assetId)) === JSON.stringify(data)) return;
  snapshots.set(assetId, data);
  if (snapshots.size > 500) snapshots.delete(snapshots.keys().next().value);
  if (!owner || pending) return;
  pending = true;
  queueMicrotask(() => {
    pending = false;
    if (!owner) return;
    try { globalThis.localStorage.setItem('subject-display:v1:' + owner, JSON.stringify([...snapshots])); }
    catch { /* 存储空间不足不影响查看详情。 */ }
  });
}

export function historyImageSnapshot(item, account, userId) {
  load(account, userId);
  const source = item.sourceSnapshot ?? item.source_snapshot ?? {};
  const saved = item.generation ?? source.generation;
  const cached = snapshots.get(item.assetId || item.asset_id);
  const parameters = source.parameters || {};
  const modelName = saved?.modelName || source.modelName || item.modelName || cached?.modelName;
  const modelRef = saved?.modelRef || source.modelRef || item.modelRef || cached?.modelRef;
  const ratio = saved?.ratio || source.ratio || parameters.aspect_ratio || parameters.aspectRatio || parameters.ratio || cached?.ratio;
  const resolution = saved?.resolution || source.resolution || parameters.resolution || parameters.size || cached?.resolution;
  if (!saved && !modelName && !modelRef && !ratio && !resolution) return {};
  return { mediaType: 'image', modelName, modelRef, ratio: ratio || item.ratio || '',
    resolution: resolution || item.resolution || '', createdAt: saved?.completedAt || source.completedAt || item.completedAt || item.completed_at || cached?.completedAt || item.created_at };
}
