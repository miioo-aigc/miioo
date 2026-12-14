import { useCallback, useEffect, useState } from 'react';
import { apiGetProjects, apiGetProjectActivityTasks } from '../../api/project';
import { apiListCanvasProjects } from '../../api/CanvasProjects';
import { getAuthSessionGeneration } from '../../api/request';
import { invalidate } from '../../utils/cache';
import { K } from '../../utils/cacheKeys';
import { mergeProjectActivity } from './HomeRecentProjects';
/** Read all personal projects on home entry; discard late responses after leaving or switching accounts. */
export default function useHomeRecentProjects({ active, ownerId }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ ownerId: null, items: [], loading: false, error: '' });
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!active || ownerId == null) return undefined;
    let cancelled = false;
    const session = getAuthSessionGeneration();
    const current = () => !cancelled && session === getAuthSessionGeneration();
    void (async () => {
      setState({ ownerId, items: [], loading: true, error: '' });
      try {
        invalidate(K.projectsPrefix());
        const collected = new Map();
        for (let offset = 0; current(); offset += 200) {
          const page = await apiGetProjects({ limit: 200, offset });
          if (!current()) return;
          if (!Array.isArray(page)) throw new Error('项目列表格式异常');
          const size = collected.size;
          page.forEach(project => collected.set(String(project.id), project));
          if (page.length < 200) break;
          if (collected.size === size) throw new Error('项目分页未推进，请重试');
        }
        const canvases = await apiListCanvasProjects({ isCurrent: current });
        if (!current()) return;
        canvases.forEach(project => collected.set('canvas:' + project.id, project));
        const tasks = [];
        for (let offset = 0; current(); offset += 200) {
          const page = await apiGetProjectActivityTasks({ limit: 200, offset });
          if (!current()) return;
          tasks.push(...page.list);
          if (!(page.has_more ?? page.hasMore)) break;
          if (!page.list.length) throw new Error('项目编辑记录分页未推进，请重试');
        }
        if (current()) setState({ ownerId, items: mergeProjectActivity([...collected.values()], tasks), loading: false, error: '' });
      } catch (cause) {
        if (current()) setState({ ownerId, items: [], loading: false, error: cause.message || '读取最近项目失败' });
      }
    })();
    return () => { cancelled = true; };
  }, [active, ownerId, revision]);
  const owned = ownerId != null && state.ownerId === ownerId;
  return { items: owned ? state.items : [], loading: ownerId != null && (!owned || state.loading), error: owned ? state.error : '', reload };
}
