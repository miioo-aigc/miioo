import { File, Folder, Image, Music2, Video } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { showGlobalToast } from '../../stores/toastStore';
import AssetCardCreativeDetail from './AssetCardCreativeDetail';
import CreationAudioDetailModal from '../creation/CreationAudioDetailModal';
import AsyncImagePreview from '../AsyncImagePreview';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import RecoverableVideoPreview from '../creation/RecoverableVideoPreview';
import AssetMediaCardShell from './AssetMediaCardShell';
import SeedanceFolderCard from './SeedanceFolderCard';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg']);
const ICON_VISUALS = {
  folder: { Icon: Folder, label: '文件夹', iconClassName: 'text-[#E8C46A]' },
  image: { Icon: Image, label: '图片', iconClassName: 'text-[#63D4B3]' },
  video: { Icon: Video, label: '视频', iconClassName: 'text-[#6EC8FF]' },
  audio: { Icon: Music2, label: '音频', iconClassName: 'text-[#C3A6FF]' },
  file: { Icon: File, label: '文件', iconClassName: 'text-white/45' },
};

function itemExtension(name = '') {
  const match = String(name).match(/\.([a-z0-9]+)$/i);
  return match?.[1]?.toLowerCase() || '';
}

function getMediaType(item) {
  const snapshot = item.entity_snapshot || item.snapshot || {};
  const media = item.media || snapshot.media || {};
  const declaredType = item.media_type || snapshot.media_type || String(media.content_type || '').split('/')[0];
  if (declaredType && ICON_VISUALS[declaredType]) return declaredType;
  if (item.root_type === 'folder') return 'folder';
  const extension = itemExtension(item.name);
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (VIDEO_EXTENSIONS.has(extension)) return 'video';
  if (AUDIO_EXTENSIONS.has(extension)) return 'audio';
  return 'file';
}

/** 回收站沿用我的资产媒体外壳和文件夹组件，封面仅额外展示保留天数。 */
export default function RecycleBinCard({ item, selected = false, onToggleSelect }) {
  const [detailOpen, setDetailOpen] = useState(false);
  const mediaType = getMediaType(item);
  const { Icon, iconClassName } = ICON_VISUALS[mediaType] || ICON_VISUALS.file;
  const name = item.name || '未命名';
  const remainingDays = Number.isFinite(item.remaining_days) ? `${item.remaining_days} 天` : '剩余天数未知';
  const snapshot = item.entity_snapshot || item.snapshot || {};
  const media = item.media || snapshot.media || {};
  const previewUrl = media.preview_url || media.original_url || media.thumbnail_url || null;
  const posterUrl = media.thumbnail_url || '';
  const folderImages = item.images || item.folder_previews || snapshot.images || snapshot.folder_previews || [];
  const details = {
    ...snapshot,
    ...media,
    type: mediaType,
    id: media.id || item.id,
    imageUrl: previewUrl,
    videoUrl: previewUrl,
    posterUrl,
    prompt: snapshot.prompt || media.prompt || '',
    createdAt: snapshot.completed_at || snapshot.created_at || item.created_at || media.created_at,
    deletedAt: item.deleted_at,
  };

  function openDetail() {
    if (mediaType === 'folder') {
      showGlobalToast('info', '不可操作，请恢复后再查看内部资产');
      return;
    }
    if (['image', 'video', 'audio'].includes(mediaType)) setDetailOpen(true);
    else showGlobalToast('info', '不可操作，请恢复后再查看内部资产');
  }

  function renderMedia(hovered) {
    if (mediaType === 'image' && previewUrl) {
      return (
        <AsyncImagePreview
          visual
          plain
          src={previewUrl}
          alt={name}
          imageStyle={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      );
    }
    if (mediaType === 'video' && previewUrl) {
      return <RecoverableVideoPreview src={previewUrl} poster={posterUrl} hovered={hovered} objectFit="cover" />;
    }
    if (mediaType === 'audio' && previewUrl) {
      return (
        <CreationAudioResultCard
          id={item.id}
          audioId={media.id || item.media_id}
          playbackKey={`recycle-${item.id}`}
          status="done"
          audioUrl={previewUrl}
          prompt=""
          showFavorite={false}
          showSelection={false}
          actions={null}
          height="100%"
          retainUnavailableLayout
        />
      );
    }
    return (
      <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.09),transparent_62%)]">
        <Icon size={58} strokeWidth={1.15} className={iconClassName} aria-hidden="true" />
      </div>
    );
  }

  return (
    <>
    <AssetMediaCardShell
      itemLabel={name}
      selected={selected}
      onToggleSelect={onToggleSelect}
      selectionPosition={mediaType === 'folder' ? { left: '24px', top: '12px' } : undefined}
      onActivate={openDetail}
      activateLabel={`查看详情：${name}`}
      activateHasPopup={mediaType === 'folder' ? undefined : 'dialog'}
    >
      {({ hovered }) => <article className={`relative h-full w-full overflow-hidden text-left ${mediaType === 'folder' ? '' : mediaType === 'image' || mediaType === 'video' ? 'bg-[#272727]' : 'bg-[#1A1A1A]'}`}>
        {mediaType === 'folder' ? (
          <SeedanceFolderCard
            name=""
            count=""
            images={folderImages}
            presentationOnly
            maxWidth="none"
          />
        ) : renderMedia(hovered)}
        <span className={`pointer-events-none absolute bottom-[8px] ${mediaType === 'folder' ? 'right-[20px]' : 'right-[8px]'} rounded-[4px] bg-black/45 px-[8px] py-[4px] text-[11px] leading-none text-white/65`}>
          {remainingDays}
        </span>
      </article>}
    </AssetMediaCardShell>
    {detailOpen && createPortal(mediaType === 'audio'
      ? <CreationAudioDetailModal {...details} audioUrl={previewUrl} onClose={() => setDetailOpen(false)} showFavorite={false} showDownload={false} showDelete={false} />
      : <AssetCardCreativeDetail asset={details} onClose={() => setDetailOpen(false)} showFavorite={false} showDownload={false} showDelete={false} showEditActions={false} />, document.body)}
    </>
  );
}
