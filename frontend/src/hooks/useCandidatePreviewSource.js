import { useCallback, useEffect, useRef, useState } from 'react';
import { apiResolveMediaAssets } from '../api/MediaAssets';
import { getAuthSessionGeneration, assertAuthSessionGeneration } from '../api/request';

/** 原图/视频详情独立重签，不沿用列表缓存的短期 URL；失败最多自动恢复两次。 */
export default function useCandidatePreviewSource(projectId, candidate) {
  const assetId = candidate?.assetId || candidate?.asset_id;
  const local = candidate?.localEdit || candidate?.url?.startsWith('blob:') || candidate?.url?.startsWith('data:');
  const generation = getAuthSessionGeneration();
  const scope = [generation, projectId, candidate?.id, assetId, local].join(':');
  const [resolved, setResolved] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retries = useRef({ scope, count: 0 });
  const retry = useCallback(() => {
    if (retries.current.scope !== scope) retries.current = { scope, count: 0 };
    if (retries.current.count >= 2) return;
    retries.current.count++;
    setAttempt(value => value + 1);
  }, [scope]);
  useEffect(() => {
    if (!assetId || !projectId || local) return;
    const controller = new AbortController();
    apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [assetId] }, { signal: controller.signal }).then(response => {
      assertAuthSessionGeneration(generation);
      const asset = response.assets?.find(item => item.assetId === assetId && item.available);
      if (!asset?.originalUrl) throw new Error('候选原件暂不可用');
      if (!controller.signal.aborted) setResolved({ scope, asset, attempt });
    }).catch(error => {
      if (!controller.signal.aborted && generation === getAuthSessionGeneration()) {
        console.warn('[分镜详情] 原件授权失败', error);
        retry();
      }
    });
    return () => controller.abort();
  }, [scope, assetId, projectId, local, generation, attempt, retry]);
  const asset = resolved?.scope === scope ? resolved.asset : null;
  const media = asset ? { ...candidate, url: asset.originalUrl, large_url: asset.originalUrl,
    preview_url: asset.originalUrl, thumbnail_url: asset.thumbnailUrl, poster_url: asset.posterUrl,
    preview_video_url: asset.previewVideoUrl } : assetId && projectId && !local ? { ...candidate,
      url: '', large_url: '', preview_url: '', thumbnail_url: '', poster_url: '',
      preview_video_url: '', previewVideoUrl: '', posterUrl: '', thumbnailUrl: '' } : candidate;
  return { media, retry, version: resolved?.scope === scope ? resolved.attempt : 0 };
}
