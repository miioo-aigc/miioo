import { waitForAssetOperation } from './assetOperations.js';

export const NEW_CANVAS_PROJECT_NAME = '未命名项目';

export function getImportedCanvasPath(result) {
  const completed = result?.result ?? result;
  const projectId = completed?.project_id;
  const canvasId = completed?.canvas_id;
  if (!projectId || !canvasId) {
    throw new Error('画布项目创建完成，但服务端未返回项目编号或画布编号');
  }
  return `/workspace/canvas/${encodeURIComponent(canvasId)}?project_id=${encodeURIComponent(projectId)}&centerImport=1`;
}

export async function importAssetsToNewCanvas({ api, resources, openTab, signal, isCurrent = () => true }) {
  const newTab = openTab?.();
  if (!newTab?.location) {
    throw new Error('浏览器阻止了新标签页，请允许弹出窗口后重试');
  }

  try {
    const started = await api.canvas.importProject({
      projectName: NEW_CANVAS_PROJECT_NAME,
      items: resources,
    }, { signal });
    if (!isCurrent() || signal?.aborted) throw new DOMException('页面已离开', 'AbortError');
    const completed = started?.operation_id
      ? await waitForAssetOperation(started.operation_id, api.operations.get, { signal })
      : started;
    const path = getImportedCanvasPath(completed);
    if (!isCurrent() || signal?.aborted) throw new DOMException('页面已离开', 'AbortError');
    newTab.location.replace(path);
    return { path, result: completed };
  } catch (error) {
    try {
      newTab.close?.();
    } catch {
      // 新标签页可能已经导航或被用户关闭，保留原始业务错误。
    }
    throw error;
  }
}
