import { useCallback, useEffect, useRef, useState } from 'react';
import { assetManagementApi } from '../api/assetManagement';
import { subscribeAssetChanges } from '../utils/assetManagementEvents';
import { overviewCategories, overviewCategoryPage, mergeOverviewItems } from '../utils/projectOverviewPagination';

/** Independent category chains preserve loaded cards when loading or retrying another page. */
export function useProjectOverviewPages(projectId) {
  const [pages, setPages] = useState({});
  const generation = useRef(0);
  const pending = useRef(new Set());
  const cursors = useRef({});
  const read = useCallback(async (section, cursor = null) => {
    const version = generation.current;
    const key = version + ':' + section;
    if (!projectId || pending.current.has(key)) return;
    pending.current.add(key);
    setPages(old => ({ ...old, [section]: { ...old[section], loading: true, error: '' } }));
    try {
      const result = await assetManagementApi.projects.assetOverview(projectId, { category: overviewCategories[section], cursor, limit: 50 });
      if (generation.current !== version) return;
      const next = overviewCategoryPage(result, section);
      if (next.cursor && (next.cursor === cursor || cursors.current[section]?.has(next.cursor))) throw new Error('分页游标重复，请刷新后重试');
      if (cursor) (cursors.current[section] ||= new Set()).add(cursor);
      setPages(old => ({ ...old, [section]: { items: mergeOverviewItems(cursor ? old[section]?.items || [] : [], next.items), cursor: next.cursor, loading: false, error: '', initialized: true } }));
    } catch (error) {
      if (generation.current === version) setPages(old => ({ ...old, [section]: { ...old[section], loading: false, error: error.message || '获取失败' } }));
    } finally { pending.current.delete(key); }
  }, [projectId]);
  const reload = useCallback(() => {
    generation.current += 1; cursors.current = {};
    setPages({});
    for (const section of Object.keys(overviewCategories)) void read(section);
  }, [read]);
  useEffect(() => {
    reload();
    return () => { generation.current += 1; };
  }, [reload]);
  useEffect(() => subscribeAssetChanges(({ domain }) => { if (domain === 'focus') reload(); }), [reload]);
  return { pages, read };
}
