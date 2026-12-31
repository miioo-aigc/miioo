import { useLayoutEffect, useRef, useState } from 'react';
import { apiGetScriptWorkspace, apiPublishScriptStructure } from '../api/subject';

export default function useScriptConfirmation(projectId, owner, onScriptPage, notify) {
  const [snapshot, setSnapshot] = useState(null);
  const current = useRef(null);
  const key = JSON.stringify([owner, projectId]);
  const state = snapshot?.key === key ? snapshot : null;

  useLayoutEffect(() => {
    if (!projectId || !owner) return;
    const scope = { key, writing: false };
    current.current = scope;
    const refresh = async () => {
      if (scope.writing) return;
      scope.controller?.abort();
      scope.controller = new AbortController();
      const { signal } = scope.controller;
      setSnapshot({ key, busy: true });
      try {
        const workspace = await apiGetScriptWorkspace(projectId, { includeHistory: false, signal });
        if (!signal.aborted) setSnapshot({ key, confirmed: workspace.stage === 'published' && !scope.editing, revision: workspace.revision });
      } catch {
        if (!signal.aborted) setSnapshot({ key, error: true });
      }
    };
    scope.refresh = refresh;
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      current.current = null;
      scope.controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [key, projectId, owner, onScriptPage]);

  async function change(confirmed, structureRevision) {
    const scope = current.current;
    if (!scope || scope.key !== key || scope.writing || !state || state.busy) return false;
    if (state.error) { scope.refresh(); return false; }
    if (typeof confirmed !== 'boolean' || state.confirmed === confirmed) return false;
    // 修改编排只解除编辑锁；只有返回对话才调用 reopen。
    if (!confirmed) {
      scope.editing = true;
      setSnapshot({ ...state, confirmed: false });
      return true;
    }
    scope.writing = true;
    setSnapshot({ ...state, busy: true });
    try {
      const workspace = await apiPublishScriptStructure(projectId, {
        expected_revision: structureRevision, impact_policy: 'archive_removed',
      });
      if (current.current !== scope) return false;
      if (workspace.stage !== 'published') throw new Error('剧本状态未更新');
      scope.editing = false;
      setSnapshot({ key, confirmed, revision: workspace.revision });
      return true;
    } catch (error) {
      if (current.current === scope) {
        notify(error?.code === 'STRUCTURE_REQUIRED' ? '当前编排已失效，请返回对话重新编排剧本' : error?.message || '剧本状态更新失败，请重试');
        scope.writing = false;
        scope.refresh();
      }
      return false;
    } finally {
      scope.writing = false;
      if (current.current !== scope && current.current?.key === key) current.current.refresh();
    }
  }
  return { confirmed: state?.confirmed ?? null, busy: !state || state.busy, error: state?.error, change };
}
