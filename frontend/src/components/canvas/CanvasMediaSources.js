/** 卡片使用轻量图；原地址保留给详情、编辑、下载和生成引用。 */
const first = (...values) => values.find((value) => typeof value === 'string' && value.trim());

export function getClipCover(clip, nodes) {
  const first = clip?.segments?.find(segment => segment.type === 'image' || segment.type === 'video');
  const media = first && nodes?.find(node => node.id === first.sourceId)?.data?.asset;
  const cover = first?.type === 'image' ? getCanvasImagePreview(media) : getCanvasVideoPoster(media);
  return { first, media, cover };
}

export function getCanvasImagePreview(asset) {
  return first(asset?.thumbnailUrl, asset?.thumbnail_url, asset?.previewUrl, asset?.preview_url,
    asset?.url, asset?.originalUrl, asset?.original_url);
}

/** 历史结果按轻量资源到原图排序；去重后保留回退顺序。 */
export function getCanvasImageSources(asset) {
  return [...new Set([
    asset?.thumbnailUrl, asset?.thumbnail_url,
    asset?.previewUrl, asset?.preview_url,
    asset?.originalUrl, asset?.original_url,
    asset?.url,
    asset?.downloadUrl, asset?.download_url,
    asset?.fileUrl, asset?.file_url,
  ].filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()))];
}

export function getCanvasVideoPoster(asset) {
  return first(asset?.thumbnailUrl, asset?.thumbnail_url, asset?.posterUrl, asset?.poster_url);
}

export function getCanvasOriginalImage(asset) {
  return first(asset?.originalUrl, asset?.original_url, asset?.downloadUrl, asset?.download_url,
    asset?.fileUrl, asset?.file_url, asset?.persistentUrl, asset?.uploadedUrl, asset?.uploaded_url, asset?.url);
}
