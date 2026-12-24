// 正式接口按完成时间倒序返回，跨页合并后时间相同则沿用接口顺序。
export function latestEpisodeExports(rows, episodes) {
  const latest = new Map();
  const onlyEpisode = episodes.length === 1 ? episodes[0].id : null;
  for (const row of rows) {
    const episodeId = row.episodeId ?? onlyEpisode;
    const key = episodeId == null ? row : String(episodeId);
    const previous = latest.get(key);
    if (!previous || Date.parse(row.completedAt) > Date.parse(previous.completedAt)) latest.set(key, row);
  }
  return [...latest.values()];
}
