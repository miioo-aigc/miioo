import { useEffect, useState } from 'react';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { ConfirmDialog } from './AssetManagementShared';

export default function AssetFolderPickerDialog({ title, busy, excludedIds = [], api = defaultAssetManagementApi, onCancel, onConfirm }) {
  const [folderId, setFolderId] = useState(null);
  const [folders, setFolders] = useState([]);
  const [breadcrumb, setBreadcrumb] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 目标目录变化后立即进入新的加载状态，避免误选旧目录。
    setLoading(true); setError('');
    api.library.nodes({ folderId, limit: 100 }).then((page) => {
      if (!active) return;
      setFolders((page?.items || []).filter((item) => item.node_type === 'folder'));
      setBreadcrumb(page?.breadcrumb || []);
    }).catch((requestError) => active && setError(getErrorMessage(requestError, '目录加载失败')))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [api, folderId]);

  return (
    <ConfirmDialog title={title} busy={busy || loading} confirmText="选择此位置" onCancel={onCancel} onConfirm={() => onConfirm(folderId)}>
      <div className="mt-4 h-[320px] overflow-y-auto rounded-lg border border-white/10 bg-black/15 p-3">
        <nav className="mb-3 flex flex-wrap gap-2 text-sm">
          <button className="text-white/70 hover:text-white" onClick={() => setFolderId(null)}>我的资产</button>
          {breadcrumb.map((folder) => <button key={folder.id} className="text-white/70 hover:text-white" onClick={() => setFolderId(folder.id)}>/ {folder.name}</button>)}
        </nav>
        {error && <div className="py-8 text-center text-sm text-red-200">{error}</div>}
        {!loading && !error && !folders.length && <div className="py-8 text-center text-sm text-white/40">此位置没有子文件夹</div>}
        <div className="space-y-2">
          {folders.map((folder) => {
            const disabled = excludedIds.includes(folder.id);
            return <button key={folder.id} disabled={disabled} className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-sm hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30" onClick={() => !disabled && setFolderId(folder.id)}><span>◇ {folder.name}</span><span className="text-xs text-white/35">打开</span></button>;
          })}
        </div>
      </div>
      <p className="mt-3 text-xs text-white/40">当前选择：{folderId ? breadcrumb.at(-1)?.name || '当前文件夹' : '我的资产根目录'}</p>
    </ConfirmDialog>
  );
}
