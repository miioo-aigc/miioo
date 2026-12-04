import { useState } from 'react';
import { createPortal } from 'react-dom';
import AsyncImagePreview from '../AsyncImagePreview';
import CreationAudioDetailModal from '../creation/CreationAudioDetailModal';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import RecoverableVideoPreview from '../creation/RecoverableVideoPreview';
import AssetCardCreativeDetail from './AssetCardCreativeDetail';
import AssetMediaCardShell from './AssetMediaCardShell';
import AssetsMoreMenu from './AssetsMoreMenu';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const DEFAULT_DELETE_COPY = {
  deleteTitle: '确认删除生成历史',
  deleteDescription: '删除后，该生成历史将移入回收站并保留 30 天。',
  deleteConfirmText: '删除',
};

function MediaFallback() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#FFFFFF33', fontSize: '12px', fontFamily: FONT }}>暂无预览</span>
    </div>
  );
}

/**
 * 生成历史与我的资产共用创作结果卡的媒体外壳。
 * 复选框负责批量选择，卡片主体负责打开对应媒体的详情弹窗。
 */
export default function HistoryResultCard({
  item,
  selected = false,
  onToggleSelect,
  onDownload,
  onDelete,
  extraMenuActions = [],
  deleteActionLabel = '删除',
  deleteTitle = DEFAULT_DELETE_COPY.deleteTitle,
  deleteDescription = DEFAULT_DELETE_COPY.deleteDescription,
  deleteConfirmText = DEFAULT_DELETE_COPY.deleteConfirmText,
}) {
  const [menuActive, setMenuActive] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const media = item.media || {};
  const mediaType = String(item.media_type || media.content_type?.split('/')?.[0] || '').toLowerCase();
  const previewUrl = media.preview_url || media.original_url || null;
  const posterUrl = media.thumbnail_url || '';
  const cardLabel = item.name || '未命名生成结果';
  const detailAsset = {
    id: media.id || item.media_id || item.id,
    backendId: media.id || item.media_id,
    type: mediaType,
    imageUrl: previewUrl,
    videoUrl: mediaType === 'video' ? previewUrl : undefined,
    posterUrl,
    url: posterUrl || previewUrl,
    originalUrl: media.original_url || previewUrl,
    downloadUrl: media.original_url || previewUrl,
    prompt: item.prompt || media.prompt || '',
    model: item.model || media.model || '',
    ratio: item.ratio || media.ratio || '',
    resolution: item.resolution || media.resolution || (
      media.width && media.height ? `${media.width} × ${media.height}` : ''
    ),
    duration: item.duration || (
      Number.isFinite(Number(media.duration_ms)) ? Number(media.duration_ms) / 1000 : ''
    ),
    createdAt: item.completed_at || item.created_at || media.created_at || '',
  };

  function handleOpenDetail() {
    setDetailOpen(true);
  }

  const renderCard = ({ hovered }) => mediaType === 'audio' ? (
    <CreationAudioResultCard
      id={item.id}
      audioId={media.id}
      playbackKey={`history-${item.id}`}
      status="done"
      audioUrl={previewUrl}
      prompt={cardLabel}
      retainUnavailableLayout
      showFavorite={false}
      showSelection={false}
      actions={null}
      isSelected={selected}
      height="100%"
    />
  ) : (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: hovered ? '#343434' : '#272727',
        transition: 'background-color 0.15s',
        position: 'relative',
      }}
    >
      {mediaType === 'video' && previewUrl ? (
        <RecoverableVideoPreview src={previewUrl} poster={posterUrl} hovered={hovered} objectFit="cover" />
      ) : mediaType === 'image' && previewUrl ? (
        <AsyncImagePreview
          visual
          plain
          src={previewUrl}
          alt={cardLabel}
          imageStyle={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <MediaFallback />
      )}
    </div>
  );

  const closeDetail = () => setDetailOpen(false);
  const closeAndDelete = () => {
    setDetailOpen(false);
    onDelete?.();
  };

  return (
    <>
      <AssetMediaCardShell
        itemLabel={cardLabel}
        selected={selected}
        onToggleSelect={onToggleSelect}
        onActivate={handleOpenDetail}
        activateLabel={`查看详情：${cardLabel}`}
        activateHasPopup="dialog"
        renderOverlay={({ hovered }) => (hovered || menuActive) && (
          <div
            style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 3 }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <AssetsMoreMenu
              onDownload={onDownload}
              onDelete={onDelete}
              extraActions={extraMenuActions}
              deleteActionLabel={deleteActionLabel}
              deleteTitle={deleteTitle}
              deleteDescription={deleteDescription}
              deleteConfirmText={deleteConfirmText}
              onActiveChange={setMenuActive}
            />
          </div>
        )}
      >
        {renderCard}
      </AssetMediaCardShell>
      {detailOpen && createPortal(
        mediaType === 'audio' ? (
          <CreationAudioDetailModal
            audioUrl={previewUrl}
            prompt={detailAsset.prompt}
            model={detailAsset.model}
            voiceName={item.voice_name || media.voice_name || ''}
            voiceId={item.voice_id || media.voice_id || ''}
            voiceOriginLabel={item.voice_origin_label || media.voice_origin_label || ''}
            speed={item.speed ?? media.speed}
            pitch={item.pitch ?? media.pitch}
            volume={item.volume ?? media.volume}
            advancedEnabled={Boolean(item.advanced_enabled ?? media.advanced_enabled)}
            createdAt={detailAsset.createdAt}
            onClose={closeDetail}
            onDownload={onDownload}
            onDelete={closeAndDelete}
            showFavorite={false}
            deleteTitle={deleteTitle}
            deleteDescription={deleteDescription}
            deleteConfirmText={deleteConfirmText}
          />
        ) : (
          <AssetCardCreativeDetail
            asset={detailAsset}
            url={detailAsset.imageUrl}
            onClose={closeDetail}
            onDownload={onDownload}
            onDelete={closeAndDelete}
            showFavorite={false}
            showEditActions={false}
            deleteTitle={deleteTitle}
            deleteDescription={deleteDescription}
            deleteConfirmText={deleteConfirmText}
          />
        ),
        document.body,
      )}
    </>
  );
}
