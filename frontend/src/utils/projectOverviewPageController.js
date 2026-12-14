/** 不绑定端点的分类分页控制器；按项目、账号、分集实例隔离。 */
export function createOverviewPageController({ projectId, episodeId, readPage, onChange, isCurrent = () => true }) {
  const pages = {}, pending = new Map(), seen = {};
  let disposed = false;
  const current = () => !disposed && isCurrent();
  const update = (section, value) => { if (current()) { pages[section] = value; onChange({ ...pages }); } };
  async function read(section, cursor = null) {
    if (!current() || !projectId || !['storyboards', 'audio', 'exports'].includes(section) || pending.has(section)) return;
    const previous = pages[section] || {};
    if (cursor && cursor !== previous.cursor) return;
    if (section === 'storyboards' && !episodeId) {
      update(section, { items: [], cursor: null, initialized: true, loading: false, error: '' }); return;
    }
    const controller = new AbortController(); pending.set(section, controller);
    update(section, { ...previous, loading: true, error: '' });
    try {
      const result = await readPage({ projectId, section, ...(section === 'storyboards' ? { episodeId } : {}), limit: 10, cursor, signal: controller.signal });
      if (!current()) return;
      if (!Array.isArray(result?.items) || result.items.length > 10 || (result.nextCursor != null && typeof result.nextCursor !== 'string')) throw new Error('总览分页响应不符合每次最多10条的约定');
      if (result.items.some(item => !item?.id || (item.projectId && item.projectId !== projectId)
        || (section === 'storyboards' && String(item.episode_id) !== String(episodeId)))) throw new Error('总览条目归属异常');
      const next = result.nextCursor || null;
      if (next && (next === cursor || seen[section]?.has(next))) throw new Error('分页游标未推进，请重试');
      if (cursor) (seen[section] ||= new Set()).add(cursor);
      const items = new Map((cursor ? previous.items || [] : []).map(item => [item.id, item]));
      result.items.forEach(item => items.set(item.id, item));
      update(section, { items: [...items.values()], cursor: next, initialized: true, loading: false, error: '' });
    } catch (error) {
      if (current() && error.name !== 'AbortError') update(section, { ...previous, loading: false, error: error.message || '获取失败' });
    } finally { if (pending.get(section) === controller) pending.delete(section); }
  }
  return { read, dispose() { disposed = true; pending.forEach(controller => controller.abort()); pending.clear(); } };
}
