/** 复用云端图片编辑保存与任务轮询，同型结果提交到源节点。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { savePendingImage } from '../../stores/LocalImageEdits';
import { useCreationStore } from '../../stores/creationStore';
import { notifyMediaEditAccepted } from '../../stores/mediaEditNotice.js';
import { accountImageEditScope } from '../../utils/CreationEditScope';
import { prepareCanvasMediaAsset } from './CanvasMediaSize';
import { appendCanvasImageEdit, beginCanvasMediaEdit, finishCanvasMediaEdit, canvasImageEditCard } from './CanvasImageEdits';
import { getCanvasOperationLocks } from './CanvasOperationGuards.js';
import { commitCanvasMediaOutput, finishCanvasPendingUpload, getCanvasPermanentAssetId, isCanvasOutputProtected } from './CanvasAssets.js';
import { uploadCanvasAsset } from '../../api/canvasAssets';
import { apiGetCanvasDocument, apiSubmitCanvasExecution, apiGetCanvasRun, apiResolveCanvasAssetViews } from '../../api/canvas';
import { canvasImageEditInput, waitForCanvasImageEdit } from './CanvasRemoteImageEdit.js';
import { getAuthSessionGeneration } from '../../api/request';
import { showGlobalToast } from '../../stores/toastStore';
import { dispatchCanvasAssetsChanged } from '../../utils/canvasAssetsEvents';

export function useCanvasImageEdits({ nodes, setNodes, canvasId, cancelPendingClicks, bridgeRef }) {
  const ownerId = useCreationStore((state) => state.ownerId);
  const [editor, setEditor] = useState(null);
  const currentCanvas = useRef(null);
  const latestNodes = useRef(nodes);
  const uploads = useRef(new WeakSet());
  useEffect(() => { latestNodes.current = nodes; }, [nodes]);
  // 页面上传器直接写入成功资产，在此补交首次上传的永久结果。
  useEffect(() => {
    const needsCommit = (node) => ['image', 'video', 'audio'].includes(node.type) && !node.data.nodeResults
      && node.data.asset?.source === 'local-upload' && node.data.asset.uploadStatus === 'ready'
      && getCanvasPermanentAssetId(node.data.asset);
    if (nodes.some(needsCommit)) setNodes((current) => {
      const locks = getCanvasOperationLocks(current);
      const eligible = (node) => needsCommit(node) && !isCanvasOutputProtected(node) && !locks.upstreamProtected.has(node.id);
      if (!current.some(eligible)) return current;
      return current.map((node) => eligible(node)
        ? commitCanvasMediaOutput({ ...node, data: { ...node.data, asset: null } }, node.data.asset, 'upload') : node);
    }, { origin: 'system' });
  }, [nodes, setNodes]);
  useEffect(() => {
    for (const node of nodes) {
      const pending = node.data.pendingCanvasUpload;
      if (!pending || pending.owner === 'page-replace' || uploads.current.has(pending)
        || pending.asset.uploadStatus !== 'uploading') continue;
      uploads.current.add(pending);
      const session = getAuthSessionGeneration();
      const finish = (uploaded, error) => {
        if (currentCanvas.current !== canvasId || session !== getAuthSessionGeneration()) return;
        setNodes((current) => finishCanvasPendingUpload(current, node.id, pending, uploaded, error), { origin: 'system' });
        if (error) showGlobalToast(error.message || '替换上传失败，原结果已保留', 'error');
      };
      void (async () => {
        try {
          const canvas = await apiGetCanvasDocument(canvasId);
          if (currentCanvas.current !== canvasId || session !== getAuthSessionGeneration()) return;
          const uploaded = await uploadCanvasAsset(pending.asset.file, node.type, { projectId: canvas.project_id, canvasId });
          finish(uploaded);
        } catch (error) { finish(null, error); }
      })();
    }
  }, [nodes, canvasId, setNodes]);
  useEffect(() => {
    currentCanvas.current = canvasId;
    return () => { currentCanvas.current = null; };
  }, [canvasId]);
  const open = useCallback((nodeId, mode) => {
    const source = nodes.find((node) => node.id === nodeId);
    if (source?.type !== 'image' || !source.data?.asset?.url || !getCanvasPermanentAssetId(source.data.asset)
      || isCanvasOutputProtected(source) || getCanvasOperationLocks(nodes).upstreamProtected.has(nodeId)) return;
    const scope = accountImageEditScope(`creation:${getCanvasPermanentAssetId(source.data.asset)}`, ownerId);
    if (!scope) {
      showGlobalToast('账号信息尚未就绪，请稍后重新打开图片编辑', 'error');
      return;
    }
    const session = getAuthSessionGeneration();
    const isCurrentAccount = () => session === getAuthSessionGeneration()
      && String(useCreationStore.getState().ownerId) === String(ownerId);
    const checkContext = () => {
      if (!isCurrentAccount()) throw new DOMException('账号会话已变化，请重新打开图片编辑', 'AbortError');
      if (currentCanvas.current !== canvasId) throw new Error('画布已切换，编辑结果未写回');
    };
    cancelPendingClicks();
    const card = canvasImageEditCard(source.data.asset);
    let submissionOperation = null;
    const beginSubmission = () => {
      checkContext();
      const operation = crypto.randomUUID();
      let started = false;
      const accepted = setNodes((current) => {
        const next = beginCanvasMediaEdit(current, source, operation);
        started = next !== current;
        return next;
      }, { origin: 'system', record: false });
      if (!started || accepted === false) throw new Error('源节点受到任务保护，请重新打开编辑');
      submissionOperation = operation;
      return () => {
        if (submissionOperation === operation) submissionOperation = null;
        if (isCurrentAccount() && currentCanvas.current === canvasId) {
          setNodes((current) => finishCanvasMediaEdit(current, nodeId, operation), { origin: 'system', record: false });
        }
      };
    };
    // 账号隔离继续沿用源资产；结果归属由当前画布节点与 canvas_id 负责。
    const onSave = Object.assign(() => {}, {
      scope,
      canvasId,
      destinationScope: `canvas:${canvasId}`,
      beginSubmission,
      pending: async (pending) => {
        checkContext();
        const live = latestNodes.current.find((node) => node.id === nodeId);
        const ownsSubmission = Boolean(submissionOperation) && live?.data.canvasEditOperation === submissionOperation;
        if (currentCanvas.current !== canvasId || !live || (!ownsSubmission && isCanvasOutputProtected(live))
          || getCanvasPermanentAssetId(live.data.asset) !== getCanvasPermanentAssetId(source.data.asset)
          || live.data.nodeResults?.currentResultId !== source.data.nodeResults?.currentResultId) {
          throw new Error('源节点已删除、结果已变化或受到任务保护，请重新打开编辑');
        }
        const operation = submissionOperation || crypto.randomUUID();
        let started = Boolean(ownsSubmission);
        if (!ownsSubmission) setNodes((current) => {
          const next = beginCanvasMediaEdit(current, source, operation);
          started = next !== current;
          return next;
        }, { origin: 'system', record: false });
        if (!started) throw new Error('源节点受到任务保护，请重新打开编辑');
        try {
          const image = await savePendingImage(scope, pending);
          checkContext();
          if (!image) return image;
          const asset = await prepareCanvasMediaAsset({ ...image, asset_type: 'image', url: image.originalUrl || image.remoteUrl });
          checkContext();
          if (currentCanvas.current === canvasId) {
            let committed = false;
            const accepted = setNodes((current) => {
              const next = appendCanvasImageEdit(current, source, asset, `canvas-edit:${nodeId}:${image.id}`, operation);
              committed = next !== current;
              return next;
            }, { origin: 'system' });
            if (!committed || accepted === false) throw new Error('编辑结果未写回：源节点已删除、结果已变化或受到任务保护');
            dispatchCanvasAssetsChanged(canvasId);
          } else {
            throw new Error('画布已切换，编辑结果未写回');
          }
          return image;
        } finally {
          if (isCurrentAccount() && currentCanvas.current === canvasId) setNodes((current) => finishCanvasMediaEdit(current, nodeId, operation), { origin: 'system', record: false });
        }
      },
    });
    if (['消除笔', '局部重绘', '智能超清', '扩图'].includes(mode)) {
      onSave.workbench = true;
      onSave.submitEdit = async ({ options }) => {
        const finish = beginSubmission();
        try {
          const bridge = bridgeRef.current;
          const operation = submissionOperation;
          const imageAssetId = getCanvasPermanentAssetId(source.data.asset);
          const check = () => {
            checkContext();
            const live = bridge.getNodes().find(item => item.id === nodeId);
            if (!live || live.data.canvasEditOperation !== operation || getCanvasPermanentAssetId(live.data.asset) !== imageAssetId
              || live.data.nodeResults?.currentResultId !== source.data.nodeResults?.currentResultId) {
              throw new Error('源节点已变化，请重新打开编辑');
            }
          };
          const input = await canvasImageEditInput(options, imageAssetId, file => uploadCanvasAsset(file, 'image', { canvasId }));
          const accepted = await bridge.enqueueSubmission(async () => {
            check();
            if (!await bridge.persist()) throw new Error('源节点尚未保存');
            check();
            return apiSubmitCanvasExecution(canvasId, { requestId: operation, nodeId, baseRevision: bridge.revision(),
              expectedOutputVersion: source.data.outputVersion ?? 0, ...input });
          });
          check();
          if (accepted.executionId || accepted.status === 'succeeded') notifyMediaEditAccepted(accepted);
          const output = await waitForCanvasImageEdit(accepted, id => apiGetCanvasRun(canvasId, id, { nodeId }), check);
          const { items } = await apiResolveCanvasAssetViews(canvasId, [output.assetId]);
          check();
          const view = items.find(item => item.asset_id === output.assetId && item.availability === 'ready');
          const url = view?.original_url || view?.preview_url;
          if (!url) throw new Error('图片已生成，预览暂不可用，请刷新画布查看');
          const asset = await prepareCanvasMediaAsset({ ...view, asset_type: 'image', url });
          check();
          await bridge.acceptMediaResult(nodeId, asset, { operation });
          checkContext();
          dispatchCanvasAssetsChanged(canvasId);
          return { ...asset, id: output.assetId, imageUrl: url, originalUrl: url, remoteUrl: url };
        } finally { finish(); }
      };
    } else if (mode === '裁剪' || mode === '翻转') {
      onSave.submitEdit = async ({ options }) => {
        const finish = beginSubmission();
        try {
          const bridge = bridgeRef.current;
          const asset = await uploadCanvasAsset(options.file, 'image', { canvasId });
          checkContext();
          await bridge.enqueueSubmission(async () => {
            checkContext();
            if (!await bridge.persist()) throw new Error('源节点尚未保存');
            checkContext();
            if (bridge.getNodes().find(item => item.id === nodeId)?.data.canvasEditOperation !== submissionOperation) {
              throw new Error('源节点已变化，请重新打开编辑');
            }
            const run = await apiSubmitCanvasExecution(canvasId, {
              requestId: submissionOperation, nodeId, baseRevision: bridge.revision(),
              expectedOutputVersion: source.data.outputVersion ?? 0, operation: 'image.transform',
              parameters: { sourceAssetId: getCanvasPermanentAssetId(source.data.asset), assetId: asset.asset_id },
            });
            checkContext();
            if (run.status !== 'succeeded' || run.outputs[0]?.assetId !== asset.asset_id) throw new Error('图片编辑结果尚未确认');
            notifyMediaEditAccepted(run);
            await bridge.acceptMediaResult(nodeId, asset, { operation: submissionOperation });
          });
          checkContext();
          dispatchCanvasAssetsChanged(canvasId);
          return asset;
        } finally { finish(); }
      };
    }
    setEditor({ canvasId, ownerId, session, mode, card, onSave });
  }, [nodes, setNodes, canvasId, cancelPendingClicks, ownerId, bridgeRef]);
  return { editor: editor?.canvasId === canvasId && editor.ownerId === ownerId
    && editor.session === getAuthSessionGeneration() ? editor : null, open, close: () => setEditor(null) };
}
