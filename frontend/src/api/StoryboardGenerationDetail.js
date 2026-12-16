import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { apiResolveMediaAssets } from './MediaAssets.js';
import { findCandidateHistory, historyReferenceAssets, applyCandidateHistory } from '../utils/StoryboardGenerationDetail.js';

/** 详情按需读取，每页10条；不影响候选列表加载。 */
export async function readCandidateGenerationDetail(projectId, shotId, candidate, { signal } = {}) {
  const generation = getAuthSessionGeneration();
  const items = [];
  const seen = new Set();
  let cursor;
  do {
    const query = new URLSearchParams({ mediaType: candidate.mediaType || candidate.media_type, limit: '10' });
    if (cursor) query.set('cursor', cursor);
    const page = await requestJson('/api/v1/drama-shots/' + encodeURIComponent(shotId) + '/generation-history?' + query, { signal });
    assertAuthSessionGeneration(generation);
    if (!Array.isArray(page?.items)) throw new Error('分镜生成历史响应异常');
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('分镜生成历史游标重复');
    if (cursor) seen.add(cursor);
  } while (cursor);
  const history = findCandidateHistory(candidate, items);
  if (!history) return candidate;
  const ids = [...new Set(historyReferenceAssets(history.sourceSnapshot).map(ref => ref.assetId))];
  const assets = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    try {
      const result = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: ids.slice(offset, offset + 100) }, { signal });
      assertAuthSessionGeneration(generation);
      assets.push(...(result.assets || []));
    } catch (error) {
      assertAuthSessionGeneration(generation);
      if (signal?.aborted) throw error;
      console.warn('[分镜详情] 历史参考素材授权失败', error);
    }
  }
  return applyCandidateHistory(candidate, history, assets);
}
