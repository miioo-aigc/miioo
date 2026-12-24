import { latestEpisodeExports } from './latestEpisodeExports.js';

function publicFilms({ films, episodes }, files) {
  if (!Array.isArray(films) || !Array.isArray(episodes)) return [];
  const rows = [];
  for (const film of films) {
    if (!film?.episodeId || !film.mediaId || !Number.isFinite(Date.parse(film.completedAt))) continue;
    const file = files.get(film.mediaId);
    if (file?.type !== 'video' || typeof file.url !== 'string' || !file.url.trim()) continue;
    rows.push({ id: film.episodeId, episodeId: film.episodeId, completedAt: film.completedAt,
      url: file.url, media_type: 'video', poster_url: file.posterUrl || file.thumbnailUrl || undefined });
  }
  const latest = new Map(latestEpisodeExports(rows, episodes).map(row => [row.episodeId, row]));
  return episodes.flatMap((episode, index) => {
    const row = latest.get(episode.id);
    if (!row) return [];
    const label = `第${episode.episodeNumber ?? index + 1}集`;
    const title = episode.title?.trim();
    return [{ ...row, name: title?.startsWith(label) ? title : [label, title].filter(Boolean).join(' ') }];
  });
}

// 分镜来自发布快照，成片来自同一次公开预览响应，不查询私人项目。
export function exampleOverviewPages({ data, media = [] }, episodeId) {
  const files = new Map((media || []).map(file => [String(file.id), file]));
  const page = items => ({ items, initialized: true, cursor: null });
  const shots = (data.shots || []).filter(shot => String(shot.episodeId ?? data.episodes?.[0]?.id) === String(episodeId));
  const storyboards = shots.map((shot, index) => {
    const video = files.get(String(shot.videoId));
    const file = video?.url ? video : files.get(String(shot.imageId));
    return { id: shot.id ?? index, episode_id: episodeId, name: shot.name || `分镜 ${index + 1}`,
      finalized_media: file?.url ? { url: file.url, media_type: file === video ? 'video' : 'image' } : null };
  });
  return { storyboards: page(storyboards), exports: page(publicFilms(data, files)) };
}
