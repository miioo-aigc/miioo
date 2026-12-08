/** 概况只使用媒体自身的显式授权引用，不能把镜头 ID、media_id 当资源 ID。 */
export function projectOverviewMedia(item, section) {
  const source = section === 'storyboards' ? item?.finalized_media : item;
  if (!source) return null;
  const media = source.media || {};
  const url = media.preview_url || media.original_url || source.preview_url || source.original_url || source.url;
  const type = source.media_type || media.media_type || (media.content_type || source.content_type || '').split('/')[0] || (section === 'audio' ? 'audio' : section === 'exports' ? 'video' : '');
  if (!url || !['image', 'video', 'audio'].includes(type)) return null;
  const ref = source.resource || source;
  const resource = ref.resource_type && ref.resource_id != null
    ? { resource_type: ref.resource_type, resource_id: ref.resource_id } : null;
  return { ...source, type, url, resource, historicalExport: section === 'exports' };
}
