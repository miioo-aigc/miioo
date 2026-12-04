import ProjectMediaDetailPanel from '../creation/ProjectMediaDetailPanel';
import MediaVideoPlayerBar from '../ui/MediaVideoPlayerBar';
import { useMediaPlayback } from '../../hooks/useMediaPlayback';
import MediaLoadStatus from '../feedback/MediaLoadStatus';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '../ui';
import ConfirmDialog from '../ConfirmDialog';
import { useModalSize } from '../../utils/useModalSize';
import './FinalVideoDetailModal.css';

function formatCreatedAt(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date).replaceAll('/', '-');
}

/**
 * @structure-index
 * 时间格式化 → 成片状态与参数 → 视频预览/播放栏 → 共用详情面板 → 删除确认。
 * 2026-12-04：同步360px详情面板、参数时间标签及顶部动作，不增加二次编辑入口。
 */
export default function FinalVideoDetailModal({ asset, onClose, onDownload, onDelete, onSaveToAsset }) {
  const { width, height, scale } = useModalSize(1200, 800, false);
  const videoRef = useRef(null);
  const media = useMediaPlayback(videoRef, asset.videoUrl, { autoPlay: true });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const duration = asset.duration == null || asset.duration === ''
    ? '' : /s$/i.test(String(asset.duration)) ? asset.duration : `${asset.duration}s`;
  const params = [
    ['画面比例', asset.ratio], ['分辨率', asset.resolution], ['时长', duration],
    ['声音', asset.sound == null ? '' : asset.sound ? '有' : '无'],
  ].filter(([, value]) => value !== '' && value != null);

  return <>
    <div className="final-video-detail-backdrop" onClick={onClose}>
      <section
        role="dialog" aria-modal="true" aria-labelledby="final-video-detail-title"
        className="final-video-detail"
        style={{ width, height, transform: `scale(${scale})` }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => { if (event.key === 'Escape' && !confirmDelete) onClose(); }}
      >
        <header className="final-video-detail-header">
          <h2 id="final-video-detail-title">查看详情</h2>
          <IconButton variant="link" size="small" aria-label="关闭" onClick={onClose} icon={<X size={16} />}
            contentClassName="!text-text-secondary group-hover:!text-text-primary group-active:!text-text-primary"
          />
        </header>
        <div className="final-video-detail-body">
          <div className="final-video-detail-player">
            <div className="final-video-detail-frame">
            {asset.videoUrl ? <video
              ref={videoRef} src={asset.videoUrl}
              poster={asset.posterUrl || asset.url || undefined}
              playsInline preload="metadata"
              aria-label="成片视频"
            /> : null}
            {asset.videoUrl && <MediaLoadStatus visual loadingVariant="spinner" {...media} onPause={media.pause} onRetry={media.retry} onPlay={() => media.play()} />}
            </div>
            <MediaVideoPlayerBar displayScale={scale} videoRef={videoRef} src={asset.videoUrl} onToggle={() => { if (videoRef.current?.paused) void media.play(); else media.pause(); }} />
          </div>
          <ProjectMediaDetailPanel
            showTools={false}
            extraTags={params.map(([label, value]) => label + '：' + value)}
            timestamp={asset.createdAt || asset.created_at ? formatCreatedAt(asset.createdAt || asset.created_at) : ''}
            onSaveToAsset={onSaveToAsset}
            onDownload={onDownload}
            onDelete={onDelete ? () => { media.pause(); setConfirmDelete(true); } : undefined}
          >
            <p className="final-video-detail-name">{asset.name || '—'}</p>
          </ProjectMediaDetailPanel>
        </div>
      </section>
    </div>
    {confirmDelete && <ConfirmDialog
      title="确认删除" description="删除后无法恢复，确定要删除这个成片吗？" confirmText="确认删除"
      onConfirm={() => { setConfirmDelete(false); onDelete?.(); }}
      onCancel={() => setConfirmDelete(false)} zIndex={1100}
    />}
  </>;
}
