/** 文件选择、下载与异步保护；页面只提供真实草稿及历史写入回调。 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CANVAS_FILE_LIMIT, canvasImportPosition, mergeCanvasFile, parseCanvasFile, serializeCanvasFile } from './CanvasFile';
import { showGlobalToast } from '../../stores/toastStore';
import { getCanvasFailureReason } from './CanvasFailureFeedback';
import { resolveCanvasDocumentAssets } from './CanvasAssetResolver';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { apiEnableCanvasShare, apiResolveCanvasAssetViews } from '../../api/canvas';
import { copyCanvasShareLink, enableAndCopyCanvasShare } from './CanvasShareLink';
import { isLiveMaterialOnlySaveFailure } from './CanvasLiveMaterialAvailability';

export function useCanvasFileActions({ nodes, setNodes, name, flowInstance, canvasId }) {
  const inputRef = useRef(null);
  const busy = useRef(false);
  const scope = useRef(null);
  const latestExport = useRef(null);
  const [focusIds, setFocusIds] = useState(null);
  useEffect(() => {
    const token = new AbortController();
    scope.current = token;
    return () => { scope.current = null; token.abort(); };
  }, [canvasId]);
  useEffect(() => {
    if (!focusIds || !flowInstance) return;
    const frame = requestAnimationFrame(() => {
      flowInstance.fitView({ nodes: focusIds.map((id) => ({ id })), padding: 0.2, maxZoom: 1, duration: 300 });
      setFocusIds(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusIds, flowInstance, nodes]);
  const run = async (action, failurePrefix = null) => {
    if (busy.current) return;
    busy.current = true;
    const token = scope.current;
    try { await action(() => scope.current === token); }
    catch (error) { if (scope.current === token) showGlobalToast(failurePrefix ? failurePrefix + getCanvasFailureReason(error) : error.message || '画布操作失败', 'error'); }
    finally { busy.current = false; }
  };
  const reportSaveError = useCallback((error) => {
    const token = scope.current;
    if (!token) return;
    const reason = isLiveMaterialOnlySaveFailure(error)
      ? '服务端暂未允许保存这些历史真人素材，请先下载画布备份；不要刷新或离开'
      : getCanvasFailureReason(error) + '。建议下载画布文件，备份最新进度，请勿刷新或离开';
    showGlobalToast('error', '画布保存失败：' + reason + '。', {
      action: { label: '下载画布', onClick: () => {
        if (scope.current === token) return latestExport.current?.();
      } },
    });
  }, []);
  const actions = {
    reportSaveError,
    inputRef,
    open: () => { if (!busy.current) inputRef.current?.click(); },
    importFile: (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      return run(async (active) => {
        if (file.size > CANVAS_FILE_LIMIT) throw new Error('画布文件不能超过100MB');
        const imported = parseCanvasFile(await file.text());
        if (!active()) return;
        if (!imported.length) throw new Error('画布文件中没有可导入的节点');
        // 粘贴会清除旧的临时地址，必须先分配新编号再恢复当前和历史素材。
        const copies = mergeCanvasFile([], imported);
        const restored = await resolveCanvasDocumentAssets(canvasId, copies, apiResolveCanvasAssetViews, {
          signal: scope.current.signal, normalizeMediaUrl: normalizeImageUrl,
        });
        if (!active()) return;
        setNodes((current) => {
          const offset = canvasImportPosition(current);
          const placed = restored.map(node => node.parentId ? node : { ...node, position: {
            x: node.position.x + offset.x, y: node.position.y + offset.y,
          } });
          return [...current.map(node => node.selected ? { ...node, selected: false } : node), ...placed];
        });
        setFocusIds(restored.filter(node => !node.parentId).map(node => node.id));
        showGlobalToast('画布文件已合并导入', 'success');
      });
    },
    share: (action) => {
      if (action === 'copy-link') return run(async (active) => {
        const copied = await enableAndCopyCanvasShare({
          canvasId, origin: window.location.origin, enable: apiEnableCanvasShare,
          copy: copyCanvasShareLink, active,
        });
        if (copied) showGlobalToast('链接已复制，展示服务端已保存的版本', 'success');
      });
      if (action !== 'export-canvas') return;
      return run(async (active) => {
        const text = await serializeCanvasFile(nodes, name);
        if (!active()) return;
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name.replace(/[<>:"/\\|?*]/g, '_')}.miioo.json`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, '画布导出失败：');
    },
  };
  useLayoutEffect(() => { latestExport.current = () => actions.share('export-canvas'); });
  return actions;
}
