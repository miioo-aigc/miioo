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
import { useCreationModelName } from '../../hooks/useCreationModelName';
import { useDramaSnapshotReferences } from '../../hooks/useDramaSnapshotReferences';
import { projectReferences } from '../../api/CreationConversationAdapter';
import { publishAssetChange } from '../../utils/assetManagementEvents';
import { showGlobalToast } from '../../stores/toastStore';

export default function ProjectOverviewMediaDetail({ media, onClose }) {
  const capture = useAssetAsyncScope(media);
  const modelName = media.generation?.modelName?.trim();
  const catalogName = useCreationModelName(modelName ? null : media.generation?.modelRef || media.modelRef, media.type);
  const references = useDramaSnapshotReferences(media.projectId, media.generation?.references);
  const files = projectReferences(references);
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
    { signal: ticket.signal, filename: media.name || '项目素材' },
  ));
  const save = (folderId) => run(async (ticket) => {
    await api.library.save([media.resource], folderId, { signal: ticket.signal });
    if (!ticket.isCurrent()) return;
    publishAssetChange('library');
    setFolderOpen(false);
    showGlobalToast('已保存到我的资产', 'success');
  });
  const canSave = Boolean(media.resource) && !media.historicalExport;
  const shared = {
    onClose, onDownload: download, onSaveToAsset: canSave ? () => setFolderOpen(true) : undefined,
    showDownload: Boolean(media.resource), showSaveToAsset: canSave,
    showDelete: false, showEditActions: false, prompt: media.prompt,
    model: modelName || catalogName, createdAt: media.createdAt,
  };
  return createPortal(<>
    {media.type === 'image' && <ImageDetailModal {...shared} visualMedia card={{
      imageUrl: media.url, originalUrl: media.original_url, prompt: media.prompt, model: shared.model,
      ratio: media.ratio, resolution: media.resolution, createdAt: media.createdAt, refImages: files.refImages,
    }} />}
    {media.type === 'video' && <CreationVideoDetailModal {...shared} {...files}
      videoUrl={media.url} posterUrl={media.poster_url} originalVideoUrl={media.original_url}
      refMode={media.refMode} sound={media.sound} ratio={media.ratio} resolution={media.resolution} duration={media.duration} />}
    {media.type === 'audio' && <CreationAudioDetailModal {...shared} audioUrl={media.url}
      voiceId={media.voiceRef} voiceSnapshot={media.voiceSnapshot} speed={media.speed}
      pitch={media.parameters?.pitch} volume={media.parameters?.volume} />}
    {folderOpen && <div className="relative z-[2100]">
      <AssetFolderPickerDialog title="保存到我的资产" busy={busy} onCancel={() => !busy && setFolderOpen(false)} onConfirm={save} />
    </div>}
  </>, document.body);
}
