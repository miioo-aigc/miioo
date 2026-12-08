/** 项目概况详情编排：复用现有播放器/目录选择器，只允许下载和显式保存。
 * 2026-12-07：隔离详情关闭后的异步反馈；旧成片只查看/下载，不入库。 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ImageDetailModal from '../ImageDetailModal';
import CreationVideoDetailModal from '../CreationVideoDetailModal';
import CreationAudioDetailModal from '../creation/CreationAudioDetailModal';
import AssetFolderPickerDialog from '../assets/AssetFolderPickerDialog';
import { assetManagementApi as api } from '../../api/assetManagement';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { getErrorMessage } from '../../api/error';
import { useAssetAsyncScope } from '../../hooks/useAssetAsyncScope';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { assetBatchResults } from '../../utils/assetBatchResults';
import { publishAssetChange } from '../../utils/assetManagementEvents';
import { showGlobalToast } from '../../stores/toastStore';

export default function ProjectOverviewMediaDetail({ media, onClose }) {
  const capture = useAssetAsyncScope(media);
  const [folderOpen, setFolderOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function run(action) {
    if (pending.current) return;
    pending.current = true;
    const ticket = capture();
    setBusy(true);
    try { await action(ticket); }
    catch (error) { if (ticket.isCurrent()) showGlobalToast(getErrorMessage(error, '操作失败，请重试'), 'error'); }
    finally { pending.current = false; if (ticket.isCurrent()) setBusy(false); ticket.release(); }
  }
  const download = () => run((ticket) => downloadResolvedAsset(
    () => api.downloads.resolve(media.resource, { signal: ticket.signal }),
    { signal: ticket.signal, filename: media.name || media.version_name || '项目素材' },
  ));
  const save = (folderId) => run(async (ticket) => {
    const started = await api.library.save([media.resource], folderId, { signal: ticket.signal });
    if (!ticket.isCurrent()) return;
    const value = started?.operation_id ? await waitForAssetOperation(started.operation_id, api.operations.get, { signal: ticket.signal }) : started;
    if (!ticket.isCurrent()) return;
    const [result] = assetBatchResults(value, [media.resource]);
    if (!result.success) throw new Error(result.error);
    publishAssetChange('library');
    setFolderOpen(false);
    showGlobalToast('已保存到我的资产', 'success');
  });
  const shared = {
    onClose, onDownload: download, onSaveToAsset: () => setFolderOpen(true),
    showDownload: Boolean(media.resource), showSaveToAsset: Boolean(media.resource) && !media.historicalExport,
    showDelete: false, showEditActions: false, prompt: media.prompt, model: media.model,
    createdAt: media.created_at,
  };
  return createPortal(<>
    {media.type === 'image' && <ImageDetailModal {...shared} visualMedia card={{ ...media, imageUrl: media.url, createdAt: media.created_at }} />}
    {media.type === 'video' && <CreationVideoDetailModal {...shared} videoUrl={media.url} posterUrl={media.poster_url || media.media?.poster_url} originalVideoUrl={media.original_url || media.media?.original_url} ratio={media.ratio} resolution={media.resolution} duration={media.duration} />}
    {media.type === 'audio' && <CreationAudioDetailModal {...shared} audioUrl={media.url} voiceName={media.voice_name} speed={media.speed} pitch={media.pitch} volume={media.volume} />}
    {folderOpen && <AssetFolderPickerDialog title="保存到我的资产" busy={busy} onCancel={() => !busy && setFolderOpen(false)} onConfirm={save} />}
  </>, document.body);
}
