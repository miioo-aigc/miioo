import { useRef, useState } from 'react';
import { ChevronDown, Film, Upload } from 'lucide-react';
import { Button, DropdownMenu, EditExportIcon, Tooltip } from '../ui';
import { useCompositionEditorStore } from '../../stores/compositionEditorStore';
import { getAuthSessionGeneration } from '../../api/request';
import { readProjectWrite } from '../../api/projectWriteJournal';
import { exportStoryboardJianying } from '../../api/StoryboardJianyingExport';
import { checkCompositionSourcePreflight } from '../../api/CompositionSourcePreflight';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { startDownloadFeedback } from '../../utils/downloadFeedback';

/** 现有导出按钮扩展双入口；工程剪映先保存，不替换分镜定稿导出。 */
export default function CompositionExportMenu({ ready, onGuestLogin }) {
  const [open, setOpen] = useState(false);
  const [packing, setPacking] = useState(false);
  const lock = useRef(false);
  const saving = useCompositionEditorStore(state => state.saving);
  const hasSegments = useCompositionEditorStore(state => state.segments.length > 0);
  const exporting = useCompositionEditorStore(state => state.exportState.status === 'exporting');
  const disabledReason = !ready ? '工程加载中，请稍候' : saving ? '正在保存，请稍候' : !hasSegments ? '请先向轨道添加素材再导出' : '';
  async function exportJianying() {
    if (lock.current || disabledReason) return;
    lock.current = true; setPacking(true);
    const original = useCompositionEditorStore.getState();
    const generation = getAuthSessionGeneration();
    const current = () => {
      const state = useCompositionEditorStore.getState();
      return generation === getAuthSessionGeneration() && state.projectId === original.projectId && state.compositionId === original.compositionId;
    };
    const feedback = startDownloadFeedback('正在准备剪映工程包');
    try {
      const scope = 'shot-jianying:' + original.projectId + ':' + original.episodeId + ':' + original.compositionId;
      const pending = readProjectWrite(scope);
      let baseRevision;
      if (pending) { baseRevision = JSON.parse(pending.fingerprint).baseRevision; }
      else {
        do {
          await useCompositionEditorStore.getState().save();
          while (current() && useCompositionEditorStore.getState().dirty) await useCompositionEditorStore.getState().save();
          if (!current()) throw new DOMException('工程或账号已切换', 'AbortError');
          baseRevision = useCompositionEditorStore.getState().compositionRevision;
          await checkCompositionSourcePreflight(original.projectId, original.compositionId, baseRevision);
          if (!current()) throw new DOMException('工程或账号已切换', 'AbortError');
        } while (useCompositionEditorStore.getState().dirty || useCompositionEditorStore.getState().compositionRevision !== baseRevision);
      }
      if (!current()) throw new DOMException('工程或账号已切换', 'AbortError');
      await exportStoryboardJianying(original.projectId, original.episodeId, {
        compositionId: original.compositionId, baseRevision,
        onReady: async result => {
          if (generation !== getAuthSessionGeneration()) throw new DOMException('账号已切换', 'AbortError');
          await downloadResolvedAsset(async () => ({ download_url: result.url }), { filename: result.filename });
        },
      });
      await feedback.complete();
    } catch (error) {
      if (error.name === 'AbortError') await feedback.complete();
      else await feedback.fail(error.message || '剪映工程导出失败，请重试');
    } finally { lock.current = false; setPacking(false); }
  }
  return <div className="relative shrink-0">
    <Tooltip label={disabledReason || '选择导出方式'} placement="bottom" offset={8}>
      <Button size="large" className="cursor-pointer" variant="accent" icon={<EditExportIcon />} aria-haspopup="menu" aria-expanded={open}
        onClick={onGuestLogin || (() => setOpen(value => !value))}>{exporting ? '成片导出中' : '导出成片'}<ChevronDown size={16} /></Button>
    </Tooltip>
    {open && <DropdownMenu style={{ top:'100%', bottom:'auto', right:0, marginTop:'4px' }} onClose={() => setOpen(false)} items={[
      { key:'render', label:'导出成片', icon:<Film size={16} />, disabled:!exporting && Boolean(disabledReason), onClick:() => {
        const state=useCompositionEditorStore.getState(); if(exporting)state.openExport();else void state.startExport();
      } },
      { key:'jianying', label:'导出剪映格式', icon:<Upload size={16} />, disabled:packing || Boolean(disabledReason), onClick:exportJianying },
    ]} />}
  </div>;
}
