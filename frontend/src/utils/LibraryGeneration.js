// 提示词只保留在当前登录会话内，不持久化媒体地址或用户输入。
const saved = new Map();
let session;
function cache(account) {
  if (session !== account) { saved.clear(); session = account; }
  return saved;
}

export function generationDetail(row) {
  const source = row.sourceSnapshot ?? row.source_snapshot ?? {};
  const p = source.parameters ?? {};
  const audio = (row.mediaType ?? row.media_type) === 'audio';
  const fields = {
    prompt: (audio && (row.transcript || row.media?.transcript || source.text)) || row.displayPrompt || row.prompt || p.prompt,
    modelRef: source.generation?.modelRef || source.modelRef,
    modelName: source.generation?.modelName || source.modelName,
    ratio: source.generation?.ratio || p.aspect_ratio || p.aspectRatio || p.ratio,
    resolution: source.generation?.resolution || p.resolution || p.size,
    duration: p.durationSeconds, refMode: p.mode, sound: p.generateAudio,
    voiceId: source.voiceRef, speed: p.speed, pitch: p.pitch, volume: p.volume,
    createdAt: row.completedAt || row.completed_at,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null && v !== ''));
}

export function rememberLibraryGeneration(account, targets, results) {
  const byId = new Map(targets.map(row => [row.id, row]));
  for (const entry of results) {
    const item = entry.result?.result;
    const row = byId.get(entry.input.resource_id);
    if (!entry.success || !item?.libraryItemId || !item.assetId || item.assetId !== row?.assetId) continue;
    cache(account).set(item.libraryItemId, { assetId: item.assetId, detail: generationDetail(row) });
    if (saved.size > 500) saved.delete(saved.keys().next().value);
  }
}

export async function libraryGeneration(account, item, history, signal) {
  const { id, assetId, media_type: type } = item;
  if (!id || !assetId) return null;
  const hit = cache(account).get(id);
  if (hit?.assetId === assetId) return hit.detail;
  if (!history?.list) return null;
  // 当前接口没有按资产查询的能力，仅在打开详情时有限回查。
  let cursor;
  for (let page = 0; page < 3; page++) {
    const result = await history.list({ type, cursor, limit: 100, signal });
    if (signal.aborted || session !== account) return null;
    const matches = result.items.filter(row => row.assetId === assetId && row.media_type === type);
    if (matches.length) return matches.length === 1 ? generationDetail(matches[0]) : null;
    cursor = result.next_cursor;
    if (!cursor) break;
  }
  return null;
}
