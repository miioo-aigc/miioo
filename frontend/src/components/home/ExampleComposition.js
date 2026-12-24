export function exampleComposition(example, episode) {
  const media = new Map((example.media || []).map(file => [String(file.id), file]));
  const assets = new Map();
  const clips = [];
  const shots = (example.data.shots || []).filter(shot => episode?.id == null || shot.episodeId == null || String(shot.episodeId) === String(episode.id));
  shots.forEach((shot, index) => {
    const image = media.get(String(shot.imageId));
    const video = media.get(String(shot.videoId));
    const duration = Number(shot.durationSeconds) || 5;
    const add = (file, type) => {
      if (!file?.url) return null;
      const cover = file.posterUrl || file.thumbnailUrl || image?.url || null;
      const asset = { id: String(file.id), type, asset_type: type, name: `分镜 ${index + 1}`,
        duration, fileUrl: file.url, videoUrl: type === 'video' ? file.url : null,
        thumbnailUrl: cover, posterUrl: cover, url: cover, ratio: example.data.aspectRatio };
      assets.set(asset.id, asset);
      return asset;
    };
    const still = add(image, 'image');
    const clip = add(video, 'video') || still;
    if (clip) clips.push(clip);
  });
  return { album: [...assets.values()], clips };
}
