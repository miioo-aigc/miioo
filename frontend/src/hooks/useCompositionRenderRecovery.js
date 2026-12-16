import { useEffect } from 'react';
import { useCompositionExportStore } from '../stores/CompositionExportStore';
import { useCompositionEditorStore } from '../stores/compositionEditorStore';
import { getAuthSessionUserId, getAuthSessionGeneration } from '../api/request';

/** 刷新只查原任务；恢复旧结果不自动重新下载。 */
export default function useCompositionRenderRecovery(projectId, compositionId) {
  const owner=getAuthSessionUserId(), generation=getAuthSessionGeneration();
  useEffect(()=>{
    if(projectId && owner)useCompositionExportStore.getState().restore(projectId);
  },[projectId,owner,generation]);
  useEffect(()=>{
    if(!projectId || !compositionId || !owner)return;
    const sync=state=>{
      if(owner!==getAuthSessionUserId() || generation!==getAuthSessionGeneration())return;
      const editor=useCompositionEditorStore.getState();
      if(editor.projectId!==projectId || editor.compositionId!==compositionId)return;
      const record=state.tasks.findLast(task=>task.ownerId===owner && task.projectId===projectId && task.compositionId===compositionId);
      if(record && editor.exportState!==record)useCompositionEditorStore.setState({exportState:record});
    };
    sync(useCompositionExportStore.getState());
    return useCompositionExportStore.subscribe(sync);
  },[projectId,compositionId,owner,generation]);
}
