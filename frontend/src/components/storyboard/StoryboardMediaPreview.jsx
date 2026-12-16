import { memo, useState } from 'react';
import AsyncImagePreview from '../AsyncImagePreview';
import RecoverableVideoPreview from '../creation/RecoverableVideoPreview';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { storyboardMediaType } from '../../utils/storyboardMediaDedup';

function isVideoMedia(media) {
  return storyboardMediaType(media) === 'video';
}

function getPreviewUrl(media) {
  const video = isVideoMedia(media);
  return normalizeImageUrl(
    media?.media_preview_url
      || media?.mediaPreviewUrl
      || (video
        ? media?.video_thumbnail_url || media?.videoThumbnailUrl || media?.poster_url || media?.posterUrl
        : media?.preview_url || media?.previewUrl || media?.thumbnail_url || media?.thumbnailUrl)
      || '',
  );
}

function getSourceUrl(media) {
  return normalizeImageUrl(media?.url || media?.image_url || media?.imageUrl || media?.preview_video_url || media?.previewVideoUrl || '');
}

function getPreviewVideoUrl(media) {
  return normalizeImageUrl(
    media?.preview_video_url
      || media?.previewVideoUrl
      || media?.metadata?.preview_video_url
      || media?.metadata?.previewVideoUrl
      || media?.gen_params?.preview_video_url
      || media?.genParams?.previewVideoUrl
      || '',
  );
}

/** 按源隔离预览；无封面视频直接使用原生首帧，不缓存跨资源截图。 */
function StoryboardMediaPreview(props) {
  const video = isVideoMedia(props.media);
  const previewUrl = getPreviewUrl(props.media);
  const sourceUrl = getSourceUrl(props.media);
  const previewVideoUrl = getPreviewVideoUrl(props.media);
  return <StoryboardMediaPreviewSession
    key={[video, previewUrl, sourceUrl, previewVideoUrl].join('|')}
    {...props}
    video={video}
    previewUrl={previewUrl}
    sourceUrl={sourceUrl}
    previewVideoUrl={previewVideoUrl}
  />;
}

function StoryboardMediaPreviewSession({ resolveSrc, recoverOnce = false, alt = '', style, className, hovered = false, retryOnError = false, automaticRecovery = false, continuousRecovery = false, timeoutMs = null, showErrorLabel = false, video, previewUrl, sourceUrl, previewVideoUrl }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const objectFit = style?.objectFit || 'cover';
  const missingCover = video && !previewUrl;
  const fallbackVideoUrl = missingCover ? (previewVideoUrl || sourceUrl) : (coverFailed ? previewVideoUrl : '');
  const useVideoFirstFrame = video && Boolean(fallbackVideoUrl);
  return <div className={className} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', ...style }}>
    {useVideoFirstFrame
      ? <RecoverableVideoPreview key={fallbackVideoUrl} src={fallbackVideoUrl} hovered={hovered} objectFit={objectFit} timeoutMs={timeoutMs} continuousRecovery={continuousRecovery} showRetry={retryOnError} showErrorLabel={showErrorLabel} preload="auto" />
      : <AsyncImagePreview resolveSrc={resolveSrc} recoverOnce={recoverOnce} retryOnError={retryOnError} showRetry={retryOnError} showErrorLabel={showErrorLabel} automaticRecovery={automaticRecovery} continuousRecovery={continuousRecovery} timeoutMs={timeoutMs} visual plain src={previewUrl || sourceUrl} fallbackSrc={!video ? sourceUrl : undefined} alt={alt} imageStyle={{ objectFit }} onLoadError={video && previewVideoUrl ? () => setCoverFailed(true) : undefined} />}
  </div>;
}

// 悬停引发宿主重渲染时，原有媒体节点保持不动。真实来源或配置改变仍更新。
export default memo(StoryboardMediaPreview, (previous, next) => {
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(next)])];
  return keys.every(key => key === 'media'
    ? isVideoMedia(previous.media) === isVideoMedia(next.media)
      && getPreviewUrl(previous.media) === getPreviewUrl(next.media)
      && getSourceUrl(previous.media) === getSourceUrl(next.media)
      && getPreviewVideoUrl(previous.media) === getPreviewVideoUrl(next.media)
    : key === 'style' ? JSON.stringify(previous.style) === JSON.stringify(next.style)
      : previous[key] === next[key]);
});
