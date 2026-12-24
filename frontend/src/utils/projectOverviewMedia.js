/** 概况只使用媒体自身的显式授权引用，不能把镜头 ID、media_id 当资源 ID。 */
export function projectOverviewMedia(item, section) {
  const shot = section === 'storyboards';
  const source = shot ? item.finalized_media : item;
  if (!source) return null;
  const media = source.media || {};
  const url = media.preview_url || media.original_url || source.preview_url || source.original_url || source.url;
  const type = source.media_type || media.media_type || (media.content_type || source.content_type || '').split('/')[0]
    || (section === 'audio' ? 'audio' : section === 'exports' ? 'video' : '');
  if (!url || !['image', 'video', 'audio'].includes(type)) return null;
  const ref = source.resource || source;
  const resource = ref.kind === 'business_reference' ? ref : ref.resource_type && ref.resource_id != null
    ? { resource_type: ref.resource_type, resource_id: ref.resource_id } : null;
  const generation = source.generation;
  return {
    ...source, ...media, type, url, resource, historicalExport: section === 'exports',
    name: item.name || item.versionName, prompt: type === 'audio' ? source.transcript : source.displayPrompt,
    candidateCreatedAt: shot ? source.createdAt : undefined,
    createdAt: shot ? generation?.completedAt : source.completedAt,
    ratio: generation?.ratio, resolution: generation?.resolution, duration: generation?.durationSeconds ?? (Number.isFinite(source.duration) ? source.duration : undefined),
    refMode: generation?.mode, sound: generation?.generateAudio,
  };
}
