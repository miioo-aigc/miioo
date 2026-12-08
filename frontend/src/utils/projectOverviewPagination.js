export const overviewCategories = { storyboards: 'storyboard', audio: 'audio', exports: 'export' };
/** Accept existing aggregate sections or a category page; never silently drop a supplied cursor. */
export function overviewCategoryPage(response, section) {
  const category = overviewCategories[section];
  const value = response?.[section] ?? response?.categories?.find(entry => entry.category === category)
    ?? (Array.isArray(response?.items) ? response : null);
  if (!value) throw new Error('项目总览分类数据缺失');
  const items = Array.isArray(value) ? value : value.items;
  const cursor = value.next_cursor ?? response.next_cursor ?? null;
  if (!Array.isArray(items) || (cursor !== null && typeof cursor !== 'string')) throw new Error('项目总览分页数据无效');
  return { items, cursor };
}

export function mergeOverviewItems(previous, incoming) {
  const key = item => JSON.stringify([item.episode_id ?? null, item.id]);
  return [...new Map([...previous, ...incoming].map(item => [key(item), item])).values()];
}
