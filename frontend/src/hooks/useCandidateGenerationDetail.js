import { useEffect, useState } from 'react';
import { readCandidateGenerationDetail } from '../api/StoryboardGenerationDetail';
import { getAuthSessionGeneration } from '../api/request';

/** 切换候选或关闭即取消，迟到结果按账号及候选身份隔离。 */
export default function useCandidateGenerationDetail(projectId, shotId, candidate) {
  const [detail, setDetail] = useState(null);
  const generation = getAuthSessionGeneration();
  const assetId = candidate?.assetId || candidate?.asset_id;
  const mediaType = candidate?.mediaType || candidate?.media_type;
  const id = candidate?.id;
  const outputIndex = candidate?.outputIndex;
  const scope = [generation, projectId, shotId, id, assetId, mediaType, outputIndex].join(':');
  useEffect(() => {
    if (!projectId || !shotId || !assetId || !['image', 'video'].includes(mediaType)) return;
    const controller = new AbortController();
    const source = { id, assetId, mediaType, outputIndex };
    readCandidateGenerationDetail(projectId, shotId, source, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted && generation === getAuthSessionGeneration()) setDetail({ scope, value });
    }).catch(error => {
      if (!controller.signal.aborted) console.warn('[分镜详情] 生成历史读取失败', error);
    });
    return () => controller.abort();
  }, [projectId, shotId, assetId, mediaType, id, outputIndex, generation, scope]);
  if (detail?.scope !== scope) return candidate;
  // 异步历史只补展示元数据，不能覆盖列表最新的定稿状态或媒体授权地址。
  return { ...candidate, historyId: detail.value.historyId,
    ...(detail.value.created_at ? { created_at: detail.value.created_at } : {}),
    metadata: { ...(candidate?.metadata || {}), ...(detail.value.metadata || {}) } };
}
