import { create } from 'zustand';
import { waitForAssetTask, apiGetAssetTask } from '../api/tasks';
import { apiDownloadAsset } from '../api/assets';
import { downloadBlob } from '../utils/downloadBlob';
import { getErrorMessage } from '../api/error';
import { downloadResolvedAsset } from '../api/assetDownload';

export function exportProgress(task) {
  const value = task?.progress ?? task?.progress_percent;
  return value == null || value === '' || !Number.isFinite(Number(value))
    ? null : Math.max(0, Math.min(100, Number(value)));
}

export const useCompositionExportStore = create((set, get) => ({
  tasks: [],
  dismiss: (taskId) => set((state) => ({ tasks: state.tasks.filter((task) => task.taskId !== taskId || task.status === 'exporting') })),
  download: async (taskId) => {
    const record = get().tasks.find((task) => task.taskId === taskId);
    if (!record || record.downloading) return;
    const patch = (value) => set((state) => ({ tasks: state.tasks.map((task) => task.taskId === taskId ? { ...task, ...value } : task) }));
    patch({ downloading: true, downloadError: null });
    try {
      let blob;
      if (record.outputUrl) {
        await downloadResolvedAsset(async () => {
          const task = await apiGetAssetTask(record.taskId);
          const result = task.results?.find((item) => item.success !== false && (item.download_url || item.url));
          const url = result?.download_url || result?.url || task.download_url || task.output_url || task.outputUrl;
          if (!url) throw new Error('临时成片不可用，请重新导出');
          return { download_url: url };
        }, { filename: `${record.name || '未命名成片'}.mp4` });
        patch({ downloading: false, downloadStarted: true });
        return;
      } else if (record.assetId) {
        // 兼容旧任务响应；临时下载接口与不入库规则需后端同步落实。
        blob = await apiDownloadAsset(record.assetId);
      } else throw new Error('暂无可用下载文件');
      downloadBlob(blob, `${record.name || '未命名成片'}.mp4`);
      patch({ downloading: false, downloadStarted: true });
    } catch (error) {
      patch({ downloading: false, downloadError: getErrorMessage(error, '下载启动失败，请重试下载') });
    }
  },
  watch: async (record, onUpdate) => {
    if (get().tasks.some((task) => task.taskId === record.taskId)) return;
    const initial = { ...record, status: 'exporting', progress: null };
    set((state) => ({ tasks: [...state.tasks, initial] }));
    const update = (patch) => {
      set((state) => ({ tasks: state.tasks.map((task) => task.taskId === record.taskId ? { ...task, ...patch } : task) }));
      onUpdate?.(get().tasks.find((task) => task.taskId === record.taskId));
    };
    update({});
    try {
      const task = await waitForAssetTask(record.taskId, {
        source: 'composition-export', metadata: { projectId: record.projectId, compositionId: record.compositionId },
        onUpdate: (value) => update({ progress: exportProgress(value) }),
      });
      if (String(task.status).toLowerCase() === 'partial') throw new Error('成片导出未全部完成，请检查任务后重试');
      const result = task.results?.find((item) => item.success !== false && (item.download_url || item.asset_id || item.url)) || {};
      const outputUrl = result.download_url || result.url || task.download_url || task.output_url || task.outputUrl;
      const assetId = result.asset_id || result.assetId || task.asset_id;
      if (!assetId && !outputUrl) throw new Error('导出任务已结束，但未返回成片文件，请检查任务');
      update({ status: 'completed', progress: 100, assetId, outputUrl });
      // 任务级启动下载，关闭导出弹窗不影响完成后的下载。
      await get().download(record.taskId);
      onUpdate?.(get().tasks.find((item) => item.taskId === record.taskId));
    } catch (error) {
      update({ status: 'failed', error: getErrorMessage(error, '导出状态读取失败，请检查任务') });
    }
  },
}));
