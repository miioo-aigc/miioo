/** 分镜版本、镜头与候选的v1契约；不使用签名URL作为身份。 */
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';

const segment = value => encodeURIComponent(value);
const episodeRoot = id => '/api/v1/drama-episodes/' + segment(id) + '/storyboard';
const shotRoot = id => '/api/v1/drama-shots/' + segment(id);
const revisions = new Map();
const revisionKey = id => getAuthSessionGeneration() + ':' + id;
function remember(shot, projectId) {
  if (!shot?.id || shot.projectId !== projectId || !Number.isSafeInteger(shot.revision) || shot.revision < 1) throw new Error('分镜身份、项目归属或修订异常');
  revisions.set(revisionKey(shot.id), shot.revision);
  return shot;
}
function snapshot(value, projectId, episodeId) {
  if (!Array.isArray(value?.shots)) throw new Error('分镜版本响应异常');
  if (value.set === null && value.shots.length === 0) return value;
  if (!value.set?.id || value.set.projectId !== projectId || value.set.episodeId !== episodeId || !Number.isSafeInteger(value.set.revision)) throw new Error('分镜版本归属或修订异常');
  const ids = new Set();
  for (const shot of value.shots) {
    remember(shot, projectId);
    if (shot.episodeId !== episodeId || shot.setId !== value.set.id || ids.has(shot.id)) throw new Error('分镜不属于当前版本或身份重复');
    ids.add(shot.id);
  }
  return value;
}
export async function readStoryboardVersion(projectId, episodeId, setId) {
  const generation = getAuthSessionGeneration();
  const value = await requestJson(episodeRoot(episodeId) + (setId ? '/versions/' + segment(setId) : ''));
  assertAuthSessionGeneration(generation);
  return snapshot(value, projectId, episodeId);
}
export async function readStoryboardVersions(projectId, episodeId) {
  const generation = getAuthSessionGeneration();
  const value = await requestJson(episodeRoot(episodeId) + '/versions');
  assertAuthSessionGeneration(generation);
  if (!Array.isArray(value?.items) || value.items.some(set => !set.id || set.projectId !== projectId || set.episodeId !== episodeId)) throw new Error('分镜版本列表归属异常');
  return value.items;
}
export async function restoreStoryboardVersion(projectId, episodeId, setId) {
  return runProjectWrite('storyboard-restore:' + episodeId, { projectId, episodeId, setId }, async (record, save) => {
    if (!record.body) {
      const current = await readStoryboardVersion(projectId, episodeId);
      if (!current.set) throw new Error('当前分集没有可恢复的分镜版本');
      record.body = { requestId: record.requestId, baseSetRevision: current.set.revision }; save();
    }
    const restored = await requestJson(episodeRoot(episodeId) + '/versions/' + segment(setId) + '/restore', { method: 'POST', body: record.body });
    if (restored?.id !== setId || restored.projectId !== projectId || restored.episodeId !== episodeId) throw new Error('版本恢复结果尚未确认，请使用原操作重试');
    return restored;
  });
}
export async function readShotCandidates(shotId) {
  const generation = getAuthSessionGeneration();
  const value = await requestJson(shotRoot(shotId) + '/candidates');
  assertAuthSessionGeneration(generation);
  if (!Number.isSafeInteger(value?.revision) || !Array.isArray(value.items) || value.items.some(item => !item.id || !item.assetId || item.shotId !== shotId || !['image', 'video'].includes(item.mediaType))) throw new Error('分镜候选身份或修订异常');
  revisions.set(revisionKey(shotId), value.revision);
  return value;
}
export async function editDramaShot(projectId, episodeId, shotId, fields) {
  return runProjectWrite('shot-edit:' + shotId, fields, async (record, save) => {
    if (!record.body) {
      const current = await readStoryboardVersion(projectId, episodeId);
      const shot = current.shots.find(item => item.id === shotId);
      if (!shot) throw new Error('分镜不属于当前分集版本');
      record.body = { ...fields, requestId: record.requestId, baseRevision: shot.revision }; save();
    }
    const updated = await requestJson(shotRoot(shotId), { method: 'PATCH', body: record.body });
    return remember(updated, projectId);
  });
}
export async function reorderDramaShots(projectId, episodeId, shotIds) {
  return runProjectWrite('shot-order:' + episodeId, { shotIds }, async (record, save) => {
    if (!record.body) {
      const current = await readStoryboardVersion(projectId, episodeId);
      if (!current.set || shotIds.length !== current.shots.length || new Set(shotIds).size !== shotIds.length || current.shots.some(shot => !shotIds.includes(shot.id))) throw new Error('排序必须包含本分集当前版本的全部镜头');
      record.body = { requestId: record.requestId, baseRevision: current.set.revision, shotIds }; save();
    }
    return snapshot(await requestJson(episodeRoot(episodeId) + '/order', { method: 'PUT', body: record.body }), projectId, episodeId);
  });
}
/** 副本受理及每个候选登记均持久记录；失败重试继续原副本，不再创建副本。 */
export async function copyDramaShotWithCandidates(projectId, episodeId, shotId) {
  return runProjectWrite('shot-copy-all:' + shotId, { projectId, episodeId, shotId }, async (record, save) => {
    if (!record.source) {
      const current = await readStoryboardVersion(projectId, episodeId);
      const source = current.shots.find(shot => shot.id === shotId);
      if (!source) throw new Error('待复制分镜不属于当前分集版本');
      const candidates = await readShotCandidates(shotId);
      if (candidates.revision !== source.revision) throw new Error('分镜已变化，请重新复制');
      if (candidates.finalImageCandidateId && candidates.finalVideoCandidateId) throw new Error('原分镜存在图片视频双定稿，请先处理冲突后复制');
      record.source = { revision: source.revision, items: candidates.items, finalImageCandidateId: candidates.finalImageCandidateId, finalVideoCandidateId: candidates.finalVideoCandidateId }; save();
    }
    if (!record.copy) {
      const copy = await requestJson(shotRoot(shotId) + '/copies', { method: 'POST', body: { requestId: record.requestId, baseRevision: record.source.revision } });
      remember(copy, projectId);
      if (copy.episodeId !== episodeId || copy.id === shotId) throw new Error('副本归属或身份异常');
      record.copy = copy; record.operation = copy.id; record.entries = {}; save();
    }
    for (const candidate of record.source.items) {
      const key = candidate.id;
      if (!record.entries[key]) { record.entries[key] = { requestId: crypto.randomUUID() }; save(); }
      const entry = record.entries[key];
      if (entry.done) continue;
      if (!entry.body) {
        const existing = await readShotCandidates(record.copy.id);
        // 专用复制接口可能已带入定稿候选，同一资产与类型的出现次数须保留。
        const sourceOrdinal = record.source.items.slice(0, record.source.items.indexOf(candidate) + 1).filter(item => item.assetId === candidate.assetId && item.mediaType === candidate.mediaType).length;
        if (existing.items.filter(item => item.assetId === candidate.assetId && item.mediaType === candidate.mediaType).length >= sourceOrdinal) { entry.done = true; save(); continue; }
        entry.body = { requestId: entry.requestId, baseRevision: existing.revision, assetId: candidate.assetId, mediaType: candidate.mediaType, source: 'library_selected' }; save();
      }
      const saved = await requestJson(shotRoot(record.copy.id) + '/candidates', { method: 'POST', body: entry.body });
      if (!saved?.id || saved.shotId !== record.copy.id || saved.assetId !== candidate.assetId || saved.mediaType !== candidate.mediaType || !Number.isSafeInteger(saved.revision)) throw new Error('副本候选登记结果尚未确认，请使用原操作重试');
      entry.done = true; save();
    }
    const verified = await readShotCandidates(record.copy.id);
    const counts = items => items.reduce((map, item) => { const key = item.mediaType + ':' + item.assetId; map.set(key, (map.get(key) || 0) + 1); return map; }, new Map());
    const actual = counts(verified.items);
    for (const field of ['finalImageCandidateId', 'finalVideoCandidateId']) {
      const original = record.source.items.find(item => item.id === record.source[field]);
      const copied = verified.items.find(item => item.id === verified[field]);
      if (original && (!copied || original.assetId !== copied.assetId || original.mediaType !== copied.mediaType)) throw new Error('副本定稿关系尚未完整，请核对原操作');
    }
    for (const [key, count] of counts(record.source.items)) if ((actual.get(key) || 0) < count) throw new Error('副本候选尚未完整，请使用原操作继续复制');
    return { ...record.copy, revision: verified.revision, candidates: verified.items };
  });
}
