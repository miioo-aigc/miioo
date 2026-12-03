import { useState } from 'react';
import { createPortal } from 'react-dom';
import AsyncImagePreview from '../AsyncImagePreview';
import Checkbox from '../Checkbox';
import CreationAudioDetailModal from '../creation/CreationAudioDetailModal';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import RecoverableVideoPreview from '../creation/RecoverableVideoPreview';
import AssetCardCreativeDetail from './AssetCardCreativeDetail';
import AssetsMoreMenu from './AssetsMoreMenu';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const DELETE_COPY = {
  deleteTitle: '确认删除生成历史',
  deleteDescription: '删除后，该生成历史将移入回收站并保留 30 天。',
  deleteConfirmText: '删除',
};

function SelectionMark({ selected, onToggleSelect, itemLabel }) {
  return (
    <span
      style={{
        position: 'absolute',
        top: '8px',
        left: '8px',
        zIndex: 4,
      }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Checkbox
        checked={selected}
        onChange={() => onToggleSelect?.()}
        aria-label={selected ? `取消选择${itemLabel}` : `选择${itemLabel}`}
      />
    </span>
  );
}

function MediaFallback() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#FFFFFF33', fontSize: '12px', fontFamily: FONT }}>暂无预览</span>
    </div>
  );
}

/**
 * 生成历史卡片复用创作结果卡的媒体外壳。
 * 复选框负责批量选择，卡片主体负责打开对应媒体的详情弹窗。
 */
export default function HistoryResultCard({ item, selected = false, onToggleSelect, onDownload, onDelete }) {
  const [hovered, setHovered] = useState(false);
  const [menuActive, setMenuActive] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const media = item.media || {};
  const mediaType = String(item.media_type || '').toLowerCase();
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

  function handleKeyDown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handleOpenDetail();
  }

  function keepMediaControlsIndependent(event) {
    if (event.target?.closest?.('button, a, input, textarea, select')) {
      event.stopPropagation();
    }
  }

  const interactionProps = {
    role: 'button',
    tabIndex: 0,
    'aria-label': `查看详情：${cardLabel}`,
    'aria-haspopup': 'dialog',
    onClick: handleOpenDetail,
    onKeyDown: handleKeyDown,
  };

  let card;
  if (mediaType === 'audio') {
    card = (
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
      />
    );
  } else {
    card = (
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
          <RecoverableVideoPreview src={previewUrl} poster={posterUrl} hovered={hovered} />
        ) : mediaType === 'image' && previewUrl ? (
          <AsyncImagePreview
            visual
            plain
            src={previewUrl}
            alt={cardLabel}
            imageStyle={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          />
        ) : (
          <MediaFallback />
        )}
      </div>
    );
  }

  const closeDetail = () => setDetailOpen(false);
  const closeAndDelete = () => {
    setDetailOpen(false);
    onDelete?.();
  };

  return (
    <>
      <div
        {...interactionProps}
        title={cardLabel}
        style={{
          width: '100%',
          aspectRatio: '16/9',
          borderRadius: '8px',
          overflow: 'visible',
          position: 'relative',
          outline: selected ? '2px solid #2DC3E1' : 'none',
          outlineOffset: '-2px',
          cursor: 'pointer',
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div
          style={{ width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }}
          onClick={keepMediaControlsIndependent}
          onKeyDown={keepMediaControlsIndependent}
        >
          {card}
        </div>
        {(hovered || selected) && (
          <SelectionMark selected={selected} onToggleSelect={onToggleSelect} itemLabel={cardLabel} />
        )}
        {(hovered || menuActive) && (
          <div
            style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 3 }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <AssetsMoreMenu
              onDownload={onDownload}
              onDelete={onDelete}
              deleteActionLabel="删除"
              deleteTitle={DELETE_COPY.deleteTitle}
              deleteDescription={DELETE_COPY.deleteDescription}
              deleteConfirmText={DELETE_COPY.deleteConfirmText}
              onActiveChange={setMenuActive}
            />
          </div>
        )}
      </div>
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
            {...DELETE_COPY}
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
            {...DELETE_COPY}
          />
        ),
        document.body,
      )}
    </>
  );
}
