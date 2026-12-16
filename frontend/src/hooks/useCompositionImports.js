import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUploadMediaAsset } from '../api/MediaAssets';
import { prepareCompositionAsset } from '../api/CompositionAssetImport';
import { getAuthSessionGeneration } from '../api/request';
import { useCompositionEditorStore } from '../stores/compositionEditorStore';
import { createCompositionImportQueue } from '../components/compositionEditor/CompositionImportQueue';
import { normalizeCompositionImportedAsset } from '../utils/CompositionImportedAsset';
import { validateCompositionUpload } from '../utils/CompositionUploadPolicy';
import { readMediaDuration } from '../utils/ReadMediaDuration';

/** 素材箱导入：跨批次共享三个名额，切换账号或工程后停止派发与回写。 */
export default function useCompositionImports(projectId, onAssetAdded) {
  const compositionId = useCompositionEditorStore(state => state.compositionId);
  const auth = getAuthSessionGeneration();
  const scope = JSON.stringify([auth, projectId, compositionId]);
  const [view, setView] = useState(null);
  const queue = useRef(null);
  const added = useRef(onAssetAdded);
  useEffect(() => { added.current = onAssetAdded; }, [onAssetAdded]);
  useEffect(() => {
    const isCurrent = () => {
      const store = useCompositionEditorStore.getState();
      return auth === getAuthSessionGeneration() && store.projectId === projectId
        && store.compositionId === compositionId && store.loaded && Boolean(compositionId);
    };
    const controller = createCompositionImportQueue({
      isCurrent,
      processItem: async (item, signal) => {
        if (item.source === 'library') {
          const asset = await prepareCompositionAsset(item.asset, projectId, item.type, { signal });
          return normalizeCompositionImportedAsset(asset, null, item.type);
        }
        const file = await validateCompositionUpload(item.file, item.type);
        signal.throwIfAborted();
        // 一个文件失败时也及时清理解码器，不占用后续任务的处理名额。
        const task = new AbortController();
        const taskSignal = AbortSignal.any([signal, task.signal]);
        try {
          const [result, duration] = await Promise.all([
            apiUploadMediaAsset(file, { signal: taskSignal }),
            readMediaDuration(file, item.type, { signal: taskSignal }),
          ]);
          const asset = normalizeCompositionImportedAsset({ ...result, asset_type: item.type,
            file_url: result.playbackUrl || result.downloadUrl, thumbnail_url: result.thumbnailUrl,
            poster_url: result.posterUrl }, item.file, item.type);
          if (!asset.id || !asset.fileUrl) throw new Error('上传结果缺少素材信息，请重试');
          asset.duration = [asset.duration, result.durationSeconds, duration].map(Number)
            .find(value => Number.isFinite(value) && value > 0) ?? null;
          return asset;
        } finally { task.abort(); }
      },
      onChange: pending => setView(previous => ({ scope, pending, error: previous?.scope === scope ? previous.error : '' })),
      onComplete: asset => added.current?.([asset]),
      onError: (item, error) => setView(previous => ({ scope, pending: previous?.scope === scope ? previous.pending : [],
        error: [previous?.scope === scope ? previous.error : '', item.name + '：' + (error.message || '导入失败')].filter(Boolean).join('\n') })),
    });
    queue.current = { scope, controller };
    return () => { controller.stop(); if (queue.current?.controller === controller) queue.current = null; };
  }, [scope, auth, projectId, compositionId]);
  const enqueue = useCallback(items => {
    if (!items.length || queue.current?.scope !== scope) return;
    setView(previous => ({ scope, pending: previous?.scope === scope ? previous.pending : [], error: '' }));
    queue.current.controller.enqueue(items);
  }, [scope]);
  return {
    pending: view?.scope === scope ? view.pending : [],
    error: view?.scope === scope ? view.error : '',
    uploadFiles: (files, type) => enqueue(files.map(file => ({ source: 'local', file, type, name: file.name }))),
    selectAssets: (assets, type) => enqueue(assets.map(asset => ({ source: 'library', asset, type, name: asset.name || '未命名素材' }))),
  };
}
