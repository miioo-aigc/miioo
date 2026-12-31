import { useCallback, useEffect, useRef, useState } from 'react';
import { apiPurgeCanvasProject, apiRenameCanvasProject, apiCreateCanvasProject, apiGetCanvasProjectEntry, apiListCanvasProjects } from '../../api/CanvasProjects';
import { getAuthSessionGeneration, getToken } from '../../api/request';
import { normalizeProjectList } from '../../utils/projectAdapter';
import { showGlobalToast } from '../../stores/toastStore';
import { apiCopyCanvasProject } from '../../api/canvas';

// 只编排正式项目入口；路由和登录弹窗仍由页面管理。
export function useCanvasProjects({ active, context, isLoggedIn, onLogin, onOpen }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const scope = useRef(null);
  const lock = useRef(false);
  const version = useRef(0);
  const reload = useCallback(async () => {
    const owner = scope.current;
    const request = ++version.current;
    const isCurrent = () => owner && owner === scope.current && request === version.current
      && owner.session === getAuthSessionGeneration();
    if (!isCurrent() || !getToken()) return;
    setLoading(true);
    setError('');
    try {
      const projects = await apiListCanvasProjects({ isCurrent });
      if (isCurrent()) {
        const list = normalizeProjectList(projects);
        setItems(list);
        return list;
      }
    } catch (cause) {
      if (isCurrent()) setError(cause.message || '获取画布项目失败');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const owner = { session: getAuthSessionGeneration() };
    scope.current = owner;
    Promise.resolve().then(() => {
      if (scope.current !== owner) return;
      if (active && isLoggedIn) { setItems([]); reload(); }
      else { setItems([]); setError(''); setLoading(false); }
    });
    return () => { scope.current = null; };
  }, [active, context, isLoggedIn, reload]);

  const run = async (action) => {
    if (!isLoggedIn || !getToken()) { onLogin(); return; }
    if (lock.current) return;
    const owner = scope.current;
    const isCurrent = () => owner && owner === scope.current && owner.session === getAuthSessionGeneration();
    lock.current = true;
    try {
      const canvasId = await action(isCurrent);
      if (canvasId && isCurrent()) onOpen(canvasId);
    } catch (cause) {
      if (isCurrent()) showGlobalToast('error', cause.message || '画布项目操作失败');
    } finally { lock.current = false; }
  };
  const create = () => run(async () => {
    try { return (await apiCreateCanvasProject()).first_canvas_id; }
    catch (cause) {
      if (!cause.status) throw new Error((cause.message || '创建结果未确认') + '；请刷新项目列表核对后再操作', { cause });
      throw cause;
    }
  });
  const open = (project) => run((isCurrent) => apiGetCanvasProjectEntry(project.id, { isCurrent }));
  const rename = async (projectId, name) => {
    const owner = scope.current;
    const isCurrent = () => owner && owner === scope.current && owner.session === getAuthSessionGeneration();
    if (!isLoggedIn || !getToken() || !isCurrent()) throw new Error('请重新登录后修改项目名称');
    const updated = await apiRenameCanvasProject(projectId, { name });
    if (!isCurrent()) return;
    if (String(updated?.id) !== String(projectId) || typeof updated?.name !== 'string') throw new Error('保存结果未确认，请刷新核对');
    version.current++;
    setLoading(false);
    setItems(previous => previous.map(project => project.id === projectId ? { ...project, name: updated.name } : project));
  };
  const copy = (project) => run(async (isCurrent) => {
    const { projectId } = await apiCopyCanvasProject(project.id);
    if (!isCurrent()) return null;
    const list = await reload();
    if (!isCurrent()) return null;
    if (list?.some(item => item.id === projectId)) showGlobalToast('success', '项目复制成功');
    else showGlobalToast('warning', '项目已复制，列表暂未显示副本，请刷新核对');
    return null;
  });
  const remove = async (projectId, { requestId } = {}) => {
    const owner = scope.current;
    if (!owner || !getToken() || owner.session !== getAuthSessionGeneration()) throw new Error('登录状态已变化');
    await apiPurgeCanvasProject(projectId, { requestId });
    if (owner !== scope.current || owner.session !== getAuthSessionGeneration()) return;
    version.current++;
    setLoading(false);
    setItems((previous) => previous.filter((project) => project.id !== projectId));
    showGlobalToast('success', '项目已永久删除');
    await reload();
  };
  return { items, loading, error, reload, create, open, rename, copy, remove };
}
