/** 文件选择、下载与异步保护；页面只提供真实草稿及历史写入回调。 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CANVAS_FILE_LIMIT, canvasImportPosition } from './CanvasFile';
import { exportPortableCanvas, preparePortableCanvas } from './CanvasPortableFile';
import { uploadCanvasAsset } from '../../api/canvasAssets';
import { getAuthSessionGeneration } from '../../api/request';
import { showGlobalToast } from '../../stores/toastStore';
import { getCanvasFailureReason } from './CanvasFailureFeedback';
import { resolveCanvasDocumentAssets } from './CanvasAssetResolver';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { apiEnableCanvasShare, apiResolveCanvasAssetViews, canvasExportOriginal, appendImportedCanvasResult, apiCanvasNodeResults } from '../../api/canvas';
import { copyCanvasShareLink, enableAndCopyCanvasShare } from './CanvasShareLink';
import { isLiveMaterialOnlySaveFailure } from './CanvasLiveMaterialAvailability';

export function useCanvasFileActions({ nodes, setNodes, bridgeRef, name, flowInstance, canvasId }) {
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
    const generation = getAuthSessionGeneration();
    try { await action(() => scope.current === token && generation === getAuthSessionGeneration()); }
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
        const { signal } = scope.current;
        const bridge = bridgeRef.current;
        if (!bridge?.ready || !bridge.current()) throw new Error('请等待画布加载完成');
        const text = await file.text();
        if (!active()) return;
        const { nodes: restored, queues } = await preparePortableCanvas(text, bridge.getNodes(), uploadCanvasAsset, signal);
        if (!active() || !bridge.current()) return;
        const accepted = setNodes((current) => {
          const offset = canvasImportPosition(current);
          const placed = restored.map(node => node.parentId ? node : { ...node, position: {
            x: node.position.x + offset.x, y: node.position.y + offset.y,
          } });
          return [...current.map(node => node.selected ? { ...node, selected: false } : node), ...placed];
        });
        if (accepted === false) throw new Error('当前画布操作受限');
        setFocusIds(restored.filter(node => !node.parentId).map(node => node.id));
        if (!await bridgeRef.current.persist()) throw new Error('导入节点尚未保存，请等待其他任务完成后再保存');
        // 先保存节点，再登记每个节点的结果，最后一个版本为导入前选中的版本。
        await bridge.mutate(async () => {
          for (const [index, node] of restored.entries()) {
            if (!active() || !bridge.current()) return;
            if (!queues[index].length || !bridge.getNodes().some(item => item.id === node.id)) continue;
            let version = 0;
            for (const value of queues[index]) {
              signal.throwIfAborted();
              version = await appendImportedCanvasResult(canvasId, node.id, value, version, signal);
            }
            if (!node.data.asset?.liveMaterialAssetId) {
              const state = await apiCanvasNodeResults(canvasId, node.id, { signal });
              if (active() && bridge.current()) bridge.acceptTextResult(node.id, state);
            }
          }
        });
        if (!active() || !bridge.current()) return;
        const ids = new Set(restored.map(node => node.id));
        const live = bridge.getNodes().filter(node => ids.has(node.id) && node.data.asset);
        const resolved = await resolveCanvasDocumentAssets(canvasId, live, apiResolveCanvasAssetViews, {
          signal, normalizeMediaUrl: normalizeImageUrl,
        });
        if (!active() || !bridge.current()) return;
        const views = new Map(resolved.map(node => [node.id, node.data]));
        setNodes(items => items.map(node => {
          const view = views.get(node.id);
          if (!view || node.data.asset?.asset_id !== view.asset?.asset_id || node.data.outputVersion !== view.outputVersion) return node;
          return { ...node, data: { ...node.data, asset: view.asset, resultAssetViews: view.resultAssetViews } };
        }), { record: false, origin: 'system' });
        if (resolved.some(node => node.data.assetUnavailable || !node.data.asset?.url)) {
          showGlobalToast('部分素材预览不可用，请核对权限或从原画布重新导出', 'warning');
        } else showGlobalToast('画布文件已合并导入', 'success');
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
        const urls = new Map();
        const text = await exportPortableCanvas(nodes, name, {
          signal: scope.current.signal, viewport: flowInstance?.getViewport(),
          canExportAsset: async (id, signal) => {
            const original = await canvasExportOriginal(canvasId, id, signal);
            urls.set(id, original);
            return !!original;
          },
          signAsset: (id, signal) => {
            const first = urls.get(id);
            urls.delete(id);
            return first || canvasExportOriginal(canvasId, id, signal);
          },
        });
        if (!active()) return;
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name.replace(/[<>:"/\\|?*]/g, '_')}.miioo.json`;
        document.body.append(link);
        link.click();
        link.remove();
        if (urls.size) showGlobalToast(`有${urls.size}项素材无权导出原件，已保留节点位置`, 'warning');
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, '画布导出失败：');
    },
  };
  useLayoutEffect(() => { latestExport.current = () => actions.share('export-canvas'); });
  return actions;
}
