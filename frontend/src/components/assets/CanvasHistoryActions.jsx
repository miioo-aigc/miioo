import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Trash2 } from 'lucide-react';
import CreationSaveAssetIcon from '../creation/CreationSaveAssetIcon';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import { assetManagementApi as api } from '../../api/assetManagement';
import { getAuthSessionGeneration } from '../../api/request';
import { rememberLibraryGeneration } from '../../utils/LibraryGeneration';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { publishAssetChange } from '../../utils/assetManagementEvents';
import { showGlobalToast } from '../../stores/toastStore';

export default function CanvasHistoryActions({ item, onDownload, onDelete }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function save(folderId) {
    if (!item.id || pending.current) return;
    const account = getAuthSessionGeneration();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    const current = () => !signal.aborted && account === getAuthSessionGeneration();
    const resources = [{ resource_type: 'generation_history', resource_id: item.id }];
    setBusy(true);
    try {
      const operation = await api.library.save(resources, folderId, { signal });
      if (!current()) return;
      const result = operation?.operation_id
        ? await waitForAssetOperation(operation.operation_id, api.operations.get, { signal }) : operation;
      if (!current()) return;
      const results = assetBatchResults(result, resources);
      if (!results[0]?.success) throw new Error(batchResultNotice(results, '保存'));
      rememberLibraryGeneration(account, [item], results);
      publishAssetChange('library', {});
      setOpen(false);
      showGlobalToast('已保存到我的资产', 'success');
    } catch (error) {
      if (current()) showGlobalToast(error.message || '保存失败，请重试', 'error');
    } finally {
      pending.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }

  const action = 'flex h-[34px] items-center gap-[8px] rounded-[8px] px-[8px] text-[14px] text-white/80 hover:bg-white/10 hover:text-white';
  return <>
    <div className="mx-[20px] flex shrink-0 items-center gap-[8px] border-b border-white/[0.08] py-[12px]">
      <button type="button" className={`${action} mr-auto`} disabled={!item.id} onClick={() => setOpen(true)}><CreationSaveAssetIcon />保存到资产</button>
      <button type="button" className={action} aria-label="下载" title="下载" onClick={onDownload}><Download size={16} /></button>
      <button type="button" className={action} aria-label="删除" title="删除" disabled={!item.id} onClick={onDelete}><Trash2 size={16} /></button>
    </div>
    {open && createPortal(<div className="fixed inset-0 z-[2200]" onClick={event => event.stopPropagation()}>
      <AssetFolderPickerDialog title="保存到我的资产" busy={busy} api={api} onCancel={() => !busy && setOpen(false)} onConfirm={save} />
    </div>, document.body)}
  </>;
}
