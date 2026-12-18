/** 第15批：渲染任务与下载独立于弹窗；账号隔离持久保存原任务身份。 */
import { create } from 'zustand';
import { readCompositionRender, resolveCompositionRenderDownload, validateCompositionRender } from '../api/CompositionRenderV1';
import { getAuthSessionUserId, getAuthSessionGeneration } from '../api/request';
import { downloadResolvedAsset } from '../api/assetDownload';
import { getErrorMessage } from '../api/error';
import { startDownloadFeedback } from '../utils/downloadFeedback';

// 新领域渲染不公开百分比；已有UI保留不确定进度，不能伪造进度。
export function exportProgress(task) {
  const value = task?.progress ?? task?.progress_percent;
  return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Math.max(0, Math.min(100, Number(value)));
}
const observers = new Map();
const storageKey = owner => 'mio:composition-renders:' + encodeURIComponent(owner);
const isCurrent = (owner, generation) => owner === getAuthSessionUserId() && generation === getAuthSessionGeneration();
const delay = () => new Promise(resolve => setTimeout(resolve, 2000));
function persist(owner, tasks) {
  if (!owner) return;
  // 仅存身份和结果状态，不保存短期媒体URL。
  const records = tasks.filter(task => task.ownerId === owner).map(({ taskId, projectId, compositionId, episodeId, name, status, assetId, error, terminal, downloadStarted }) =>
    ({ taskId, projectId, compositionId, episodeId, name, status, assetId, error, terminal, downloadStarted, ownerId:owner }));
  try { localStorage.setItem(storageKey(owner), JSON.stringify(records)); }
  catch { throw new Error('渲染任务恢复记录保存失败，请保留当前页面并使用原请求重试'); }
}
export const useCompositionExportStore = create((set, get) => ({
  tasks: [], ownerId:null,
  setAccount: ownerId => {
    if (get().ownerId === ownerId) return;
    set({ ownerId, tasks:[] });
  },
  accept: (record, accepted) => {
    const ownerId = getAuthSessionUserId();
    if (!ownerId) throw new Error('请登录后再导出');
    get().setAccount(ownerId);
    validateCompositionRender(accepted, record.projectId, record.compositionId);
    const task = { ...record, ownerId, taskId:accepted.id, episodeId:accepted.episodeId, status:'exporting', progress:null };
    const tasks = [...get().tasks.filter(item => item.taskId !== task.taskId), task];
    // 接收任务记录必须落盘，写日志才能清除。
    persist(ownerId, tasks); set({ tasks }); return task;
  },
  dismiss: taskId => {
    const owner = getAuthSessionUserId();
    if (get().ownerId !== owner) return;
    const tasks = get().tasks.filter(task => task.taskId !== taskId || task.status === 'exporting');
    persist(owner,tasks); set({tasks});
  },
  restore: projectId => {
    const ownerId = getAuthSessionUserId();
    get().setAccount(ownerId);
    if (!ownerId) return;
    let saved;
    try { saved=JSON.parse(localStorage.getItem(storageKey(ownerId)) || '[]'); } catch { return; }
    if (!Array.isArray(saved)) return;
    const valid=saved.filter(task => task.ownerId===ownerId && task.taskId && task.projectId && task.compositionId);
    const tasks=[...new Map([...valid,...get().tasks].map(task=>[task.taskId,task])).values()];
    set({tasks});
    for (const task of tasks) if (task.projectId===projectId && task.status==='exporting') void get().watch(task);
  },
  download: async taskId => {
    const owner=getAuthSessionUserId(), generation=getAuthSessionGeneration();
    const record=get().tasks.find(task=>task.taskId===taskId && task.ownerId===owner);
    if (!record || record.downloading) return;
    const patch=value=>{
      if (!isCurrent(owner,generation)) return;
      const tasks=get().tasks.map(task=>task.taskId===taskId?{...task,...value}:task);
      persist(owner,tasks);set({tasks});
    };
    patch({downloading:true,downloadError:null});
    const feedback=startDownloadFeedback('正在下载成片');
    try {
      await downloadResolvedAsset(()=>resolveCompositionRenderDownload(record),{filename:(record.name || '未命名成片')+'.mp4'});
      if (!isCurrent(owner,generation)) { await feedback.complete();return; }
      patch({downloading:false,downloadStarted:true});await feedback.complete();
    } catch(error) {
      patch({downloading:false,downloadError:getErrorMessage(error,'下载失败，请重试下载')});
      if (isCurrent(owner,generation)) await feedback.fail(getErrorMessage(error,'下载失败，请重试下载'));
      else await feedback.complete();
    }
  },
  watch: async (record,onUpdate) => {
    const owner=getAuthSessionUserId(),generation=getAuthSessionGeneration();
    if (!owner || record.ownerId && record.ownerId!==owner) return;
    const key=generation+':'+record.taskId;
    if (observers.has(key)) return observers.get(key);
    const existing = get().tasks.find(task => task.taskId === record.taskId && task.ownerId === owner);
    if (!existing || existing.status === 'completed') return;
    const update=patch=>{
      if (!isCurrent(owner,generation)) return;
      const tasks=get().tasks.map(task=>task.taskId===record.taskId?{...task,...patch}:task);
      persist(owner,tasks);set({tasks});onUpdate?.(tasks.find(task=>task.taskId===record.taskId));
    };
    const work=(async()=>{
      update({status:'exporting',error:null,progress:null});
      try {
        const started=Date.now();let failures=0;
        for (;;) {
          if (!isCurrent(owner,generation)) return;
          let task;
          try { task=await readCompositionRender(record.projectId,record.compositionId,record.taskId);failures=0; }
          catch(error) {
            if (!isCurrent(owner,generation)) return;
            if ([401,403,404].includes(error.status)||++failures>=5) throw error;
            await delay();continue;
          }
          if (!isCurrent(owner,generation)) return;
          if (task.state==='succeeded') {
            if (!task.assetId) throw new Error('渲染成功但缺少成片资产编号，请继续查询原任务');
            update({status:'completed',progress:100,assetId:task.assetId});
            // 恢复轮询与新导出共用完成路径；历史成片仅允许手动再次下载。
            const completed = get().tasks.find(item => item.taskId === record.taskId && item.ownerId === owner);
            if (completed && !completed.downloadStarted && !completed.downloading && isCurrent(owner,generation)) {
              await get().download(record.taskId);
              if (isCurrent(owner,generation)) onUpdate?.(get().tasks.find(item => item.taskId === record.taskId));
            }
            return;
          }
          if (['failed','conflicted'].includes(task.state)) { update({status:'failed',error:'成片渲染失败：'+(task.errorCode || task.state),terminal:true});return; }
          // unknown保留任务身份继续观察，不创建替代任务。
          if (Date.now()-started>1800000) throw new Error('等待渲染超时，原任务已保留，请重试查询');
          await delay();
        }
      } catch(error) { if(isCurrent(owner,generation)) update({status:'failed',terminal:false,error:getErrorMessage(error,'渲染状态读取失败，请重试查询原任务')}); }
    })().finally(()=>observers.delete(key));
    observers.set(key,work);return work;
  },
}));
