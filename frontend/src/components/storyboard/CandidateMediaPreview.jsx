/** 候选缩略图按资产身份重新授权；不依赖列表里已缓存的短时地址。 */
import { useCallback } from 'react';
import { apiResolveMediaAssets } from '../../api/MediaAssets';
import { getAuthSessionGeneration, assertAuthSessionGeneration } from '../../api/request';
import StoryboardMediaPreview from './StoryboardMediaPreview';
import { storyboardMediaType } from '../../utils/storyboardMediaDedup';
import useCandidatePreviewSource from '../../hooks/useCandidatePreviewSource';
export default function CandidateMediaPreview({ projectId, media, ...props }) {
  const preview = useCandidatePreviewSource(projectId, media);
  const assetId = media?.assetId || media?.asset_id;
  const video = storyboardMediaType(media) === 'video';
  const resolveSrc = useCallback(async (url, { signal } = {}) => {
    if (!assetId || !projectId || media?.localEdit || url?.startsWith('blob:')) return url;
    const generation = getAuthSessionGeneration();
    const response = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [assetId] }, { signal });
    assertAuthSessionGeneration(generation);
    const asset = response.assets?.find(item => item.assetId === assetId && item.available);
    const source = video ? asset?.posterUrl || asset?.thumbnailUrl : asset?.thumbnailUrl || asset?.originalUrl;
    if (!source) throw new Error('候选预览暂不可用');
    return source;
  }, [projectId, assetId, video, media?.localEdit]);
  // 无 poster 的视频也使用新签的原件取首帧，不能绕回旧 URL。
  const current = preview.media;
  const freshMedia = { ...current, media_preview_url: video ? current?.poster_url || current?.thumbnail_url : current?.thumbnail_url || current?.url };
  return <StoryboardMediaPreview {...props} media={freshMedia} resolveSrc={resolveSrc} recoverOnce />;
}
