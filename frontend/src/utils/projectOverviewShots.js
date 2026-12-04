/** 一镜头一位置，只接受明确的定稿，不从候选或类型猜测。冲突保留空位。 */
export function projectOverviewShots(items) {
  const groups = new Map();
  for (const item of items) {
    const id = item.storyboard_id ?? item.shot_id ?? item.id;
    const key = `${item.episode_id}:${id}`;
    const group = groups.get(key) || { ...item, id, finalized_media: null, finalized: [] };
    const candidate = Object.hasOwn(item, 'finalized_media') ? item.finalized_media : item.is_finalized === true ? item : null;
    if (candidate) group.finalized.push(candidate);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ finalized, ...shot }) => ({ ...shot, finalized_media: finalized.length === 1 ? finalized[0] : null }));
}
