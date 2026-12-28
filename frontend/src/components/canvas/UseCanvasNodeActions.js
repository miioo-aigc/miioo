import { arrangeCanvasNodes } from './CanvasArrangement';
/** 菜单与快捷键共用动作入口；弹窗状态隔离画布快捷键。 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionGeneration } from '../../api/request';
import { createCanvasNodeClipboard } from './CanvasNodeClipboard';
import { canvasExportOriginal } from '../../api/canvas';
import { uploadCanvasAsset } from '../../api/canvasAssets';
import { prepareAudioPaste } from './CanvasAudioPaste.js';
import { groupCanvasNodes, setCanvasSelection, ungroupCanvasNodes } from './CanvasGroups';
import { copyCanvasNodes, pasteCanvasNodes, duplicateCanvasNodes, deleteCanvasNodes, hasCanvasDeletionTasks, moveCanvasNodesOut, setCanvasGroupsStacked } from './CanvasNodeActions';
import { getCanvasGroupFocus } from './CanvasGroupFocus';
import { canMoveCanvasNodesInto, canvasTransferRoots, moveCanvasNodesInto, canvasTransferBox } from './CanvasGroupTransfer';
import { showGlobalToast } from '../../stores/toastStore';
import { canvasDescendantIds } from './CanvasNodeActions';
import { downloadCanvasText } from './CanvasTextDownload';
import { downloadUrlWithFeedback } from '../../utils/downloadFeedback';

const nodeClipboard = createCanvasNodeClipboard();

export function getCanvasDownloadTargets(nodes, selectedIds) {
  const ids = canvasDescendantIds(nodes, selectedIds);
  return nodes.filter((node) => ids.has(node.id) && node.type !== 'canvasGroup' && node.type !== 'text' && node.data?.asset?.url)
    .map((node) => {
      const asset = node.data.asset;
      const url = asset.originalUrl || asset.original_url || asset.download_url || asset.downloadUrl || asset.url;
      return url ? { url, filename: asset.name || `${node.data.label || '素材'}.${node.type === 'image' ? 'png' : node.type === 'video' ? 'mp4' : 'mp3'}` } : null;
    }).filter(Boolean);
}

export function useCanvasNodeActions({ nodes, setNodes, undo, redo, getUndoToken, enabled, cancelPendingClicks, flowInstance, containerRef, dialog, setDialog, beforeDelete, projectId, canvasId }) {
  const pasteScope = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    pasteScope.current = controller.signal;
    return () => controller.abort();
  }, [canvasId, projectId, enabled]);
  const [menu, setMenu] = useState(null);
  const clipboard = useSyncExternalStore(nodeClipboard.subscribe, () => nodeClipboard.read(projectId, getAuthSessionGeneration()));
  const pasteCount = useRef(0);
  const [focusGroupId, setFocusGroupId] = useState(null);
  const [focusMovedIds, setFocusMovedIds] = useState(null);
  useEffect(() => {
    if (!focusMovedIds || !flowInstance) return;
    const frame = requestAnimationFrame(() => {
      const boxes = nodes.filter((node) => focusMovedIds.includes(node.id)).map((node) => canvasTransferBox(nodes, node));
      const rect = containerRef.current?.getBoundingClientRect();
      if (boxes.length && rect) {
        const x = Math.min(...boxes.map((box) => box.x));
        const y = Math.min(...boxes.map((box) => box.y));
        const width = Math.max(...boxes.map((box) => box.x + box.width)) - x;
        const height = Math.max(...boxes.map((box) => box.y + box.height)) - y;
        const zoom = Math.min(1, Math.max(1, rect.width - 96) / width, Math.max(1, rect.height - 160) / height);
        flowInstance.setCenter(x + width / 2, y + height / 2, { zoom, duration: 300 });
      }
      setFocusMovedIds(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusMovedIds, flowInstance, nodes, containerRef]);
  useEffect(() => {
    if (!focusGroupId || !flowInstance) return;
    const frame = requestAnimationFrame(() => {
      const group = nodes.find((node) => node.id === focusGroupId);
      const rect = containerRef.current?.getBoundingClientRect();
      if (group && !group.data.stacked && rect) {
        const focus = getCanvasGroupFocus(nodes, group, rect, flowInstance.getZoom());
        flowInstance.setCenter(focus.x, focus.y, { zoom: focus.zoom, duration: 300 });
      }
      setFocusGroupId(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusGroupId, flowInstance, nodes, containerRef]);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeDialog = useCallback(() => setDialog(null), [setDialog]);
  const deleteNodes = useCallback(async (ids, hasTasks = false, clear = false) => {
    try { await beforeDelete?.(ids); }
    catch (error) { showGlobalToast(error.message || '取消任务失败，节点已保留', 'error'); return; }
    const accepted = setNodes((current) => deleteCanvasNodes(current, ids));
    if (accepted === false) {
      showGlobalToast('操作可能导致下游丢失参考素材，请稍后再试', 'warning');
      return;
    }
    const token = getUndoToken();
    const label = clear ? '画布已清空' : '删除成功';
    showGlobalToast('success', hasTasks ? `${label}，撤销仅恢复节点，不保证找回生成结果。` : `${label}，可以撤销 ⌘+Z 找回`, {
      duration: 3500,
      mutedText: hasTasks ? undefined : '⌘+Z',
      action: { label: '撤销', inline: true, onClick: () => {
        if (!token || token !== getUndoToken()) return;
        cancelPendingClicks();
        undo();
      } },
    });
  }, [setNodes, getUndoToken, cancelPendingClicks, undo, beforeDelete]);

  const execute = useCallback((action, targetId) => {
    if (!enabled || dialog) return;
    cancelPendingClicks();
    if (action === 'undo' || action === 'redo') {
      if (action === 'undo') undo();
      else redo();
      setMenu(null);
      return;
    }
    const selected = nodes.filter((node) => node.selected);
    const ids = selected.map((node) => node.id);
    if (action === 'moveInto' && canMoveCanvasNodesInto(nodes, ids, targetId)) {
      const target = nodes.find((node) => node.id === targetId);
      const moved = canvasTransferRoots(nodes, ids).filter((node) => node.parentId !== targetId);
      const accepted = setNodes((current) => moveCanvasNodesInto(current, ids, targetId));
      if (accepted === false) showGlobalToast('操作可能导致下游丢失参考素材，请稍后再试', 'warning');
      else {
        setFocusMovedIds(moved.map((node) => node.id));
        const label = moved.length === 1 ? moved[0].data.label : `${moved[0].data.label}等${moved.length}项`;
        showGlobalToast(`${label}已经移入${target.data.label}`, 'success');
      }
    }
    if (action === 'arrange') {
      const accepted = setNodes((current) => arrangeCanvasNodes(current, targetId));
      if (accepted === false) showGlobalToast('当前节点暂不可移动，请稍后再试', 'warning');
    }
    if (action === 'copy') { nodeClipboard.write(projectId, getAuthSessionGeneration(), copyCanvasNodes(nodes), canvasId); pasteCount.current = 0; }
    if (action === 'download') {
      const downloadIds = canvasDescendantIds(nodes, ids);
      const texts = nodes.filter((node) => downloadIds.has(node.id) && node.type === 'text' && node.data?.content?.trim());
      texts.forEach((node) => downloadCanvasText(node.data));
      const targets = getCanvasDownloadTargets(nodes, ids);
      targets.forEach(({ url, filename }) => { void downloadUrlWithFeedback(url, filename); });
      if (!targets.length && !texts.length) showGlobalToast('所选节点没有可下载的素材', 'error');
    }
    if (action === 'duplicate') setNodes(duplicateCanvasNodes);
    if (action === 'paste') {
      const contents = nodeClipboard.read(projectId, getAuthSessionGeneration());
      const roots = contents.filter((node) => !node.parentId);
      if (roots.length) {
        const offset = 32 * ++pasteCount.current;
        const rect = containerRef.current?.getBoundingClientRect();
        const point = menu ? { x: menu.x, y: menu.y } : rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
        const position = action === 'paste' && point && flowInstance
          ? (menu?.flowPosition || flowInstance.screenToFlowPosition(point))
          : { x: Math.min(...roots.map((node) => node.position.x)) + offset, y: Math.min(...roots.map((node) => node.position.y)) + offset };
        const pastePosition = action === 'paste' && !menu
          ? { x: position.x + offset, y: position.y + offset } : position;
        const signal = pasteScope.current;
        const session = getAuthSessionGeneration();
        const active = () => !signal.aborted && session === getAuthSessionGeneration();
        const paste = (ready) => {
          if (active()) setNodes((current) => pasteCanvasNodes(current, ready, pastePosition));
        };
        const transfer = prepareAudioPaste(contents, {
          sourceId: nodeClipboard.sourceCanvas(contents), projectId, canvasId, signal, active,
          original: canvasExportOriginal, upload: uploadCanvasAsset,
        });
        if (!transfer) paste(contents);
        else transfer.then(paste).catch(() => {
          if (active()) showGlobalToast('音频复制失败，本次未粘贴，请重试', 'error');
        });
      }
    }
    if (action === 'group') setNodes((current) => groupCanvasNodes(current, `canvas-group-${crypto.randomUUID()}`));
    if (action === 'ungroup') setNodes(ungroupCanvasNodes);
    if (action === 'stack' || action === 'unstack') {
      const center = action === 'stack' && menu?.id ? menu.flowPosition : undefined;
      setNodes((current) => setCanvasGroupsStacked(current, ids, action === 'stack', center));
    }
    if (action === 'unstack') setFocusGroupId(selected.find((node) => node.type === 'canvasGroup')?.id || null);
    if (action === 'moveOut') {
      const messages = selected.flatMap((node) => {
        const parent = nodes.find((group) => group.id === node.parentId);
        return parent ? [`${node.data.label}已经移出${parent.data.label}`] : [];
      });
      const accepted = setNodes((current) => moveCanvasNodesOut(current, ids));
      if (accepted === false) showGlobalToast('操作可能导致下游丢失参考素材，请稍后再试', 'warning');
      else if (messages.length) showGlobalToast(messages.join('；'), 'success');
    }
    if (action === 'clear' && nodes.length) {
      const allIds = nodes.map((node) => node.id);
      if (hasCanvasDeletionTasks(nodes, allIds)) setDialog({ type: 'clear' });
      else deleteNodes(allIds, false, true);
    }
    if (action === 'delete' && ids.length) {
      if (hasCanvasDeletionTasks(nodes, ids)) setDialog({ type: 'delete', ids });
      else deleteNodes(ids);
    }
    setMenu(null);
  }, [enabled, dialog, undo, redo, cancelPendingClicks, nodes, projectId, canvasId, containerRef, menu, flowInstance, setNodes, setDialog, deleteNodes]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!enabled || event.defaultPrevented || event.isComposing || event.repeat) return;
      if (dialog) {
        if (event.key === 'Escape') { event.preventDefault(); setDialog(null); }
        return;
      }
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (event.key === 'Escape') { closeMenu(); cancelPendingClicks(); setNodes((current) => setCanvasSelection(current, []), { record: false }); return; }
      let action;
      if (event.metaKey || event.ctrlKey) {
        if (key === 'g') action = event.altKey ? (event.shiftKey ? 'unstack' : 'stack') : (event.shiftKey ? 'ungroup' : 'group');
        else if (!event.altKey && !event.shiftKey) action = { c: 'copy', d: 'duplicate', v: 'paste' }[key];
        // macOS 的 Option+G 会改变 event.key，使用物理键码识别。
        if (event.altKey && event.code === 'KeyG') action = event.shiftKey ? 'unstack' : 'stack';
      } else if (!event.altKey && ['Backspace', 'Delete'].includes(event.key)) action = 'delete';
      if (!action) return;
      event.preventDefault();
      execute(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, dialog, execute, setDialog, closeMenu, cancelPendingClicks, setNodes]);

  return {
    menu, dialog, clipboard, execute, closeMenu, closeDialog,
    onGroupDoubleClick: (event, node) => {
      if (!enabled || dialog || event.target.closest('button, input, textarea, [contenteditable="true"], .react-flow__handle')) return;
      if (!node.data.stacked && !event.target.classList.contains('canvas-group')) return;
      event.stopPropagation();
      cancelPendingClicks();
      setMenu(null);
      const center = !node.data.stacked && flowInstance
        ? flowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false }) : undefined;
      setNodes((current) => setCanvasSelection(setCanvasGroupsStacked(current, [node.id], !node.data.stacked, center), [node.id]));
      if (node.data.stacked) setFocusGroupId(node.id);
    },
    setName: (value) => setDialog((current) => ({ ...current, value })),
    onMore: (nodeId, rect) => {
      if (!enabled || dialog) return;
      if (menu?.id === nodeId) { closeMenu(); return; }
      cancelPendingClicks();
      setNodes((current) => setCanvasSelection(current, [nodeId], true), { record: false });
      setMenu({ id: nodeId, x: rect.right - 200, y: rect.bottom + 8 });
    },
    onPaneContextMenu: (event) => {
      event.preventDefault();
      if (!enabled || dialog || !flowInstance) return;
      cancelPendingClicks();
      const point = { x: event.clientX, y: event.clientY };
      setMenu({ kind: 'pane', ...point, flowPosition: flowInstance.screenToFlowPosition(point, { snapToGrid: false }) });
    },
    onContextMenu: (event, node) => {
      if (!enabled || dialog || event.target.closest?.('input, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      cancelPendingClicks();
      if (!node.selected) setNodes((current) => setCanvasSelection(current, [node.id]), { record: false });
      const point = { x: event.clientX, y: event.clientY };
      setMenu({ id: node.id, ...point, flowPosition: flowInstance?.screenToFlowPosition(point, { snapToGrid: false }) });
    },
    confirm: () => {
      if (!dialog) return;
      if (dialog.type === 'clear') {
        const ids = nodes.map((node) => node.id);
        if (ids.length) deleteNodes(ids, hasCanvasDeletionTasks(nodes, ids), true);
      } else if (dialog.type === 'delete') deleteNodes(dialog.ids, hasCanvasDeletionTasks(nodes, dialog.ids));
      else if (dialog.value.trim()) setNodes((current) => current.map((node) => dialog.ids.includes(node.id)
        ? { ...node, data: { ...node.data, label: dialog.value.trim() } } : node));
      setDialog(null);
    },
  };
}
