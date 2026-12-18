import { useEffect, useRef } from 'react';
import { apiReadCanvasProject, apiWriteCanvasCover } from '../../api/CanvasProjects';
import { getAuthSessionGeneration } from '../../api/request';
import { canvasCoverChange } from './CanvasCover';

export function useCanvasCover(project, canvas, canvasId, nodes, revision) {
  const pendingSave = useRef(null);
  const id = project?.id;
  const enabled = Number.isSafeInteger(project?.coverVersion) && project.coverVersion >= 0 && canvas?.id === canvasId && canvas?.project_id === id;
  const media = enabled ? JSON.stringify(nodes.filter(n => n.type === 'image' || n.type === 'video').map(n => [
    n.id, n.data.nodeResults?.currentResultId, n.data.outputVersion, n.data.assetId,
    n.data.content?.assetId, Boolean(n.data.pendingCanvasUpload), Boolean(n.data.generating),
  ]).sort(([a], [b]) => String(a).localeCompare(String(b)))) : '';
  useEffect(() => { pendingSave.current = media; }, [media]);
  useEffect(() => {
    if (!enabled || !id) return;
    if (pendingSave.current === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const session = getAuthSessionGeneration();
    const current = () => !signal.aborted && session === getAuthSessionGeneration();
    let timer;
    async function sync(attempt) {
      if (!current()) return;
      let retry;
      try {
        const snapshot = await apiReadCanvasProject(id, { signal });
        if (!current() || snapshot.archivedAt) return;
        const change = canvasCoverChange(snapshot);
        if (change) await apiWriteCanvasCover(id, change, signal);
        if (current() && !snapshot.coverPending && revision !== undefined && attempt > 0) pendingSave.current = null;
        retry = snapshot.coverPending === true;
      } catch (error) {
        // 封面失败不阻塞画布保存；冲突必须重新读取项目级快照。
        retry = !error.status || error.status === 409 || error.status >= 500;
      }
      if (retry && current() && attempt < 4) timer = setTimeout(() => sync(attempt + 1), 1500 * 2 ** attempt);
    }
    timer = setTimeout(() => sync(0), 600);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [enabled, id, canvasId, media, revision]);
}
