import { useLayoutEffect, useRef, useState } from 'react';
import { createCanvasAutosave } from './CanvasAutosave';
import { serializeCanvasDocument } from './CanvasDocument';
import { showGlobalToast } from '../../stores/toastStore';
import { isActiveText } from './CanvasDurableText.js';

export function useCanvasAutosave({ enabled, nodes, edges, viewport, persist, paused, acknowledgeRef, canvasId, onSaveError }) {
  const controller = useRef(null);
  const [status, setStatus] = useState('idle');
  useLayoutEffect(() => {
    const instance = createCanvasAutosave({
      onState: setStatus,
      onError: (error) => onSaveError?.(error),
    });
    controller.current = instance;
    acknowledgeRef.current = (document) => instance.acknowledge(JSON.stringify(document));
    acknowledgeRef.current.start = () => instance.start();
    acknowledgeRef.current.fail = () => instance.fail();
    const beforeUnload = (event) => {
      if (!instance.dirty()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const pageUrl = window.location.href;
    const popState = (event) => {
      if (!instance.dirty() || window.confirm('画布还有未保存的内容，离开会丢失这些修改。确定离开吗？')) return;
      event.stopImmediatePropagation();
      window.history.pushState(null, '', pageUrl);
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('popstate', popState, true);
    return () => {
      instance.dispose();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('popstate', popState, true);
    };
  }, [acknowledgeRef, canvasId, onSaveError]);
  useLayoutEffect(() => {
    if (!enabled) return;
    const instance = controller.current;
    let canSave = !paused && !nodes.some((node) => isActiveText(node) || node.data?.generating || node.data?.generationPending);
    let key;
    try { key = JSON.stringify(serializeCanvasDocument(nodes, edges, viewport)); }
    catch {
      canSave = false;
      // 无法序列化的临时素材只标记为脏，不再尝试序列化原始节点。
      key = 'unserializable';
    }
    instance.update(key, canSave, persist);
  }, [enabled, nodes, edges, viewport, paused, persist, canvasId, onSaveError]);
  const leave = async (action) => {
    if (!action) return;
    const instance = controller.current;
    if (instance?.dirty()) {
      showGlobalToast('warning', '画布尚未保存完成，正在尝试保存，请稍候');
      try { await instance.flush(); }
      catch (error) { if (controller.current === instance) onSaveError?.(error); return; }
      if (instance.dirty()) {
        showGlobalToast('warning', '画布仍有未保存内容，请等待上传或生成完成；素材缺少有效身份时请重新导入或移除');
        return;
      }
    }
    action();
  };
  return { status, acknowledge: (document) => controller.current?.acknowledge(JSON.stringify(document)), leave };
}
